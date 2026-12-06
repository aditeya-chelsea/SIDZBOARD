use serde::Serialize;
use std::time::Duration;
use tokio::process::Command;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GpuDeviceMetrics {
    pub index: usize,
    pub name: String,
    pub vendor: String,
    pub driver_version: Option<String>,
    pub utilization_percent: Option<f32>,
    pub memory_used_mib: Option<u64>,
    pub memory_total_mib: Option<u64>,
    pub temperature_celsius: Option<f32>,
    pub power_draw_watts: Option<f32>,
    pub power_limit_watts: Option<f32>,
    pub clock_graphics_mhz: Option<u32>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GpuMetrics {
    pub available: bool,
    pub source: String,
    pub gpus: Vec<GpuDeviceMetrics>,
    pub primary_utilization_percent: Option<f32>,
    pub primary_temperature_celsius: Option<f32>,
    pub primary_memory_used_mib: Option<u64>,
    pub primary_memory_total_mib: Option<u64>,
}

fn parse_optional_f32(s: &str) -> Option<f32> {
    let trimmed = s.trim();
    if trimmed.is_empty() || trimmed.eq_ignore_ascii_case("[N/A]") || trimmed.eq_ignore_ascii_case("N/A") {
        None
    } else {
        trimmed.parse::<f32>().ok()
    }
}

fn parse_optional_u64(s: &str) -> Option<u64> {
    let trimmed = s.trim();
    if trimmed.is_empty() || trimmed.eq_ignore_ascii_case("[N/A]") || trimmed.eq_ignore_ascii_case("N/A") {
        None
    } else {
        trimmed.parse::<u64>().ok()
    }
}

fn parse_optional_u32(s: &str) -> Option<u32> {
    let trimmed = s.trim();
    if trimmed.is_empty() || trimmed.eq_ignore_ascii_case("[N/A]") || trimmed.eq_ignore_ascii_case("N/A") {
        None
    } else {
        trimmed.parse::<u32>().ok()
    }
}

pub async fn collect_gpu_metrics() -> GpuMetrics {
    let nvidia_bin = ["/usr/bin/nvidia-smi", "/usr/local/bin/nvidia-smi"]
        .into_iter()
        .find(|p| std::path::Path::new(p).is_file());

    if let Some(bin) = nvidia_bin {
        let cmd = Command::new(bin)
            .args([
                "--query-gpu=index,name,driver_version,utilization.gpu,memory.used,memory.total,temperature.gpu,power.draw,power.limit,clocks.current.graphics",
                "--format=csv,noheader,nounits",
            ])
            .output();

        if let Ok(Ok(output)) = tokio::time::timeout(Duration::from_millis(1200), cmd).await {
            if output.status.success() {
                let stdout = String::from_utf8_lossy(&output.stdout);
                let mut gpus = Vec::new();

                for line in stdout.lines() {
                    let line = line.trim();
                    if line.is_empty() {
                        continue;
                    }
                    let cols: Vec<&str> = line.split(',').collect();
                    if cols.len() < 10 {
                        continue;
                    }
                    let index = cols[0].trim().parse::<usize>().unwrap_or(gpus.len());
                    let name = cols[1].trim().to_string();
                    let driver = {
                        let d = cols[2].trim();
                        if d.is_empty() { None } else { Some(d.to_string()) }
                    };

                    gpus.push(GpuDeviceMetrics {
                        index,
                        name,
                        vendor: "NVIDIA".to_string(),
                        driver_version: driver,
                        utilization_percent: parse_optional_f32(cols[3]),
                        memory_used_mib: parse_optional_u64(cols[4]),
                        memory_total_mib: parse_optional_u64(cols[5]),
                        temperature_celsius: parse_optional_f32(cols[6]),
                        power_draw_watts: parse_optional_f32(cols[7]),
                        power_limit_watts: parse_optional_f32(cols[8]),
                        clock_graphics_mhz: parse_optional_u32(cols[9]),
                    });
                }

                if !gpus.is_empty() {
                    let primary = &gpus[0];
                    return GpuMetrics {
                        available: true,
                        source: "nvidia-smi".to_string(),
                        primary_utilization_percent: primary.utilization_percent,
                        primary_temperature_celsius: primary.temperature_celsius,
                        primary_memory_used_mib: primary.memory_used_mib,
                        primary_memory_total_mib: primary.memory_total_mib,
                        gpus,
                    };
                }
            }
        }
    }

    // Fallback: inspect DRM sysfs for non-NVIDIA or driverless GPUs (no fabricated metrics)
    let mut drm_gpus = Vec::new();
    if let Ok(entries) = std::fs::read_dir("/sys/class/drm") {
        for entry in entries.flatten() {
            let fname = entry.file_name().to_string_lossy().to_string();
            if !fname.starts_with("card") || fname.contains('-') {
                continue;
            }
            let dev_path = entry.path().join("device");
            let vendor_hex = std::fs::read_to_string(dev_path.join("vendor"))
                .unwrap_or_default()
                .trim()
                .to_string();
            if vendor_hex.is_empty() {
                continue;
            }
            let vendor = match vendor_hex.as_str() {
                "0x8086" => "Intel",
                "0x1002" => "AMD",
                "0x10de" => "NVIDIA",
                _ => "Graphics Adapter",
            }
            .to_string();

            let uevent = std::fs::read_to_string(dev_path.join("uevent")).unwrap_or_default();
            let driver_version = uevent
                .lines()
                .find_map(|l| l.strip_prefix("DRIVER=").map(|s| s.to_string()));
            let pci_slot = uevent
                .lines()
                .find_map(|l| l.strip_prefix("PCI_SLOT_NAME=").map(|s| s.to_string()));

            let name = match &pci_slot {
                Some(slot) => format!("{} Integrated/Discrete GPU ({})", vendor, slot),
                None => format!("{} Graphics Device", vendor),
            };

            // Read AMD/Intel busy percent if exposed
            let util = std::fs::read_to_string(dev_path.join("gpu_busy_percent"))
                .ok()
                .and_then(|s| s.trim().parse::<f32>().ok());

            drm_gpus.push(GpuDeviceMetrics {
                index: drm_gpus.len(),
                name,
                vendor,
                driver_version,
                utilization_percent: util,
                memory_used_mib: None,
                memory_total_mib: None,
                temperature_celsius: None,
                power_draw_watts: None,
                power_limit_watts: None,
                clock_graphics_mhz: None,
            });
        }
    }

    if !drm_gpus.is_empty() {
        let primary_util = drm_gpus.first().and_then(|g| g.utilization_percent);
        return GpuMetrics {
            available: true,
            source: "sysfs-drm".to_string(),
            primary_utilization_percent: primary_util,
            primary_temperature_celsius: None,
            primary_memory_used_mib: None,
            primary_memory_total_mib: None,
            gpus: drm_gpus,
        };
    }

    GpuMetrics {
        available: false,
        source: "unavailable".to_string(),
        gpus: Vec::new(),
        primary_utilization_percent: None,
        primary_temperature_celsius: None,
        primary_memory_used_mib: None,
        primary_memory_total_mib: None,
    }
}

