mod cpu;
mod database;
mod error;
mod gpu;
mod hardware;
mod memory;
mod network;
mod processes;
mod services;
mod storage;
mod system_info;
mod telemetry;
mod temperatures;

use database::{current_epoch_ms, DatabaseDiagnostics, HistoricalPoint};
use error::AppResult;
use hardware::{collect_hardware_inventory, HardwareInventory};
use processes::{terminate_process, ProcessSnapshot};
use services::{collect_services, control_service, ServicesOverview};
use std::sync::Arc;
use tauri::State;
use telemetry::{spawn_telemetry_loop, AppSettings, AppState, LiveTelemetrySnapshot};

#[tauri::command]
async fn get_live_telemetry(state: State<'_, Arc<AppState>>) -> AppResult<LiveTelemetrySnapshot> {
    Ok(state.sample_live(false).await)
}

#[tauri::command]
async fn get_processes(state: State<'_, Arc<AppState>>) -> AppResult<ProcessSnapshot> {
    Ok(state.sample_processes().await)
}

#[tauri::command]
async fn kill_process(pid: u32, force: bool) -> AppResult<()> {
    terminate_process(pid, force)
}

#[tauri::command]
async fn get_hardware_inventory() -> AppResult<HardwareInventory> {
    Ok(collect_hardware_inventory().await)
}

#[tauri::command]
async fn get_services() -> AppResult<ServicesOverview> {
    Ok(collect_services().await)
}

#[tauri::command]
async fn perform_service_action(unit: String, action: String, scope: String) -> AppResult<String> {
    control_service(&unit, &action, &scope).await
}

#[tauri::command]
async fn get_history(
    state: State<'_, Arc<AppState>>,
    range_minutes: u64,
    max_points: usize,
) -> AppResult<Vec<HistoricalPoint>> {
    let clamped_mins = range_minutes.clamp(1, 10080);
    let since_ms = current_epoch_ms() - (clamped_mins as i64) * 60_000;
    Ok(state.db.query_history(since_ms, max_points.clamp(20, 600)))
}

#[tauri::command]
async fn get_database_diagnostics(
    state: State<'_, Arc<AppState>>,
) -> AppResult<DatabaseDiagnostics> {
    Ok(state.db.diagnostics())
}

#[tauri::command]
async fn clear_history_database(state: State<'_, Arc<AppState>>) -> AppResult<()> {
    state.db.clear_history()
}

#[tauri::command]
async fn get_settings(state: State<'_, Arc<AppState>>) -> AppResult<AppSettings> {
    Ok(state.get_settings().await)
}

#[tauri::command]
async fn save_settings(
    state: State<'_, Arc<AppState>>,
    settings: AppSettings,
) -> AppResult<AppSettings> {
    state.update_settings(settings).await
}

#[tauri::command]
fn get_app_diagnostics() -> serde_json::Value {
    serde_json::json!({
        "appName": "SIDZBOARD",
        "version": env!("CARGO_PKG_VERSION"),
        "arch": std::env::consts::ARCH,
        "os": std::env::consts::OS,
        "pid": std::process::id(),
        "waylandDisplay": std::env::var("WAYLAND_DISPLAY").ok(),
        "x11Display": std::env::var("DISPLAY").ok(),
        "desktop": std::env::var("XDG_CURRENT_DESKTOP").ok(),
    })
}

fn validate_export_filename(filename: &str) -> AppResult<()> {
    if filename.is_empty() || filename.len() > 120 {
        return Err(error::AppError::Validation("Invalid export filename.".to_string()));
    }
    if !(filename.ends_with(".csv") || filename.ends_with(".pdf")) {
        return Err(error::AppError::Validation("Export file must end with .csv or .pdf.".to_string()));
    }
    let ok = filename
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'));
    if !ok || filename.contains("..") || filename.starts_with('.') {
        return Err(error::AppError::Validation("Export filename contains disallowed characters.".to_string()));
    }
    Ok(())
}

#[tauri::command]
fn save_export_file(filename: String, data: Vec<u8>) -> AppResult<String> {
    use std::io::Write;
    use std::os::unix::fs::OpenOptionsExt;

    validate_export_filename(&filename)?;
    if data.len() > 25 * 1024 * 1024 {
        return Err(error::AppError::Validation("Export file exceeds 25 MiB limit.".to_string()));
    }
    let dir = dirs::download_dir()
        .or_else(dirs::home_dir)
        .ok_or_else(|| error::AppError::Command("User Downloads/Home directory unavailable.".to_string()))?;
    std::fs::create_dir_all(&dir)?;
    let path = dir.join(&filename);
    if let Ok(meta) = std::fs::symlink_metadata(&path) {
        if meta.file_type().is_symlink() {
            return Err(error::AppError::Permission(
                "Refusing to overwrite symbolic link target.".to_string(),
            ));
        }
    }
    let mut file = std::fs::OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .mode(0o600)
        .open(&path)?;
    file.write_all(&data)?;
    Ok(path.display().to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let state = Arc::new(AppState::new());
    let bg_state = Arc::clone(&state);

    tauri::Builder::default()
        .manage(state)
        .setup(move |app| {
            spawn_telemetry_loop(app.handle().clone(), bg_state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_live_telemetry,
            get_processes,
            kill_process,
            get_hardware_inventory,
            get_services,
            perform_service_action,
            get_history,
            get_database_diagnostics,
            clear_history_database,
            get_settings,
            save_settings,
            get_app_diagnostics,
            save_export_file,
        ])
        .run(tauri::generate_context!())
        .expect("error while running SIDZBOARD");
}

#[cfg(test)]
mod tests {
    use super::validate_export_filename;

    #[test]
    fn test_export_filename_validation() {
        assert!(validate_export_filename("sidzboard-report-2026.pdf").is_ok());
        assert!(validate_export_filename("sidzboard-report-2026.csv").is_ok());
        assert!(validate_export_filename("../secret.pdf").is_err());
        assert!(validate_export_filename("report.sh").is_err());
    }
}

