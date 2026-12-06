use crate::error::{AppError, AppResult};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::time::Duration;
use tokio::process::Command;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceEntry {
    pub unit: String,
    pub description: String,
    pub load_state: String,
    pub active_state: String,
    pub sub_state: String,
    pub unit_file_state: String,
    pub scope: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServicesOverview {
    pub available: bool,
    pub services: Vec<ServiceEntry>,
    pub message: Option<String>,
}

#[derive(Debug, Deserialize)]
struct SystemctlUnitJson {
    unit: String,
    load: String,
    active: String,
    sub: String,
    description: Option<String>,
}

#[derive(Debug, Deserialize)]
struct SystemctlUnitFileJson {
    unit_file: String,
    state: String,
}

fn validate_unit_name(unit: &str) -> AppResult<()> {
    if unit.is_empty() || unit.len() > 160 {
        return Err(AppError::Validation("Invalid systemd unit name length.".to_string()));
    }
    if !unit.ends_with(".service") {
        return Err(AppError::Validation("Only .service units may be controlled.".to_string()));
    }
    let valid_chars = unit
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.' | '@' | ':'));
    if !valid_chars || unit.contains("..") || unit.starts_with('-') {
        return Err(AppError::Validation("Unit name contains disallowed characters.".to_string()));
    }
    Ok(())
}

fn resolve_trusted_bin(candidates: &[&'static str]) -> Option<&'static str> {
    for &path in candidates {
        if std::path::Path::new(path).is_file() {
            return Some(path);
        }
    }
    None
}

fn systemctl_bin() -> AppResult<&'static str> {
    resolve_trusted_bin(&["/usr/bin/systemctl", "/bin/systemctl"])
        .ok_or_else(|| AppError::Command("systemctl binary not found in /usr/bin or /bin.".to_string()))
}

fn pkexec_bin() -> AppResult<&'static str> {
    resolve_trusted_bin(&["/usr/bin/pkexec"])
        .ok_or_else(|| AppError::Command("pkexec binary not found in /usr/bin.".to_string()))
}

async fn read_unit_file_states(user_scope: bool) -> HashMap<String, String> {
    let mut map = HashMap::new();
    let Ok(bin) = systemctl_bin() else {
        return map;
    };
    let mut cmd = Command::new(bin);
    if user_scope {
        cmd.arg("--user");
    }
    cmd.args(["list-unit-files", "--type=service", "--no-pager", "--output=json"]);

    if let Ok(Ok(out)) = tokio::time::timeout(Duration::from_millis(2000), cmd.output()).await {
        if out.status.success() {
            if let Ok(items) = serde_json::from_slice::<Vec<SystemctlUnitFileJson>>(&out.stdout) {
                for item in items {
                    map.insert(item.unit_file, item.state);
                }
            }
        }
    }
    map
}

async fn list_scope_services(user_scope: bool) -> AppResult<Vec<ServiceEntry>> {
    let mut cmd = Command::new(systemctl_bin()?);
    if user_scope {
        cmd.arg("--user");
    }
    cmd.args(["list-units", "--type=service", "--all", "--no-pager", "--output=json"]);

    let out = tokio::time::timeout(Duration::from_millis(2500), cmd.output())
        .await
        .map_err(|_| AppError::Command("systemctl timed out".to_string()))??;

    if !out.status.success() {
        let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
        return Err(AppError::Command(stderr));
    }

    let file_states = read_unit_file_states(user_scope).await;
    let units: Vec<SystemctlUnitJson> = serde_json::from_slice(&out.stdout)
        .map_err(|e| AppError::Command(format!("Failed to parse systemctl output: {}", e)))?;

    let scope = if user_scope { "user" } else { "system" }.to_string();
    let entries = units
        .into_iter()
        .map(|u| {
            let unit_file_state = file_states
                .get(&u.unit)
                .cloned()
                .unwrap_or_else(|| "unknown".to_string());
            ServiceEntry {
                unit: u.unit,
                description: u.description.unwrap_or_default(),
                load_state: u.load,
                active_state: u.active,
                sub_state: u.sub,
                unit_file_state,
                scope: scope.clone(),
            }
        })
        .collect();

    Ok(entries)
}

pub async fn collect_services() -> ServicesOverview {
    let mut services = Vec::new();
    let mut errors = Vec::new();

    match list_scope_services(false).await {
        Ok(sys) => services.extend(sys),
        Err(e) => errors.push(format!("system scope: {}", e)),
    }

    if let Ok(usr) = list_scope_services(true).await {
        services.extend(usr);
    }

    if services.is_empty() && !errors.is_empty() {
        return ServicesOverview {
            available: false,
            services,
            message: Some(errors.join("; ")),
        };
    }

    services.sort_by(|a, b| {
        (b.active_state == "active")
            .cmp(&(a.active_state == "active"))
            .then_with(|| a.unit.cmp(&b.unit))
    });

    ServicesOverview {
        available: true,
        services,
        message: None,
    }
}

pub async fn control_service(unit: &str, action: &str, scope: &str) -> AppResult<String> {
    validate_unit_name(unit)?;

    let valid_action = match action {
        "start" | "stop" | "restart" => action,
        _ => {
            return Err(AppError::Validation(
                "Action must be one of: start, stop, restart.".to_string(),
            ))
        }
    };

    let sys_bin = systemctl_bin()?;
    let output = if scope == "user" {
        Command::new(sys_bin)
            .args(["--user", valid_action, "--", unit])
            .output()
            .await?
    } else if scope == "system" {
        // Use pkexec with absolute binary paths so PolicyKit prompts cleanly without PATH hijacking
        let pk_bin = pkexec_bin()?;
        Command::new(pk_bin)
            .args([sys_bin, valid_action, "--", unit])
            .output()
            .await?
    } else {
        return Err(AppError::Validation("Invalid service scope.".to_string()));
    };

    if output.status.success() {
        Ok(format!("Executed '{}' on {} ({})", valid_action, unit, scope))
    } else {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        if stderr.is_empty() {
            Err(AppError::Command(format!(
                "Service action '{}' cancelled or failed (exit {}).",
                valid_action,
                output.status.code().unwrap_or(-1)
            )))
        } else {
            Err(AppError::Command(stderr))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_unit_name_validation_rejects_injection() {
        assert!(validate_unit_name("NetworkManager.service").is_ok());
        assert!(validate_unit_name("user@1000.service").is_ok());
        assert!(validate_unit_name("ssh.service; rm -rf /").is_err());
        assert!(validate_unit_name("../evil.service").is_err());
        assert!(validate_unit_name("-flag.service").is_err());
        assert!(validate_unit_name("nginx").is_err());
    }
}

