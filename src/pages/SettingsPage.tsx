import React, { useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { SectionHeader } from "../components/ui/SectionHeader";
import { StatusBadge } from "../components/ui/StatusBadge";
import { formatBytes, formatClockTime } from "../lib/format";
import {
  clearHistoryDatabase,
  fetchAppDiagnostics,
  fetchDatabaseDiagnostics,
  isTauriRuntime,
} from "../lib/tauri";
import type {
  AppDiagnostics,
  AppSettings,
  DatabaseDiagnostics,
} from "../types/telemetry";

interface SettingsPageProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => Promise<void>;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  onUpdateSettings,
}) => {
  const [dbDiag, setDbDiag] = useState<DatabaseDiagnostics | null>(null);
  const [appDiag, setAppDiag] = useState<AppDiagnostics | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearBusy, setClearBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadDiagnostics = useCallback(async () => {
    if (!isTauriRuntime()) return;
    try {
      const [db, app] = await Promise.all([
        fetchDatabaseDiagnostics(),
        fetchAppDiagnostics(),
      ]);
      setDbDiag(db);
      setAppDiag(app);
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    loadDiagnostics();
  }, [loadDiagnostics]);

  const applySetting = async (patch: Partial<AppSettings>) => {
    setSaving(true);
    setFeedback(null);
    try {
      await onUpdateSettings({ ...settings, ...patch });
      setFeedback("Configuration saved.");
    } catch (err) {
      setFeedback(`Error saving settings: ${String(err)}`);
    } finally {
      setSaving(false);
    }
  };

  const handleClearDb = async () => {
    setClearBusy(true);
    try {
      await clearHistoryDatabase();
      setConfirmClearOpen(false);
      setFeedback("Historical telemetry database cleared.");
      await loadDiagnostics();
    } catch (err) {
      setFeedback(`Failed to clear database: ${String(err)}`);
      setConfirmClearOpen(false);
    } finally {
      setClearBusy(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {feedback && (
        <div className="px-4 py-2.5 rounded-[4px] border border-line bg-surface-primary font-mono text-xs text-ink-primary">
          {feedback}
        </div>
      )}

      {/* Interface & Sampling */}
      <section className="space-y-3">
        <SectionHeader label="Interface & Sampling" />
        <div className="panel-frame divide-y divide-line">
          <div className="p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-ink-primary">
                Interface Theme
              </div>
              <div className="text-xs text-ink-secondary">
                Select between the dark matte-obsidian cockpit and the warm off-white light theme.
              </div>
            </div>
            <div className="inline-flex border border-line rounded-[4px] overflow-hidden">
              <button
                type="button"
                disabled={saving}
                onClick={() => applySetting({ theme: "obsidian" })}
                className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                  settings.theme === "obsidian"
                    ? "bg-ink-primary text-ink-inverse"
                    : "bg-surface-primary text-ink-secondary hover:bg-surface-secondary"
                }`}
              >
                Obsidian Dark
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => applySetting({ theme: "warm-light" })}
                className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                  settings.theme === "warm-light"
                    ? "bg-ink-primary text-ink-inverse"
                    : "bg-surface-primary text-ink-secondary hover:bg-surface-secondary"
                }`}
              >
                Warm Light
              </button>
            </div>
          </div>

          <div className="p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-ink-primary">
                Live Telemetry Refresh Interval
              </div>
              <div className="text-xs text-ink-secondary">
                Controls how often the Rust sampler reads /proc, /sys, and GPU counters.
              </div>
            </div>
            <select
              value={settings.refreshIntervalMs}
              disabled={saving}
              onChange={(e) =>
                applySetting({ refreshIntervalMs: Number(e.target.value) })
              }
              className="px-3 py-1.5 rounded-[4px] border border-line bg-surface-primary font-mono text-xs text-ink-primary"
            >
              <option value={500}>500 ms (High)</option>
              <option value={1000}>1000 ms (1.0s)</option>
              <option value={1500}>1500 ms (1.5s Default)</option>
              <option value={3000}>3000 ms (3.0s)</option>
              <option value={5000}>5000 ms (5.0s Low Overhead)</option>
            </select>
          </div>

          <div className="p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-ink-primary">
                Launch on Desktop Login
              </div>
              <div className="text-xs text-ink-secondary">
                Manages ~/.config/autostart/sidzboard.desktop for XDG desktop sessions.
              </div>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                applySetting({ launchOnStartup: !settings.launchOnStartup })
              }
              className={`px-3 py-1.5 rounded-[4px] border font-mono text-xs transition-colors ${
                settings.launchOnStartup
                  ? "bg-accent-soft border-accent/35 text-accent font-medium"
                  : "bg-surface-secondary border-line text-ink-secondary"
              }`}
            >
              {settings.launchOnStartup ? "ENABLED" : "DISABLED"}
            </button>
          </div>
        </div>
      </section>

      {/* Historical SQLite Retention */}
      <section className="space-y-3">
        <SectionHeader label="SQLite Historical Storage" />
        <div className="panel-frame divide-y divide-line">
          <div className="p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-ink-primary">
                Background History Recording
              </div>
              <div className="text-xs text-ink-secondary">
                Persists 5-second snapshots into local sidzboard.db for historical charts.
              </div>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                applySetting({
                  historyRecordingEnabled: !settings.historyRecordingEnabled,
                })
              }
              className={`px-3 py-1.5 rounded-[4px] border font-mono text-xs transition-colors ${
                settings.historyRecordingEnabled
                  ? "bg-status-ok-bg border-status-ok/30 text-status-ok font-medium"
                  : "bg-surface-secondary border-line text-ink-secondary"
              }`}
            >
              {settings.historyRecordingEnabled ? "RECORDING" : "PAUSED"}
            </button>
          </div>

          <div className="p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-ink-primary">
                Data Retention Window
              </div>
              <div className="text-xs text-ink-secondary">
                Telemetry samples older than this threshold are pruned automatically.
              </div>
            </div>
            <select
              value={settings.retentionDays}
              disabled={saving}
              onChange={(e) =>
                applySetting({ retentionDays: Number(e.target.value) })
              }
              className="px-3 py-1.5 rounded-[4px] border border-line bg-surface-primary font-mono text-xs text-ink-primary"
            >
              <option value={1}>1 day</option>
              <option value={7}>7 days (Default)</option>
              <option value={14}>14 days</option>
              <option value={30}>30 days</option>
            </select>
          </div>

          <div className="p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-ink-primary">
                Purge Stored Telemetry
              </div>
              <div className="text-xs text-ink-secondary">
                Deletes all historical samples from sidzboard.db and runs VACUUM.
              </div>
            </div>
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border border-status-crit/35 bg-status-crit-bg text-status-crit hover:opacity-90 text-xs font-medium"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Database
            </button>
          </div>
        </div>
      </section>

      {/* Diagnostics */}
      <section className="space-y-3">
        <SectionHeader label="Application & Database Diagnostics" />
        <div className="panel-frame p-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="space-y-2">
            <div className="tech-label">Application Runtime</div>
            <div className="flex justify-between py-1 border-b border-line-subtle">
              <span className="text-ink-secondary">Application</span>
              <span className="font-mono">
                {appDiag ? `${appDiag.appName} v${appDiag.version}` : "SIDZBOARD v1.0.0"}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-line-subtle">
              <span className="text-ink-secondary">Author / Watermark</span>
              <span className="font-semibold text-accent">aditeya-chelsea</span>
            </div>
            <div className="flex justify-between py-1 border-b border-line-subtle">
              <span className="text-ink-secondary">Architecture / OS</span>
              <span className="font-mono">
                {appDiag ? `${appDiag.os} / ${appDiag.arch}` : "linux / x86_64"}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-line-subtle">
              <span className="text-ink-secondary">Desktop Session</span>
              <span className="font-mono">
                {appDiag?.desktop ?? "Unknown"} (
                {appDiag?.waylandDisplay
                  ? "Wayland"
                  : appDiag?.x11Display
                  ? "X11"
                  : "Unknown"}
                )
              </span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-ink-secondary">Process PID</span>
              <span className="font-mono tabular-nums">{appDiag?.pid ?? "—"}</span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="tech-label">SQLite Store</span>
              {dbDiag && (
                <StatusBadge
                  level={dbDiag.healthy ? "ok" : "crit"}
                  label={dbDiag.healthy ? "Healthy" : "Error"}
                />
              )}
            </div>
            <div className="flex justify-between py-1 border-b border-line-subtle gap-3">
              <span className="text-ink-secondary shrink-0">Database File</span>
              <span className="font-mono truncate" title={dbDiag?.path}>
                {dbDiag?.path ?? "Unavailable"}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-line-subtle">
              <span className="text-ink-secondary">Stored Rows</span>
              <span className="font-mono tabular-nums">
                {dbDiag ? dbDiag.rowCount.toLocaleString() : "—"}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-line-subtle">
              <span className="text-ink-secondary">File Size</span>
              <span className="font-mono tabular-nums">
                {dbDiag ? formatBytes(dbDiag.sizeBytes) : "—"}
              </span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-ink-secondary">Latest Sample</span>
              <span className="font-mono tabular-nums">
                {dbDiag?.newestTimestampMs
                  ? formatClockTime(dbDiag.newestTimestampMs)
                  : "None"}
              </span>
            </div>
          </div>
        </div>
      </section>

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear Historical Telemetry Database"
        description="This permanently deletes all recorded CPU, memory, GPU, thermal, network, and disk history samples from sidzboard.db."
        detail={dbDiag?.path}
        confirmLabel="Clear History"
        destructive
        busy={clearBusy}
        onConfirm={handleClearDb}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
};

