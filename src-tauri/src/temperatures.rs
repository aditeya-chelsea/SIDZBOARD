use serde::Serialize;
use std::fs;
use std::path::Path;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TemperatureSensor {
    pub id: String,
    pub label: String,
    pub source: String,
    pub temperature_celsius: f32,
    pub max_celsius: Option<f32>,
    pub critical_celsius: Option<f32>,
    pub category: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TemperatureMetrics {
    pub available: bool,
    pub cpu_celsius: Option<f32>,
    pub sensors: Vec<TemperatureSensor>,
}

fn read_millidegrees(path: &Path) -> Option<f32> {
    fs::read_to_string(path)
        .ok()
        .and_then(|s| s.trim().parse::<i64>().ok())
        .map(|m| m as f32 / 1000.0)
}

fn categorize_sensor(driver: &str, label: &str) -> String {
    let dl = driver.to_lowercase();
    let ll = label.to_lowercase();
    if dl.contains("coretemp") || dl.contains("k10temp") || dl.contains("zenpower") || ll.contains("package") || ll.contains("core") {
        "CPU".to_string()
    } else if dl.contains("nvme") || ll.contains("composite") || ll.contains("sensor") {
        if dl.contains("nvme") {
            "Storage".to_string()
        } else {
            "System".to_string()
        }
    } else if dl.contains("iwlwifi") || dl.contains("wifi") {
        "Wireless".to_string()
    } else if dl.contains("amdgpu") || dl.contains("nouveau") || dl.contains("nvidia") {
        "GPU".to_string()
    } else if dl.contains("acpitz") {
        "ACPI".to_string()
    } else {
        "System".to_string()
    }
}

pub fn collect_temperature_metrics() -> TemperatureMetrics {
    let mut sensors = Vec::new();

    if let Ok(entries) = fs::read_dir("/sys/class/hwmon") {
        let mut dirs: Vec<_> = entries.flatten().map(|e| e.path()).collect();
        dirs.sort();

        for hwmon_dir in dirs {
            let driver_name = fs::read_to_string(hwmon_dir.join("name"))
                .unwrap_or_else(|_| "hwmon".to_string())
                .trim()
                .to_string();

            let Ok(files) = fs::read_dir(&hwmon_dir) else {
                continue;
            };

            let mut temp_indices: Vec<String> = files
                .flatten()
                .filter_map(|f| {
                    let name = f.file_name().to_string_lossy().to_string();
                    if name.starts_with("temp") && name.ends_with("_input") {
                        Some(
                            name.trim_start_matches("temp")
                                .trim_end_matches("_input")
                                .to_string(),
                        )
                    } else {
                        None
                    }
                })
                .collect();

            temp_indices.sort_by_key(|idx| idx.parse::<usize>().unwrap_or(999));

            for idx in temp_indices {
                let input_path = hwmon_dir.join(format!("temp{}_input", idx));
                let Some(temp_c) = read_millidegrees(&input_path) else {
                    continue;
                };
                if !(-40.0..=150.0).contains(&temp_c) {
                    continue;
                }

                let label = fs::read_to_string(hwmon_dir.join(format!("temp{}_label", idx)))
                    .map(|s| s.trim().to_string())
                    .ok()
                    .filter(|s| !s.is_empty())
                    .unwrap_or_else(|| format!("{} #{}", driver_name, idx));

                let max_c = read_millidegrees(&hwmon_dir.join(format!("temp{}_max", idx)));
                let crit_c = read_millidegrees(&hwmon_dir.join(format!("temp{}_crit", idx)));
                let category = categorize_sensor(&driver_name, &label);
                let hwmon_id = hwmon_dir
                    .file_name()
                    .map(|n| n.to_string_lossy().to_string())
                    .unwrap_or_else(|| "hwmon".to_string());

                sensors.push(TemperatureSensor {
                    id: format!("{}-temp{}", hwmon_id, idx),
                    label,
                    source: driver_name.clone(),
                    temperature_celsius: temp_c,
                    max_celsius: max_c,
                    critical_celsius: crit_c,
                    category,
                });
            }
        }
    }

    // Fallback to thermal_zone if hwmon yielded nothing
    if sensors.is_empty() {
        if let Ok(entries) = fs::read_dir("/sys/class/thermal") {
            let mut zones: Vec<_> = entries.flatten().map(|e| e.path()).collect();
            zones.sort();
            for zone in zones {
                let Some(zname) = zone.file_name().map(|s| s.to_string_lossy().to_string()) else {
                    continue;
                };
                if !zname.starts_with("thermal_zone") {
                    continue;
                }
                let Some(temp_c) = read_millidegrees(&zone.join("temp")) else {
                    continue;
                };
                if !(-40.0..=150.0).contains(&temp_c) {
                    continue;
                }
                let ttype = fs::read_to_string(zone.join("type"))
                    .unwrap_or_else(|_| zname.clone())
                    .trim()
                    .to_string();

                sensors.push(TemperatureSensor {
                    id: zname,
                    label: ttype.clone(),
                    source: "thermal_zone".to_string(),
                    temperature_celsius: temp_c,
                    max_celsius: None,
                    critical_celsius: None,
                    category: categorize_sensor(&ttype, &ttype),
                });
            }
        }
    }

    // Pick best CPU package temperature reading
    let cpu_celsius = sensors
        .iter()
        .find(|s| {
            s.category == "CPU"
                && (s.label.to_lowercase().contains("package")
                    || s.label.to_lowercase().contains("tctl")
                    || s.label.to_lowercase().contains("tdie"))
        })
        .or_else(|| sensors.iter().find(|s| s.category == "CPU"))
        .or_else(|| sensors.iter().find(|s| s.source == "acpitz"))
        .map(|s| s.temperature_celsius);

    TemperatureMetrics {
        available: !sensors.is_empty(),
        cpu_celsius,
        sensors,
    }
}

