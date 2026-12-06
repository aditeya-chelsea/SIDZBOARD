use crate::error::{AppError, AppResult};
use serde::Serialize;
use std::collections::HashMap;
use std::fs;
use std::path::Path;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessEntry {
    pub pid: u32,
    pub ppid: u32,
    pub name: String,
    pub command: String,
    pub user: String,
    pub state: String,
    pub cpu_percent: f32,
    pub memory_bytes: u64,
    pub memory_percent: f32,
    pub threads: u32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessSnapshot {
    pub processes: Vec<ProcessEntry>,
    pub total_count: usize,
    pub running_count: usize,
}

fn read_uid_map() -> HashMap<u32, String> {
    let mut map = HashMap::new();
    if let Ok(content) = fs::read_to_string("/etc/passwd") {
        for line in content.lines() {
            let cols: Vec<&str> = line.split(':').collect();
            if cols.len() >= 3 {
                if let Ok(uid) = cols[2].parse::<u32>() {
                    map.insert(uid, cols[0].to_string());
                }
            }
        }
    }
    map
}

fn page_size_bytes() -> u64 {
    unsafe {
        let ps = libc::sysconf(libc::_SC_PAGESIZE);
        if ps > 0 { ps as u64 } else { 4096 }
    }
}

fn parse_proc_stat(content: &str) -> Option<(String, String, u32, u64, u32, u64)> {
    let open_paren = content.find('(')?;
    let close_paren = content.rfind(')')?;
    if close_paren <= open_paren {
        return None;
    }

    let comm = content[open_paren + 1..close_paren].to_string();
    let rest = content[close_paren + 2..].trim();
    let fields: Vec<&str> = rest.split_whitespace().collect();
    if fields.len() < 22 {
        return None;
    }

    // fields[0] = state (index 2 in stat)
    // fields[1] = ppid (index 3)
    // fields[11] = utime (index 13)
    // fields[12] = stime (index 14)
    // fields[17] = num_threads (index 19)
    // fields[21] = rss in pages (index 23)
    let state = fields[0].to_string();
    let ppid = fields[1].parse::<u32>().unwrap_or(0);
    let utime = fields[11].parse::<u64>().unwrap_or(0);
    let stime = fields[12].parse::<u64>().unwrap_or(0);
    let threads = fields[17].parse::<u32>().unwrap_or(1);
    let rss_pages = fields[21].parse::<u64>().unwrap_or(0);

    Some((comm, state, ppid, utime.saturating_add(stime), threads, rss_pages))
}

fn read_proc_uid(pid_dir: &Path) -> Option<u32> {
    let status = fs::read_to_string(pid_dir.join("status")).ok()?;
    for line in status.lines() {
        if let Some(rest) = line.strip_prefix("Uid:") {
            return rest.split_whitespace().next()?.parse::<u32>().ok();
        }
    }
    None
}

fn read_proc_cmdline(pid_dir: &Path, fallback: &str) -> String {
    if let Ok(bytes) = fs::read(pid_dir.join("cmdline")) {
        if !bytes.is_empty() {
            let text = bytes
                .split(|&b| b == 0)
                .filter(|s| !s.is_empty())
                .map(|s| String::from_utf8_lossy(s).to_string())
                .collect::<Vec<_>>()
                .join(" ");
            if !text.is_empty() {
                return text;
            }
        }
    }
    fallback.to_string()
}

pub fn collect_processes(
    prev_proc_ticks: &HashMap<u32, u64>,
    prev_total_jiffies: u64,
    curr_total_jiffies: u64,
    total_memory_bytes: u64,
    num_logical_cores: usize,
) -> (ProcessSnapshot, HashMap<u32, u64>) {
    let uid_map = read_uid_map();
    let page_size = page_size_bytes();
    let total_jiffies_delta = curr_total_jiffies.saturating_sub(prev_total_jiffies);
    let cores_factor = (num_logical_cores.max(1)) as f64;

    let mut new_ticks = HashMap::new();
    let mut processes = Vec::new();
    let mut running_count = 0usize;

    if let Ok(entries) = fs::read_dir("/proc") {
        for entry in entries.flatten() {
            let fname = entry.file_name();
            let Some(pid_str) = fname.to_str() else {
                continue;
            };
            let Ok(pid) = pid_str.parse::<u32>() else {
                continue;
            };
            let pid_dir = entry.path();
            let Ok(stat_raw) = fs::read_to_string(pid_dir.join("stat")) else {
                continue;
            };
            let Some((name, state, ppid, ticks, threads, rss_pages)) = parse_proc_stat(&stat_raw) else {
                continue;
            };

            if state == "R" {
                running_count += 1;
            }

            new_ticks.insert(pid, ticks);

            let cpu_percent = if total_jiffies_delta > 0 {
                if let Some(&prev_t) = prev_proc_ticks.get(&pid) {
                    let dt = ticks.saturating_sub(prev_t) as f64;
                    ((dt / total_jiffies_delta as f64) * 100.0 * cores_factor).clamp(0.0, 100.0 * cores_factor) as f32
                } else {
                    0.0
                }
            } else {
                0.0
            };

            let memory_bytes = rss_pages.saturating_mul(page_size);
            let memory_percent = if total_memory_bytes > 0 {
                ((memory_bytes as f64 / total_memory_bytes as f64) * 100.0).clamp(0.0, 100.0) as f32
            } else {
                0.0
            };

            let user = read_proc_uid(&pid_dir)
                .map(|uid| uid_map.get(&uid).cloned().unwrap_or_else(|| uid.to_string()))
                .unwrap_or_else(|| "unknown".to_string());

            let command = read_proc_cmdline(&pid_dir, &name);

            processes.push(ProcessEntry {
                pid,
                ppid,
                name,
                command,
                user,
                state,
                cpu_percent,
                memory_bytes,
                memory_percent,
                threads,
            });
        }
    }

    processes.sort_by(|a, b| {
        b.cpu_percent
            .partial_cmp(&a.cpu_percent)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| b.memory_bytes.cmp(&a.memory_bytes))
    });

    let total_count = processes.len();
    (
        ProcessSnapshot {
            processes,
            total_count,
            running_count,
        },
        new_ticks,
    )
}

pub fn terminate_process(pid: u32, force: bool) -> AppResult<()> {
    // Reject PID 0, init (PID 1), and out-of-range PIDs (> Linux PID_MAX_LIMIT 4_194_304)
    // to prevent signed i32 wraparound (-1 would signal all user processes).
    if pid <= 1 || pid > 4_194_304 {
        return Err(AppError::Validation(
            "Refusing to signal PID 0, init (PID 1), or out-of-range PID.".to_string(),
        ));
    }
    let self_pid = std::process::id();
    if pid == self_pid {
        return Err(AppError::Validation(
            "Refusing to terminate SIDZBOARD itself.".to_string(),
        ));
    }

    let target_pid = i32::try_from(pid)
        .map_err(|_| AppError::Validation("Invalid PID range.".to_string()))?;
    let sig = if force { libc::SIGKILL } else { libc::SIGTERM };
    let res = unsafe { libc::kill(target_pid as libc::pid_t, sig) };
    if res == 0 {
        Ok(())
    } else {
        let err = std::io::Error::last_os_error();
        if err.raw_os_error() == Some(libc::EPERM) {
            Err(AppError::Permission(format!(
                "Insufficient permissions to signal PID {}. Try elevating or stopping the owning service.",
                pid
            )))
        } else if err.raw_os_error() == Some(libc::ESRCH) {
            Err(AppError::Command(format!("Process {} no longer exists.", pid)))
        } else {
            Err(AppError::Io(err))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_refuses_pid_0_and_1_and_self_and_overflow() {
        assert!(terminate_process(0, false).is_err());
        assert!(terminate_process(1, false).is_err());
        assert!(terminate_process(std::process::id(), false).is_err());
        assert!(terminate_process(u32::MAX, false).is_err());
        assert!(terminate_process(4_194_305, false).is_err());
    }
}

