use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::ffi::CString;
use std::fs;
use std::path::Path;

#[derive(Debug, Clone, Default)]
pub struct DiskIoSample {
    pub read_sectors: u64,
    pub write_sectors: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageMount {
    pub device: String,
    pub mount_point: String,
    pub fs_type: String,
    pub total_bytes: u64,
    pub used_bytes: u64,
    pub available_bytes: u64,
    pub usage_percent: f32,
    pub read_only: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BlockDeviceInfo {
    pub name: String,
    pub model: Option<String>,
    pub size_bytes: u64,
    pub rotational: bool,
    pub transport: String,
    pub read_bytes_per_sec: f64,
    pub write_bytes_per_sec: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageMetrics {
    pub mounts: Vec<StorageMount>,
    pub block_devices: Vec<BlockDeviceInfo>,
    pub total_capacity_bytes: u64,
    pub total_used_bytes: u64,
    pub total_read_bytes_per_sec: f64,
    pub total_write_bytes_per_sec: f64,
}

fn unescape_mount_field(s: &str) -> String {
    s.replace("\\040", " ")
        .replace("\\011", "\t")
        .replace("\\012", "\n")
        .replace("\\134", "\\")
}

fn is_physical_or_relevant_fs(fs_type: &str, device: &str, mount_point: &str) -> bool {
    if mount_point.starts_with("/snap")
        || mount_point.starts_with("/sys")
        || mount_point.starts_with("/proc")
        || mount_point.starts_with("/dev")
        || mount_point.starts_with("/run")
        || mount_point.starts_with("/var/lib/docker")
        || mount_point.starts_with("/var/lib/containers")
    {
        return false;
    }
    let ignored_fs = [
        "proc", "sysfs", "devtmpfs", "devpts", "tmpfs", "cgroup", "cgroup2",
        "pstore", "efivarfs", "bpf", "tracefs", "debugfs", "securityfs",
        "configfs", "fusectl", "hugetlbfs", "mqueue", "autofs", "ramfs",
        "nsfs", "squashfs", "overlay", "rpc_pipefs", "binfmt_misc", "fuse.portal",
        "fuse.gvfsd-fuse",
    ];
    if ignored_fs.contains(&fs_type) {
        return false;
    }
    device.starts_with('/') || fs_type == "zfs" || fs_type == "nfs" || fs_type == "nfs4" || fs_type == "cifs"
}

fn statvfs_mount(mount_point: &str) -> Option<(u64, u64, u64)> {
    let c_path = CString::new(mount_point).ok()?;
    unsafe {
        let mut stat: libc::statvfs = std::mem::zeroed();
        if libc::statvfs(c_path.as_ptr(), &mut stat) == 0 {
            let block_size = if stat.f_frsize > 0 {
                stat.f_frsize as u64
            } else {
                stat.f_bsize as u64
            };
            let total = (stat.f_blocks as u64).saturating_mul(block_size);
            let avail = (stat.f_bavail as u64).saturating_mul(block_size);
            let free = (stat.f_bfree as u64).saturating_mul(block_size);
            let used = total.saturating_sub(free);
            return Some((total, used, avail));
        }
    }
    None
}

pub fn read_diskstats() -> HashMap<String, DiskIoSample> {
    let mut map = HashMap::new();
    let Ok(content) = fs::read_to_string("/proc/diskstats") else {
        return map;
    };
    for line in content.lines() {
        let cols: Vec<&str> = line.split_whitespace().collect();
        if cols.len() < 14 {
            continue;
        }
        let name = cols[2].to_string();
        let read_sectors = cols[5].parse::<u64>().unwrap_or(0);
        let write_sectors = cols[9].parse::<u64>().unwrap_or(0);
        map.insert(
            name,
            DiskIoSample {
                read_sectors,
                write_sectors,
            },
        );
    }
    map
}

fn is_whole_disk(name: &str) -> bool {
    if name.starts_with("loop") || name.starts_with("ram") || name.starts_with("dm-") || name.starts_with("zram") {
        return false;
    }
    Path::new(&format!("/sys/block/{}", name)).exists()
}

pub fn collect_storage_metrics(
    prev_io: Option<&HashMap<String, DiskIoSample>>,
    elapsed_secs: f64,
) -> (StorageMetrics, HashMap<String, DiskIoSample>) {
    let mut mounts = Vec::new();
    let mut seen_mounts = HashSet::new();
    let mut seen_devices_total = HashSet::new();
    let mut total_capacity_bytes = 0u64;
    let mut total_used_bytes = 0u64;

    if let Ok(content) = fs::read_to_string("/proc/mounts") {
        for line in content.lines() {
            let cols: Vec<&str> = line.split_whitespace().collect();
            if cols.len() < 4 {
                continue;
            }
            let device = unescape_mount_field(cols[0]);
            let mount_point = unescape_mount_field(cols[1]);
            let fs_type = cols[2].to_string();
            let options = cols[3];

            if !is_physical_or_relevant_fs(&fs_type, &device, &mount_point) {
                continue;
            }
            if !seen_mounts.insert(mount_point.clone()) {
                continue;
            }

            let Some((total, used, avail)) = statvfs_mount(&mount_point) else {
                continue;
            };
            if total == 0 {
                continue;
            }

            let usage_percent = ((used as f64 / total as f64) * 100.0).clamp(0.0, 100.0) as f32;
            let read_only = options.split(',').any(|o| o == "ro");

            if seen_devices_total.insert(device.clone()) {
                total_capacity_bytes = total_capacity_bytes.saturating_add(total);
                total_used_bytes = total_used_bytes.saturating_add(used);
            }

            mounts.push(StorageMount {
                device,
                mount_point,
                fs_type,
                total_bytes: total,
                used_bytes: used,
                available_bytes: avail,
                usage_percent,
                read_only,
            });
        }
    }

    mounts.sort_by(|a, b| a.mount_point.cmp(&b.mount_point));

    let curr_io = read_diskstats();
    let mut block_devices = Vec::new();
    let mut total_read_bps = 0.0f64;
    let mut total_write_bps = 0.0f64;

    if let Ok(entries) = fs::read_dir("/sys/block") {
        let mut names: Vec<String> = entries
            .flatten()
            .map(|e| e.file_name().to_string_lossy().to_string())
            .filter(|n| is_whole_disk(n))
            .collect();
        names.sort();

        for name in names {
            let base = Path::new("/sys/block").join(&name);
            let sectors = fs::read_to_string(base.join("size"))
                .ok()
                .and_then(|s| s.trim().parse::<u64>().ok())
                .unwrap_or(0);
            let size_bytes = sectors.saturating_mul(512);
            if size_bytes == 0 {
                continue;
            }

            let rotational = fs::read_to_string(base.join("queue/rotational"))
                .ok()
                .and_then(|s| s.trim().parse::<u8>().ok())
                .map(|v| v == 1)
                .unwrap_or(false);

            let model = fs::read_to_string(base.join("device/model"))
                .ok()
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty());

            let transport = if name.starts_with("nvme") {
                "NVMe".to_string()
            } else if name.starts_with("mmcblk") {
                "MMC/SD".to_string()
            } else if rotational {
                "SATA/HDD".to_string()
            } else {
                "SATA/SSD".to_string()
            };

            let (read_bps, write_bps) = if elapsed_secs > 0.05 {
                if let (Some(prev), Some(curr)) = (prev_io.and_then(|m| m.get(&name)), curr_io.get(&name)) {
                    let dr = curr.read_sectors.saturating_sub(prev.read_sectors) as f64 * 512.0;
                    let dw = curr.write_sectors.saturating_sub(prev.write_sectors) as f64 * 512.0;
                    (dr / elapsed_secs, dw / elapsed_secs)
                } else {
                    (0.0, 0.0)
                }
            } else {
                (0.0, 0.0)
            };

            total_read_bps += read_bps;
            total_write_bps += write_bps;

            block_devices.push(BlockDeviceInfo {
                name,
                model,
                size_bytes,
                rotational,
                transport,
                read_bytes_per_sec: read_bps,
                write_bytes_per_sec: write_bps,
            });
        }
    }

    let metrics = StorageMetrics {
        mounts,
        block_devices,
        total_capacity_bytes,
        total_used_bytes,
        total_read_bytes_per_sec: total_read_bps,
        total_write_bytes_per_sec: total_write_bps,
    };

    (metrics, curr_io)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_collect_storage_metrics_has_mounts() {
        let (st, _io) = collect_storage_metrics(None, 0.0);
        assert!(!st.mounts.is_empty());
        assert!(st.total_capacity_bytes > 0);
    }
}

