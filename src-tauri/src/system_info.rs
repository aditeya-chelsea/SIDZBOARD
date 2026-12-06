use serde::Serialize;
use std::ffi::CStr;
use std::fs;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemIdentity {
    pub hostname: String,
    pub distro: String,
    pub distro_version: String,
    pub kernel: String,
    pub architecture: String,
    pub uptime_seconds: u64,
    pub cpu_model: String,
    pub cpu_cores_logical: usize,
    pub cpu_cores_physical: usize,
    pub gpu_model: Option<String>,
    pub total_memory_bytes: u64,
    pub total_swap_bytes: u64,
}

pub fn read_hostname() -> String {
    if let Ok(name) = fs::read_to_string("/etc/hostname") {
        let trimmed = name.trim();
        if !trimmed.is_empty() {
            return trimmed.to_string();
        }
    }
    if let Ok(name) = fs::read_to_string("/proc/sys/kernel/hostname") {
        let trimmed = name.trim();
        if !trimmed.is_empty() {
            return trimmed.to_string();
        }
    }
    "linux-host".to_string()
}

pub fn read_os_release() -> (String, String) {
    let content = match fs::read_to_string("/etc/os-release") {
        Ok(c) => c,
        Err(_) => return ("Linux".to_string(), "Unknown".to_string()),
    };

    let mut pretty = None;
    let mut name = None;
    let mut version = None;

    for line in content.lines() {
        let line = line.trim();
        if let Some(val) = line.strip_prefix("PRETTY_NAME=") {
            pretty = Some(val.trim_matches('"').to_string());
        } else if let Some(val) = line.strip_prefix("NAME=") {
            name = Some(val.trim_matches('"').to_string());
        } else if let Some(val) = line.strip_prefix("VERSION_ID=") {
            version = Some(val.trim_matches('"').to_string());
        }
    }

    let distro = pretty.or(name).unwrap_or_else(|| "Linux".to_string());
    let ver = version.unwrap_or_else(|| "".to_string());
    (distro, ver)
}

pub fn read_uname() -> (String, String) {
    unsafe {
        let mut uts: libc::utsname = std::mem::zeroed();
        if libc::uname(&mut uts) == 0 {
            let release = CStr::from_ptr(uts.release.as_ptr())
                .to_string_lossy()
                .to_string();
            let machine = CStr::from_ptr(uts.machine.as_ptr())
                .to_string_lossy()
                .to_string();
            return (release, machine);
        }
    }
    ("Unknown".to_string(), "x86_64".to_string())
}

pub fn read_uptime_seconds() -> u64 {
    if let Ok(content) = fs::read_to_string("/proc/uptime") {
        if let Some(first) = content.split_whitespace().next() {
            if let Ok(secs) = first.parse::<f64>() {
                return secs.max(0.0) as u64;
            }
        }
    }
    0
}

pub fn read_cpu_identity() -> (String, usize, usize) {
    let content = match fs::read_to_string("/proc/cpuinfo") {
        Ok(c) => c,
        Err(_) => return ("Unknown Processor".to_string(), 1, 1),
    };

    let mut model = String::new();
    let mut logical_count = 0usize;
    let mut physical_cores = std::collections::HashSet::new();
    let mut current_phys_id = String::new();
    let mut current_core_id = String::new();

    for line in content.lines() {
        if line.trim().is_empty() {
            if !current_core_id.is_empty() {
                physical_cores.insert((current_phys_id.clone(), current_core_id.clone()));
            }
            current_phys_id.clear();
            current_core_id.clear();
            continue;
        }
        if let Some((key, val)) = line.split_once(':') {
            let k = key.trim();
            let v = val.trim();
            match k {
                "processor" => logical_count += 1,
                "model name" if model.is_empty() => model = v.to_string(),
                "physical id" => current_phys_id = v.to_string(),
                "core id" => current_core_id = v.to_string(),
                _ => {}
            }
        }
    }

    if !current_core_id.is_empty() {
        physical_cores.insert((current_phys_id, current_core_id));
    }

    let phys = if physical_cores.is_empty() {
        logical_count.max(1)
    } else {
        physical_cores.len()
    };

    if model.is_empty() {
        model = "Unknown Processor".to_string();
    }

    (model, logical_count.max(1), phys)
}

pub fn collect_system_identity(
    gpu_model: Option<String>,
    total_memory_bytes: u64,
    total_swap_bytes: u64,
) -> SystemIdentity {
    let hostname = read_hostname();
    let (distro, distro_version) = read_os_release();
    let (kernel, architecture) = read_uname();
    let uptime_seconds = read_uptime_seconds();
    let (cpu_model, cpu_cores_logical, cpu_cores_physical) = read_cpu_identity();

    SystemIdentity {
        hostname,
        distro,
        distro_version,
        kernel,
        architecture,
        uptime_seconds,
        cpu_model,
        cpu_cores_logical,
        cpu_cores_physical,
        gpu_model,
        total_memory_bytes,
        total_swap_bytes,
    }
}

