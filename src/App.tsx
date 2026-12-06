import { useCallback, useEffect, useRef, useState } from "react";
import { AppShell } from "./components/layout/AppShell";
import { NAV_ITEMS } from "./components/layout/Sidebar";
import {
  exportSystemReportCsv,
  exportSystemReportPdf,
} from "./lib/exportReport";
import {
  fetchHistory,
  fetchLiveTelemetry,
  fetchSettings,
  isTauriRuntime,
  saveSettings,
  subscribeTelemetryTicks,
} from "./lib/tauri";
import { GamesPage } from "./pages/GamesPage";
import { HardwarePage } from "./pages/HardwarePage";
import { NetworkPage } from "./pages/NetworkPage";
import { OverviewPage } from "./pages/OverviewPage";
import { PerformancePage } from "./pages/PerformancePage";
import { ProcessesPage } from "./pages/ProcessesPage";
import { ServicesPage } from "./pages/ServicesPage";
import { SettingsPage } from "./pages/SettingsPage";
import { StoragePage } from "./pages/StoragePage";
import type {
  AppNotification,
  AppSettings,
  HistoricalPoint,
  LiveTelemetrySnapshot,
  NavSection,
} from "./types/telemetry";

const MAX_LIVE_BUFFER = 90;

const RANGE_MINUTES: Record<"15m" | "1h" | "6h" | "24h", number> = {
  "15m": 15,
  "1h": 60,
  "6h": 360,
  "24h": 1440,
};

const DEFAULT_SETTINGS: AppSettings = {
  theme: "obsidian",
  refreshIntervalMs: 1500,
  retentionDays: 7,
  launchOnStartup: false,
  historyRecordingEnabled: true,
};

export function App() {
  const [section, setSection] = useState<NavSection>("overview");
  const [snapshot, setSnapshot] = useState<LiveTelemetrySnapshot | null>(null);
  const [liveBuffer, setLiveBuffer] = useState<LiveTelemetrySnapshot[]>([]);
  const [historyRange, setHistoryRange] = useState<
    "live" | "15m" | "1h" | "6h" | "24h"
  >("live");
  const [historyPoints, setHistoryPoints] = useState<HistoricalPoint[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [liveConnected, setLiveConnected] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [toasts, setToasts] = useState<AppNotification[]>([]);
  const alertCooldownRef = useRef<Record<string, number>>({});

  const pushNotification = useCallback(
    (
      title: string,
      message: string,
      level: AppNotification["level"],
      cooldownKey?: string
    ) => {
      const now = Date.now();
      if (cooldownKey) {
        const last = alertCooldownRef.current[cooldownKey] ?? 0;
        if (now - last < 60_000) return;
        alertCooldownRef.current[cooldownKey] = now;
      }
      const item: AppNotification = {
        id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
        title,
        message,
        level,
        timestampMs: now,
        read: false,
      };
      setNotifications((prev) => [item, ...prev].slice(0, 40));
      setToasts((prev) => [item, ...prev].slice(0, 3));
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== item.id));
      }, 5500);
    },
    []
  );

  // Sync theme attribute on root element
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", settings.theme);
  }, [settings.theme]);

  // Keyboard navigation 1-9 (when not typing in an input/select)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const idx = Number(e.key);
      if (idx >= 1 && idx <= NAV_ITEMS.length) {
        setSection(NAV_ITEMS[idx - 1].id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const pushSample = useCallback(
    (sample: LiveTelemetrySnapshot) => {
      setSnapshot(sample);
      setLiveConnected(true);
      setLiveBuffer((prev) => {
        const next = [...prev, sample];
        return next.length > MAX_LIVE_BUFFER
          ? next.slice(next.length - MAX_LIVE_BUFFER)
          : next;
      });

      // Evaluate real telemetry alert thresholds
      const cpuT = sample.temperatures.cpuCelsius ?? -1;
      const gpuT = sample.gpu.primaryTemperatureCelsius ?? -1;
      const peakT = Math.max(cpuT, gpuT);
      if (peakT >= 82) {
        pushNotification(
          "Elevated Thermal Envelope",
          `Package or GPU sensor reached ${peakT.toFixed(1)} °C.`,
          peakT >= 90 ? "crit" : "warn",
          "thermal"
        );
      }
      if (sample.cpu.usagePercent >= 88) {
        pushNotification(
          "High CPU Load",
          `Processor utilization sustained at ${sample.cpu.usagePercent.toFixed(1)}%.`,
          "warn",
          "cpu-load"
        );
      }
      if (sample.memory.usagePercent >= 88) {
        pushNotification(
          "Memory Pressure Notice",
          `Physical RAM allocation is at ${sample.memory.usagePercent.toFixed(1)}%.`,
          "warn",
          "mem-load"
        );
      }
    },
    [pushNotification]
  );

  const refreshNow = useCallback(async () => {
    if (!isTauriRuntime()) return;
    setRefreshing(true);
    try {
      const sample = await fetchLiveTelemetry();
      pushSample(sample);
    } finally {
      setRefreshing(false);
    }
  }, [pushSample]);

  const handleExportPdf = useCallback(async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const savedPath = await exportSystemReportPdf(snapshot);
      pushNotification(
        "PDF Report Exported",
        `Saved full hardware, battery & telemetry report to ${savedPath}`,
        "ok"
      );
    } catch (err) {
      pushNotification("PDF Export Failed", String(err), "crit");
    } finally {
      setExporting(false);
    }
  }, [exporting, snapshot, pushNotification]);

  const handleExportCsv = useCallback(async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const savedPath = await exportSystemReportCsv(snapshot);
      pushNotification(
        "CSV Dataset Exported",
        `Saved full telemetry & hardware CSV to ${savedPath}`,
        "ok"
      );
    } catch (err) {
      pushNotification("CSV Export Failed", String(err), "crit");
    } finally {
      setExporting(false);
    }
  }, [exporting, snapshot, pushNotification]);

  // Load settings & subscribe to live telemetry events
  useEffect(() => {
    if (!isTauriRuntime()) return;

    let unlisten: (() => void) | null = null;
    let mounted = true;

    (async () => {
      try {
        const loadedSettings = await fetchSettings();
        if (mounted) setSettings(loadedSettings);
      } catch {
        // Use defaults
      }

      try {
        const initial = await fetchLiveTelemetry();
        if (mounted) {
          pushSample(initial);
          pushNotification(
            "Telemetry Stream Online",
            `Connected to ${initial.identity.hostname} (${initial.temperatures.sensors.length} thermal channels active).`,
            "info",
            "startup"
          );
        }
      } catch {
        // Wait for tick
      }

      try {
        unlisten = await subscribeTelemetryTicks((tick) => {
          if (mounted) pushSample(tick);
        });
      } catch {
        if (mounted) setLiveConnected(false);
      }
    })();

    return () => {
      mounted = false;
      if (unlisten) unlisten();
    };
  }, [pushSample, pushNotification]);

  // Query SQLite history when non-live range selected
  useEffect(() => {
    if (historyRange === "live" || !isTauriRuntime()) {
      return;
    }
    let active = true;
    const loadHistory = async () => {
      try {
        const pts = await fetchHistory(RANGE_MINUTES[historyRange], 220);
        if (active) setHistoryPoints(pts);
      } catch {
        if (active) setHistoryPoints([]);
      }
    };
    loadHistory();
    const id = window.setInterval(loadHistory, 10000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [historyRange]);

  const handleUpdateSettings = async (next: AppSettings) => {
    if (!isTauriRuntime()) {
      setSettings(next);
      return;
    }
    const saved = await saveSettings(next);
    setSettings(saved);
    pushNotification(
      "Settings Saved",
      `Refresh cadence ${saved.refreshIntervalMs}ms · Theme ${saved.theme}`,
      "ok"
    );
  };

  return (
    <AppShell
      section={section}
      onSelectSection={setSection}
      snapshot={snapshot}
      refreshMs={settings.refreshIntervalMs}
      liveConnected={liveConnected}
      onRefresh={refreshNow}
      refreshing={refreshing}
      notifications={notifications}
      toasts={toasts}
      onDismissToast={(id) =>
        setToasts((prev) => prev.filter((t) => t.id !== id))
      }
      onMarkAllRead={() =>
        setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
      }
      onClearNotifications={() => setNotifications([])}
      onExportPdf={handleExportPdf}
      onExportCsv={handleExportCsv}
      exporting={exporting}
    >
      {section === "overview" && (
        <OverviewPage
          snapshot={snapshot}
          liveBuffer={liveBuffer}
          historyPoints={historyPoints}
          historyRange={historyRange}
          onChangeHistoryRange={setHistoryRange}
          onSelectSection={setSection}
          onRefresh={refreshNow}
        />
      )}
      {section === "performance" && (
        <PerformancePage
          snapshot={snapshot}
          liveBuffer={liveBuffer}
          historyPoints={historyPoints}
          historyRange={historyRange}
          onChangeHistoryRange={setHistoryRange}
        />
      )}
      {section === "processes" && <ProcessesPage />}
      {section === "storage" && (
        <StoragePage
          snapshot={snapshot}
          liveBuffer={liveBuffer}
          historyPoints={historyPoints}
          historyRange={historyRange}
          onChangeHistoryRange={setHistoryRange}
        />
      )}
      {section === "network" && (
        <NetworkPage
          snapshot={snapshot}
          liveBuffer={liveBuffer}
          historyPoints={historyPoints}
          historyRange={historyRange}
          onChangeHistoryRange={setHistoryRange}
        />
      )}
      {section === "hardware" && (
        <HardwarePage
          onExportPdf={handleExportPdf}
          onExportCsv={handleExportCsv}
        />
      )}
      {section === "services" && <ServicesPage />}
      {section === "games" && <GamesPage />}
      {section === "settings" && (
        <SettingsPage
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
        />
      )}
    </AppShell>
  );
}

export default App;
