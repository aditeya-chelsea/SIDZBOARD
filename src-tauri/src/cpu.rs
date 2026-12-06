use serde::Serialize;
use std::fs;

#[derive(Debug, Clone, Default)]
pub struct CpuRawTimes {
    pub total: u64,
    pub idle: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CoreMetrics {
    pub core_id: usize,
    pub usage_percent: f32,
    pub frequency_mhz: Option<u32>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CpuMetrics {
    pub usage_percent: f32,
    pub average_frequency_mhz: Option<u32>,
    pub load_avg_1m: f32,
    pub load_avg_5m: f32,
    pub load_avg_15m: f32,
    pub cores: Vec<CoreMetrics>,
    pub total_jiffies: u64,
}

pub fn read_raw_cpu_times() -> (CpuRawTimes, Vec<CpuRawTimes>) {
    let mut aggregate = CpuRawTimes::default();
    let mut per_core = Vec::new();

    let content = match fs::read_to_string("/proc/stat") {
        Ok(c) => c,
        Err(_) => return (aggregate, per_core),
    };

    for line in content.lines() {
        if !line.starts_with("cpu") {
            continue;
        }
        let mut parts = line.split_whitespace();
        let label = match parts.next() {
            Some(l) => l,
            None => continue,
        };

        let vals: Vec<u64> = parts
            .filter_map(|p| p.parse::<u64>().ok())
            .collect();
        if vals.len() < 4 {
            continue;
        }

        // user, nice, system, idle, iowait, irq, softirq, steal
        let idle = vals[3].saturating_add(*vals.get(4).unwrap_or(&0));
        let total: u64 = vals.iter().take(8).sum();
        let times = CpuRawTimes { total, idle };

        if label == "cpu" {
            aggregate = times;
        } else if label[3..].parse::<usize>().is_ok() {
            per_core.push(times);
        }
    }

    (aggregate, per_core)
}

fn read_core_frequencies_mhz(num_cores: usize) -> Vec<Option<u32>> {
    let mut freqs = Vec::with_capacity(num_cores);
    let mut fallback_map = None;

    for i in 0..num_cores {
        let sysfs_path = format!("/sys/devices/system/cpu/cpu{}/cpufreq/scaling_cur_freq", i);
        if let Ok(raw) = fs::read_to_string(&sysfs_path) {
            if let Ok(khz) = raw.trim().parse::<u64>() {
                freqs.push(Some((khz / 1000) as u32));
                continue;
            }
        }

        if fallback_map.is_none() {
            fallback_map = Some(read_proc_cpuinfo_freqs());
        }
        let mhz = fallback_map
            .as_ref()
            .and_then(|map| map.get(i).copied().flatten());
        freqs.push(mhz);
    }

    freqs
}

fn read_proc_cpuinfo_freqs() -> Vec<Option<u32>> {
    let mut list = Vec::new();
    if let Ok(content) = fs::read_to_string("/proc/cpuinfo") {
        for line in content.lines() {
            if let Some((k, v)) = line.split_once(':') {
                if k.trim() == "cpu MHz" {
                    let mhz = v.trim().parse::<f64>().ok().map(|f| f.round() as u32);
                    list.push(mhz);
                }
            }
        }
    }
    list
}

fn read_load_average() -> (f32, f32, f32) {
    if let Ok(content) = fs::read_to_string("/proc/loadavg") {
        let mut parts = content.split_whitespace();
        let l1 = parts.next().and_then(|s| s.parse::<f32>().ok()).unwrap_or(0.0);
        let l5 = parts.next().and_then(|s| s.parse::<f32>().ok()).unwrap_or(0.0);
        let l15 = parts.next().and_then(|s| s.parse::<f32>().ok()).unwrap_or(0.0);
        return (l1, l5, l15);
    }
    (0.0, 0.0, 0.0)
}

fn compute_usage(prev: &CpuRawTimes, curr: &CpuRawTimes) -> f32 {
    let total_delta = curr.total.saturating_sub(prev.total);
    let idle_delta = curr.idle.saturating_sub(prev.idle);
    if total_delta == 0 {
        return 0.0;
    }
    let active = total_delta.saturating_sub(idle_delta) as f64;
    ((active / total_delta as f64) * 100.0).clamp(0.0, 100.0) as f32
}

pub fn collect_cpu_metrics(
    prev_agg: Option<&CpuRawTimes>,
    prev_cores: Option<&[CpuRawTimes]>,
) -> (CpuMetrics, CpuRawTimes, Vec<CpuRawTimes>) {
    let (curr_agg, curr_cores) = read_raw_cpu_times();
    let freqs = read_core_frequencies_mhz(curr_cores.len());
    let (load_avg_1m, load_avg_5m, load_avg_15m) = read_load_average();

    let usage_percent = match prev_agg {
        Some(prev) => compute_usage(prev, &curr_agg),
        None => 0.0,
    };

    let cores: Vec<CoreMetrics> = curr_cores
        .iter()
        .enumerate()
        .map(|(idx, curr)| {
            let usage = prev_cores
                .and_then(|pc| pc.get(idx))
                .map(|prev| compute_usage(prev, curr))
                .unwrap_or(0.0);
            CoreMetrics {
                core_id: idx,
                usage_percent: usage,
                frequency_mhz: freqs.get(idx).copied().flatten(),
            }
        })
        .collect();

    let valid_freqs: Vec<u32> = cores.iter().filter_map(|c| c.frequency_mhz).collect();
    let average_frequency_mhz = if valid_freqs.is_empty() {
        None
    } else {
        let sum: u64 = valid_freqs.iter().map(|&f| f as u64).sum();
        Some((sum / valid_freqs.len() as u64) as u32)
    };

    let metrics = CpuMetrics {
        usage_percent,
        average_frequency_mhz,
        load_avg_1m,
        load_avg_5m,
        load_avg_15m,
        cores,
        total_jiffies: curr_agg.total,
    };

    (metrics, curr_agg, curr_cores)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_collect_cpu_metrics_delta() {
        let (_m1, agg1, cores1) = collect_cpu_metrics(None, None);
        std::thread::sleep(std::time::Duration::from_millis(40));
        let (m2, _agg2, _cores2) = collect_cpu_metrics(Some(&agg1), Some(&cores1));
        assert!(!m2.cores.is_empty());
        assert!(m2.usage_percent >= 0.0 && m2.usage_percent <= 100.0);
        assert!(m2.total_jiffies >= agg1.total);
    }
}

