use crate::gpu::{collect_gpu_metrics, GpuMetrics};
use crate::memory::collect_memory_metrics;
use crate::storage::{collect_storage_metrics, BlockDeviceInfo};
use crate::system_info::read_cpu_identity;
use crate::temperatures::{collect_temperature_metrics, TemperatureMetrics};
use serde::Serialize;
use std::fs;
use std::path::Path;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BatteryInfo {
    pub name: String,
    pub present: bool,
    pub status: String,
    pub capacity_percent: Option<u8>,
    pub power_watts: Option<f32>,
    pub voltage_volts: Option<f32>,
    pub health_percent: Option<f32>,
    pub cycle_count: Option<u32>,
    pub technology: Option<String>,
    pub manufacturer: Option<String>,
    pub model_name: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CpuHardwareDetails {
    pub model: String,
    pub vendor: String,
    pub logical_cores: usize,
    pub physical_cores: usize,
    pub architecture: String,
    pub cache_sizes: Vec<String>,
    pub virtualization: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BoardInfo {
    pub product_name: Option<String>,
    pub sys_vendor: Option<String>,
    pub bios_version: Option<String>,
    pub board_name: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HardwareInventory {
    pub board: BoardInfo,
    pub cpu: CpuHardwareDetails,
    pub gpu: GpuMetrics,
    pub memory_total_bytes: u64,
    pub swap_total_bytes: u64,
    pub storage_devices: Vec<BlockDeviceInfo>,
    pub batteries: Vec<BatteryInfo>,
    pub ac_online: Option<bool>,
    pub thermals: TemperatureMetrics,
}

fn read_trimmed(path: &Path) -> Option<String> {
    fs::read_to_string(path)
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

fn read_u64_file(path: &Path) -> Option<u64> {
    read_trimmed(path)?.parse::<u64>().ok()
}

fn read_cpu_hardware_details() -> CpuHardwareDetails {
    let (model, logical_cores, physical_cores) = read_cpu_identity();
    let content = fs::read_to_string("/proc/cpuinfo").unwrap_or_default();

    let mut vendor = "Unknown".to_string();
    let mut virtualization = None;

    for line in content.lines() {
        if let Some((k, v)) = line.split_once(':') {
            let k = k.trim();
            let v = v.trim();
            if k == "vendor_id" && vendor == "Unknown" {
                vendor = v.to_string();
            } else if k == "flags" && virtualization.is_none() {
                let flags: Vec<&str> = v.split_whitespace().collect();
                if flags.contains(&"vmx") {
                    virtualization = Some("Intel VT-x (vmx)".to_string());
                } else if flags.contains(&"svm") {
                    virtualization = Some("AMD-V (svm)".to_string());
                }
            }
        }
    }

    let mut cache_sizes = Vec::new();
    let cache_dir = Path::new("/sys/devices/system/cpu/cpu0/cache");
    if let Ok(entries) = fs::read_dir(cache_dir) {
        let mut indices: Vec<_> = entries.flatten().map(|e| e.path()).collect();
        indices.sort();
        for idx_dir in indices {
            let level = read_trimmed(&idx_dir.join("level"));
            let ctype = read_trimmed(&idx_dir.join("type"));
            let size = read_trimmed(&idx_dir.join("size"));
            if let (Some(l), Some(t), Some(s)) = (level, ctype, size) {
                cache_sizes.push(format!("L{} {}: {}", l, t, s));
            }
        }
    }

    CpuHardwareDetails {
        model,
        vendor,
        logical_cores,
        physical_cores,
        architecture: std::env::consts::ARCH.to_string(),
        cache_sizes,
        virtualization,
    }
}

fn read_power_supplies() -> (Vec<BatteryInfo>, Option<bool>) {
    let mut batteries = Vec::new();
    let mut ac_online = None;

    let Ok(entries) = fs::read_dir("/sys/class/power_supply") else {
        return (batteries, ac_online);
    };

    let mut dirs: Vec<_> = entries.flatten().map(|e| e.path()).collect();
    dirs.sort();

    for dir in dirs {
        let Some(name) = dir.file_name().map(|n| n.to_string_lossy().to_string()) else {
            continue;
        };
        let ptype = read_trimmed(&dir.join("type")).unwrap_or_default();

        if ptype.eq_ignore_ascii_case("Mains") || name.starts_with("AC") || name.starts_with("ADP") {
            if let Some(online) = read_u64_file(&dir.join("online")) {
                ac_online = Some(online == 1);
            }
            continue;
        }

        if !ptype.eq_ignore_ascii_case("Battery") && !name.starts_with("BAT") {
            continue;
        }

        let present = read_u64_file(&dir.join("present"))
            .map(|v| v == 1)
            .unwrap_or(true);
        let status = read_trimmed(&dir.join("status")).unwrap_or_else(|| "Unknown".to_string());
        let capacity_percent = read_u64_file(&dir.join("capacity")).map(|v| v.min(100) as u8);

        let voltage_uv = read_u64_file(&dir.join("voltage_now"));
        let voltage_volts = voltage_uv.map(|uv| uv as f32 / 1_000_000.0);

        let power_uw = read_u64_file(&dir.join("power_now"));
        let current_ua = read_u64_file(&dir.join("current_now"));
        let power_watts = if let Some(pw) = power_uw {
            Some(pw as f32 / 1_000_000.0)
        } else if let (Some(ua), Some(uv)) = (current_ua, voltage_uv) {
            Some((ua as f64 * uv as f64 / 1_000_000_000_000.0) as f32)
        } else {
            None
        };

        let energy_full = read_u64_file(&dir.join("energy_full"))
            .or_else(|| read_u64_file(&dir.join("charge_full")));
        let energy_design = read_u64_file(&dir.join("energy_full_design"))
            .or_else(|| read_u64_file(&dir.join("charge_full_design")));

        let health_percent = match (energy_full, energy_design) {
            (Some(full), Some(design)) if design > 0 => {
                Some(((full as f64 / design as f64) * 100.0).clamp(0.0, 100.0) as f32)
            }
            _ => None,
        };

        let cycle_count = read_u64_file(&dir.join("cycle_count"))
            .filter(|&c| c > 0 && c < 100_000)
            .map(|c| c as u32);

        batteries.push(BatteryInfo {
            name,
            present,
            status,
            capacity_percent,
            power_watts,
            voltage_volts,
            health_percent,
            cycle_count,
            technology: read_trimmed(&dir.join("technology")),
            manufacturer: read_trimmed(&dir.join("manufacturer")),
            model_name: read_trimmed(&dir.join("model_name")),
        });
    }

    (batteries, ac_online)
}

pub async fn collect_hardware_inventory() -> HardwareInventory {
    let dmi = Path::new("/sys/class/dmi/id");
    let board = BoardInfo {
        product_name: read_trimmed(&dmi.join("product_name")),
        sys_vendor: read_trimmed(&dmi.join("sys_vendor")),
        bios_version: read_trimmed(&dmi.join("bios_version")),
        board_name: read_trimmed(&dmi.join("board_name")),
    };

    let cpu = read_cpu_hardware_details();
    let gpu = collect_gpu_metrics().await;
    let mem = collect_memory_metrics();
    let (storage, _) = collect_storage_metrics(None, 0.0);
    let (batteries, ac_online) = read_power_supplies();
    let thermals = collect_temperature_metrics();

    HardwareInventory {
        board,
        cpu,
        gpu,
        memory_total_bytes: mem.total_bytes,
        swap_total_bytes: mem.swap_total_bytes,
        storage_devices: storage.block_devices,
        batteries,
        ac_online,
        thermals,
    }
}

