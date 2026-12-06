use crate::error::{AppError, AppResult};
use rusqlite::{params, Connection};
use serde::Serialize;
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoricalPoint {
    pub timestamp_ms: i64,
    pub cpu_percent: f32,
    pub memory_percent: f32,
    pub swap_percent: f32,
    pub gpu_percent: Option<f32>,
    pub cpu_temp_c: Option<f32>,
    pub gpu_temp_c: Option<f32>,
    pub net_rx_bps: f64,
    pub net_tx_bps: f64,
    pub disk_read_bps: f64,
    pub disk_write_bps: f64,
    pub storage_used_percent: f32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DatabaseDiagnostics {
    pub healthy: bool,
    pub path: String,
    pub size_bytes: u64,
    pub row_count: i64,
    pub oldest_timestamp_ms: Option<i64>,
    pub newest_timestamp_ms: Option<i64>,
    pub last_error: Option<String>,
}

pub struct HistoryDatabase {
    conn: Mutex<Option<Connection>>,
    db_path: PathBuf,
    last_error: Mutex<Option<String>>,
}

impl HistoryDatabase {
    pub fn open_default() -> Self {
        use std::os::unix::fs::PermissionsExt;

        let Some(data_root) = dirs::data_local_dir() else {
            return Self {
                conn: Mutex::new(None),
                db_path: PathBuf::from("unavailable"),
                last_error: Mutex::new(Some("User data directory unavailable.".to_string())),
            };
        };
        let base_dir = data_root.join("sidzboard");
        let db_path = base_dir.join("sidzboard.db");

        if let Err(e) = fs::create_dir_all(&base_dir) {
            return Self {
                conn: Mutex::new(None),
                db_path,
                last_error: Mutex::new(Some(format!("Failed to create data directory: {}", e))),
            };
        }
        let _ = fs::set_permissions(&base_dir, fs::Permissions::from_mode(0o700));

        match Self::init_connection(&db_path) {
            Ok(conn) => Self {
                conn: Mutex::new(Some(conn)),
                db_path,
                last_error: Mutex::new(None),
            },
            Err(e) => Self {
                conn: Mutex::new(None),
                db_path,
                last_error: Mutex::new(Some(e.to_string())),
            },
        }
    }

    fn init_connection(path: &PathBuf) -> AppResult<Connection> {
        let conn = Connection::open(path)
            .map_err(|e| AppError::Database(format!("Failed to open sidzboard.db: {}", e)))?;

        conn.pragma_update(None, "journal_mode", "WAL")
            .map_err(|e| AppError::Database(e.to_string()))?;
        conn.pragma_update(None, "synchronous", "NORMAL")
            .map_err(|e| AppError::Database(e.to_string()))?;

        Self::run_migrations(&conn)?;
        Ok(conn)
    }

    fn run_migrations(conn: &Connection) -> AppResult<()> {
        conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS schema_migrations (
                version INTEGER PRIMARY KEY,
                applied_at_ms INTEGER NOT NULL
            );
            ",
        )
        .map_err(|e| AppError::Database(e.to_string()))?;

        let current_version: i64 = conn
            .query_row(
                "SELECT COALESCE(MAX(version), 0) FROM schema_migrations",
                [],
                |row| row.get(0),
            )
            .unwrap_or(0);

        if current_version < 1 {
            let now_ms = current_epoch_ms();
            conn.execute_batch(
                "
                CREATE TABLE IF NOT EXISTS telemetry_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    timestamp_ms INTEGER NOT NULL,
                    cpu_percent REAL NOT NULL,
                    memory_percent REAL NOT NULL,
                    swap_percent REAL NOT NULL,
                    gpu_percent REAL,
                    cpu_temp_c REAL,
                    gpu_temp_c REAL,
                    net_rx_bps REAL NOT NULL,
                    net_tx_bps REAL NOT NULL,
                    disk_read_bps REAL NOT NULL,
                    disk_write_bps REAL NOT NULL,
                    storage_used_percent REAL NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_telemetry_history_ts
                    ON telemetry_history(timestamp_ms);
                ",
            )
            .map_err(|e| AppError::Database(e.to_string()))?;

            conn.execute(
                "INSERT INTO schema_migrations (version, applied_at_ms) VALUES (?1, ?2)",
                params![1i64, now_ms],
            )
            .map_err(|e| AppError::Database(e.to_string()))?;
        }

        Ok(())
    }

    pub fn insert_sample(&self, point: &HistoricalPoint) {
        let Ok(guard) = self.conn.lock() else {
            return;
        };
        let Some(conn) = guard.as_ref() else {
            return;
        };

        let res = conn.execute(
            "INSERT INTO telemetry_history (
                timestamp_ms, cpu_percent, memory_percent, swap_percent,
                gpu_percent, cpu_temp_c, gpu_temp_c,
                net_rx_bps, net_tx_bps, disk_read_bps, disk_write_bps, storage_used_percent
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
            params![
                point.timestamp_ms,
                point.cpu_percent,
                point.memory_percent,
                point.swap_percent,
                point.gpu_percent,
                point.cpu_temp_c,
                point.gpu_temp_c,
                point.net_rx_bps,
                point.net_tx_bps,
                point.disk_read_bps,
                point.disk_write_bps,
                point.storage_used_percent,
            ],
        );

        if let Err(e) = res {
            if let Ok(mut err_guard) = self.last_error.lock() {
                *err_guard = Some(format!("Insert failed: {}", e));
            }
        }
    }

    pub fn prune_older_than_days(&self, retention_days: u32) {
        let cutoff_ms = current_epoch_ms() - (retention_days.max(1) as i64) * 86_400_000;
        let Ok(guard) = self.conn.lock() else {
            return;
        };
        let Some(conn) = guard.as_ref() else {
            return;
        };
        let _ = conn.execute(
            "DELETE FROM telemetry_history WHERE timestamp_ms < ?1",
            params![cutoff_ms],
        );
    }

    pub fn query_history(&self, since_ms: i64, max_points: usize) -> Vec<HistoricalPoint> {
        let Ok(guard) = self.conn.lock() else {
            return Vec::new();
        };
        let Some(conn) = guard.as_ref() else {
            return Vec::new();
        };

        let mut stmt = match conn.prepare(
            "SELECT timestamp_ms, cpu_percent, memory_percent, swap_percent,
                    gpu_percent, cpu_temp_c, gpu_temp_c,
                    net_rx_bps, net_tx_bps, disk_read_bps, disk_write_bps, storage_used_percent
             FROM telemetry_history
             WHERE timestamp_ms >= ?1
             ORDER BY timestamp_ms ASC",
        ) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };

        let rows: Vec<HistoricalPoint> = match stmt.query_map(params![since_ms], |row| {
            Ok(HistoricalPoint {
                timestamp_ms: row.get(0)?,
                cpu_percent: row.get(1)?,
                memory_percent: row.get(2)?,
                swap_percent: row.get(3)?,
                gpu_percent: row.get(4)?,
                cpu_temp_c: row.get(5)?,
                gpu_temp_c: row.get(6)?,
                net_rx_bps: row.get(7)?,
                net_tx_bps: row.get(8)?,
                disk_read_bps: row.get(9)?,
                disk_write_bps: row.get(10)?,
                storage_used_percent: row.get(11)?,
            })
        }) {
            Ok(iter) => iter.filter_map(Result::ok).collect(),
            Err(_) => return Vec::new(),
        };

        downsample(rows, max_points)
    }

    pub fn diagnostics(&self) -> DatabaseDiagnostics {
        let size_bytes = fs::metadata(&self.db_path).map(|m| m.len()).unwrap_or(0);
        let last_err = self.last_error.lock().ok().and_then(|g| g.clone());

        let Ok(guard) = self.conn.lock() else {
            return DatabaseDiagnostics {
                healthy: false,
                path: self.db_path.display().to_string(),
                size_bytes,
                row_count: 0,
                oldest_timestamp_ms: None,
                newest_timestamp_ms: None,
                last_error: last_err,
            };
        };

        let Some(conn) = guard.as_ref() else {
            return DatabaseDiagnostics {
                healthy: false,
                path: self.db_path.display().to_string(),
                size_bytes,
                row_count: 0,
                oldest_timestamp_ms: None,
                newest_timestamp_ms: None,
                last_error: last_err,
            };
        };

        let (row_count, oldest, newest): (i64, Option<i64>, Option<i64>) = conn
            .query_row(
                "SELECT COUNT(*), MIN(timestamp_ms), MAX(timestamp_ms) FROM telemetry_history",
                [],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            )
            .unwrap_or((0, None, None));

        DatabaseDiagnostics {
            healthy: last_err.is_none(),
            path: self.db_path.display().to_string(),
            size_bytes,
            row_count,
            oldest_timestamp_ms: oldest,
            newest_timestamp_ms: newest,
            last_error: last_err,
        }
    }

    pub fn clear_history(&self) -> AppResult<()> {
        let guard = self
            .conn
            .lock()
            .map_err(|_| AppError::Database("Database lock poisoned".to_string()))?;
        let conn = guard
            .as_ref()
            .ok_or_else(|| AppError::Database("Database is unavailable".to_string()))?;

        conn.execute("DELETE FROM telemetry_history", [])
            .map_err(|e| AppError::Database(e.to_string()))?;
        let _ = conn.execute("VACUUM", []);
        Ok(())
    }
}

fn downsample(points: Vec<HistoricalPoint>, max_points: usize) -> Vec<HistoricalPoint> {
    if max_points == 0 || points.len() <= max_points {
        return points;
    }
    let step = points.len() as f64 / max_points as f64;
    let mut out = Vec::with_capacity(max_points);
    for i in 0..max_points {
        let idx = ((i as f64) * step).floor() as usize;
        if let Some(pt) = points.get(idx) {
            out.push(pt.clone());
        }
    }
    out
}

pub fn current_epoch_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_database_migrations_insert_query_and_prune() {
        let tmp_dir = std::env::temp_dir().join(format!("sidzboard_test_{}", std::process::id()));
        let _ = fs::create_dir_all(&tmp_dir);
        let db_path = tmp_dir.join("sidzboard.db");
        let conn = HistoryDatabase::init_connection(&db_path).expect("init sqlite");
        let db = HistoryDatabase {
            conn: Mutex::new(Some(conn)),
            db_path: db_path.clone(),
            last_error: Mutex::new(None),
        };

        let now = current_epoch_ms();
        let old_ts = now - 10 * 86_400_000;
        db.insert_sample(&HistoricalPoint {
            timestamp_ms: old_ts,
            cpu_percent: 12.0,
            memory_percent: 40.0,
            swap_percent: 0.0,
            gpu_percent: Some(5.0),
            cpu_temp_c: Some(48.0),
            gpu_temp_c: Some(44.0),
            net_rx_bps: 1024.0,
            net_tx_bps: 512.0,
            disk_read_bps: 0.0,
            disk_write_bps: 4096.0,
            storage_used_percent: 32.5,
        });
        db.insert_sample(&HistoricalPoint {
            timestamp_ms: now,
            cpu_percent: 34.5,
            memory_percent: 55.2,
            swap_percent: 2.1,
            gpu_percent: None,
            cpu_temp_c: Some(57.0),
            gpu_temp_c: None,
            net_rx_bps: 2048.0,
            net_tx_bps: 1024.0,
            disk_read_bps: 8192.0,
            disk_write_bps: 1024.0,
            storage_used_percent: 32.6,
        });

        let all = db.query_history(0, 100);
        assert_eq!(all.len(), 2);

        db.prune_older_than_days(7);
        let after_prune = db.query_history(0, 100);
        assert_eq!(after_prune.len(), 1);
        assert!((after_prune[0].cpu_percent - 34.5).abs() < 0.01);

        let diag = db.diagnostics();
        assert!(diag.healthy);
        assert_eq!(diag.row_count, 1);

        let _ = fs::remove_dir_all(&tmp_dir);
    }
}

