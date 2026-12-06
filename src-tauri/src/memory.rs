use serde::Serialize;
use std::fs;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MemoryMetrics {
    pub total_bytes: u64,
    pub used_bytes: u64,
    pub available_bytes: u64,
    pub free_bytes: u64,
    pub buffers_bytes: u64,
    pub cached_bytes: u64,
    pub usage_percent: f32,
    pub swap_total_bytes: u64,
    pub swap_used_bytes: u64,
    pub swap_free_bytes: u64,
    pub swap_usage_percent: f32,
}

pub fn collect_memory_metrics() -> MemoryMetrics {
    let mut mem_total = 0u64;
    let mut mem_free = 0u64;
    let mut mem_available = 0u64;
    let mut buffers = 0u64;
    let mut cached = 0u64;
    let mut s_reclaimable = 0u64;
    let mut swap_total = 0u64;
    let mut swap_free = 0u64;
    let mut has_available = false;

    if let Ok(content) = fs::read_to_string("/proc/meminfo") {
        for line in content.lines() {
            let mut parts = line.split_whitespace();
            let key = match parts.next() {
                Some(k) => k.trim_end_matches(':'),
                None => continue,
            };
            let val_kb = match parts.next().and_then(|v| v.parse::<u64>().ok()) {
                Some(v) => v * 1024,
                None => continue,
            };

            match key {
                "MemTotal" => mem_total = val_kb,
                "MemFree" => mem_free = val_kb,
                "MemAvailable" => {
                    mem_available = val_kb;
                    has_available = true;
                }
                "Buffers" => buffers = val_kb,
                "Cached" => cached = val_kb,
                "SReclaimable" => s_reclaimable = val_kb,
                "SwapTotal" => swap_total = val_kb,
                "SwapFree" => swap_free = val_kb,
                _ => {}
            }
        }
    }

    if !has_available {
        mem_available = mem_free.saturating_add(buffers).saturating_add(cached);
    }

    let used_bytes = mem_total.saturating_sub(mem_available);
    let usage_percent = if mem_total > 0 {
        ((used_bytes as f64 / mem_total as f64) * 100.0).clamp(0.0, 100.0) as f32
    } else {
        0.0
    };

    let swap_used_bytes = swap_total.saturating_sub(swap_free);
    let swap_usage_percent = if swap_total > 0 {
        ((swap_used_bytes as f64 / swap_total as f64) * 100.0).clamp(0.0, 100.0) as f32
    } else {
        0.0
    };

    MemoryMetrics {
        total_bytes: mem_total,
        used_bytes,
        available_bytes: mem_available,
        free_bytes: mem_free,
        buffers_bytes: buffers,
        cached_bytes: cached.saturating_add(s_reclaimable),
        usage_percent,
        swap_total_bytes: swap_total,
        swap_used_bytes,
        swap_free_bytes: swap_free,
        swap_usage_percent,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_collect_memory_metrics_sane() {
        let m = collect_memory_metrics();
        assert!(m.total_bytes > 0);
        assert!(m.used_bytes <= m.total_bytes);
        assert!(m.usage_percent >= 0.0 && m.usage_percent <= 100.0);
    }
}

