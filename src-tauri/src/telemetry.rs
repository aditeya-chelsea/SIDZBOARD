use crate::cpu::{collect_cpu_metrics, CpuMetrics, CpuRawTimes};
use crate::database::{current_epoch_ms, HistoricalPoint, HistoryDatabase};
use crate::error::AppResult;
use crate::gpu::{collect_gpu_metrics, GpuMetrics};
use crate::memory::{collect_memory_metrics, MemoryMetrics};
use crate::network::{collect_network_metrics, NetDevSample, NetworkMetrics};
use crate::processes::{collect_processes, ProcessSnapshot};
use crate::storage::{collect_storage_metrics, DiskIoSample, StorageMetrics};
use crate::system_info::{collect_system_identity, SystemIdentity};
use crate::temperatures::{collect_temperature_metrics, TemperatureMetrics};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};
use tokio::sync::Mutex;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub theme: String,
    pub refresh_interval_ms: u64,
    pub retention_days: u32,
    pub launch_on_startup: bool,
    pub history_recording_enabled: bool,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme: "obsidian".to_string(),
            refresh_interval_ms: 1500,
            retention_days: 7,
            launch_on_startup: false,
            history_recording_enabled: true,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveTelemetrySnapshot {
    pub timestamp_ms: i64,
    pub identity: SystemIdentity,
    pub cpu: CpuMetrics,
    pub memory: MemoryMetrics,
    pub gpu: GpuMetrics,
    pub temperatures: TemperatureMetrics,
    pub storage: StorageMetrics,
    pub network: NetworkMetrics,
}

#[derive(Default)]
struct SamplerState {
    prev_cpu_agg: Option<CpuRawTimes>,
    prev_cpu_cores: Option<Vec<CpuRawTimes>>,
    prev_disk_io: Option<HashMap<String, DiskIoSample>>,
    prev_net_dev: Option<HashMap<String, NetDevSample>>,
    prev_proc_ticks: HashMap<u32, u64>,
    prev_proc_total_jiffies: u64,
    last_sample_at: Option<Instant>,
    last_db_persist_at: Option<Instant>,
    last_prune_at: Option<Instant>,
    cached_gpu_model: Option<String>,
}

pub struct AppState {
    sampler: Mutex<SamplerState>,
    pub db: Arc<HistoryDatabase>,
    pub settings: Mutex<AppSettings>,
    settings_path: PathBuf,
}

impl AppState {
    pub fn new() -> Self {
        let config_dir = dirs::config_dir()
            .unwrap_or_else(|| PathBuf::from(".config"))
            .join("sidzboard");
        let settings_path = config_dir.join("settings.json");

        let settings = load_settings_from_disk(&settings_path);
        let db = Arc::new(HistoryDatabase::open_default());

        Self {
            sampler: Mutex::new(SamplerState::default()),
            db,
            settings: Mutex::new(settings),
            settings_path,
        }
    }

    pub async fn get_settings(&self) -> AppSettings {
        self.settings.lock().await.clone()
    }

    pub async fn update_settings(&self, mut next: AppSettings) -> AppResult<AppSettings> {
        next.refresh_interval_ms = next.refresh_interval_ms.clamp(500, 10000);
        next.retention_days = next.retention_days.clamp(1, 90);
        if next.theme != "obsidian" && next.theme != "warm-light" {
            next.theme = "obsidian".to_string();
        }

        if let Some(parent) = self.settings_path.parent() {
            fs::create_dir_all(parent)?;
        }
        if let Ok(meta) = fs::symlink_metadata(&self.settings_path) {
            if meta.file_type().is_symlink() {
                return Err(crate::error::AppError::Permission(
                    "Refusing to write settings over symlink.".to_string(),
                ));
            }
        }
        let json = serde_json::to_string_pretty(&next)
            .map_err(|e| crate::error::AppError::Command(e.to_string()))?;
        fs::write(&self.settings_path, json)?;

        sync_autostart_desktop_file(next.launch_on_startup)?;

        *self.settings.lock().await = next.clone();
        Ok(next)
    }

    pub async fn sample_live(&self, persist_if_due: bool) -> LiveTelemetrySnapshot {
        let gpu = collect_gpu_metrics().await;

        let mut state = self.sampler.lock().await;
        let now = Instant::now();
        let elapsed_secs = state
            .last_sample_at
            .map(|t| now.duration_since(t).as_secs_f64())
            .unwrap_or(0.0);

        if state.cached_gpu_model.is_none() {
            state.cached_gpu_model = gpu.gpus.first().map(|g| g.name.clone());
        }

        let (cpu, curr_agg, curr_cores) = collect_cpu_metrics(
            state.prev_cpu_agg.as_ref(),
            state.prev_cpu_cores.as_deref(),
        );
        let memory = collect_memory_metrics();
        let temperatures = collect_temperature_metrics();
        let (storage, curr_disk) =
            collect_storage_metrics(state.prev_disk_io.as_ref(), elapsed_secs);
        let (network, curr_net) =
            collect_network_metrics(state.prev_net_dev.as_ref(), elapsed_secs);

        state.prev_cpu_agg = Some(curr_agg);
        state.prev_cpu_cores = Some(curr_cores);
        state.prev_disk_io = Some(curr_disk);
        state.prev_net_dev = Some(curr_net);
        state.last_sample_at = Some(now);

        let identity = collect_system_identity(
            state.cached_gpu_model.clone(),
            memory.total_bytes,
            memory.swap_total_bytes,
        );

        let timestamp_ms = current_epoch_ms();
        let snapshot = LiveTelemetrySnapshot {
            timestamp_ms,
            identity,
            cpu,
            memory,
            gpu,
            temperatures,
            storage,
            network,
        };

        if persist_if_due {
            let settings = self.settings.lock().await.clone();
            if settings.history_recording_enabled {
                let should_persist = state
                    .last_db_persist_at
                    .map(|t| now.duration_since(t) >= Duration::from_secs(5))
                    .unwrap_or(true);

                if should_persist {
                    let storage_used_pct = if snapshot.storage.total_capacity_bytes > 0 {
                        ((snapshot.storage.total_used_bytes as f64
                            / snapshot.storage.total_capacity_bytes as f64)
                            * 100.0) as f32
                    } else {
                        0.0
                    };

                    let pt = HistoricalPoint {
                        timestamp_ms,
                        cpu_percent: snapshot.cpu.usage_percent,
                        memory_percent: snapshot.memory.usage_percent,
                        swap_percent: snapshot.memory.swap_usage_percent,
                        gpu_percent: snapshot.gpu.primary_utilization_percent,
                        cpu_temp_c: snapshot.temperatures.cpu_celsius,
                        gpu_temp_c: snapshot.gpu.primary_temperature_celsius,
                        net_rx_bps: snapshot.network.total_rx_bytes_per_sec,
                        net_tx_bps: snapshot.network.total_tx_bytes_per_sec,
                        disk_read_bps: snapshot.storage.total_read_bytes_per_sec,
                        disk_write_bps: snapshot.storage.total_write_bytes_per_sec,
                        storage_used_percent: storage_used_pct,
                    };
                    self.db.insert_sample(&pt);
                    state.last_db_persist_at = Some(now);

                    let should_prune = state
                        .last_prune_at
                        .map(|t| now.duration_since(t) >= Duration::from_secs(3600))
                        .unwrap_or(true);
                    if should_prune {
                        self.db.prune_older_than_days(settings.retention_days);
                        state.last_prune_at = Some(now);
                    }
                }
            }
        }

        snapshot
    }

    pub async fn sample_processes(&self) -> ProcessSnapshot {
        let mut state = self.sampler.lock().await;
        let (cpu_agg, _) = crate::cpu::read_raw_cpu_times();
        let mem = collect_memory_metrics();
        let (_, logical, _) = crate::system_info::read_cpu_identity();

        let (snapshot, new_ticks) = collect_processes(
            &state.prev_proc_ticks,
            state.prev_proc_total_jiffies,
            cpu_agg.total,
            mem.total_bytes,
            logical,
        );
        state.prev_proc_ticks = new_ticks;
        state.prev_proc_total_jiffies = cpu_agg.total;
        snapshot
    }
}

fn load_settings_from_disk(path: &PathBuf) -> AppSettings {
    if let Ok(raw) = fs::read_to_string(path) {
        if let Ok(parsed) = serde_json::from_str::<AppSettings>(&raw) {
            return parsed;
        }
    }
    AppSettings::default()
}

fn sync_autostart_desktop_file(enabled: bool) -> AppResult<()> {
    let Some(cfg_dir) = dirs::config_dir() else {
        return Err(crate::error::AppError::Command(
            "User config directory unavailable.".to_string(),
        ));
    };
    let autostart_dir = cfg_dir.join("autostart");
    let desktop_path = autostart_dir.join("sidzboard.desktop");

    if let Ok(meta) = fs::symlink_metadata(&desktop_path) {
        if meta.file_type().is_symlink() {
            return Err(crate::error::AppError::Permission(
                "Refusing to modify autostart symlink.".to_string(),
            ));
        }
    }

    if enabled {
        fs::create_dir_all(&autostart_dir)?;
        let content = "[Desktop Entry]\nType=Application\nName=SIDZBOARD\nComment=Native Linux system intelligence centre\nExec=sidzboard\nIcon=sidzboard\nTerminal=false\nCategories=System;Monitor;\nX-GNOME-Autostart-enabled=true\n";
        fs::write(desktop_path, content)?;
    } else if desktop_path.exists() {
        let _ = fs::remove_file(desktop_path);
    }
    Ok(())
}

pub fn spawn_telemetry_loop(app: AppHandle, state: Arc<AppState>) {
    tauri::async_runtime::spawn(async move {
        // Prime initial baseline sample quickly so first live delta is ready
        let _ = state.sample_live(false).await;
        tokio::time::sleep(Duration::from_millis(350)).await;

        loop {
            let snapshot = state.sample_live(true).await;
            let _ = app.emit("telemetry://tick", &snapshot);

            let interval = state.get_settings().await.refresh_interval_ms;
            tokio::time::sleep(Duration::from_millis(interval)).await;
        }
    });
}

