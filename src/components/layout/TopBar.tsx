import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  Cpu,
  Download,
  FileSpreadsheet,
  FileText,
  HardDrive,
  Laptop,
  Network,
  RefreshCw,
  Search,
  Thermometer,
} from "lucide-react";
import { formatBytes, formatBytesPerSec, formatTemp } from "../../lib/format";
import type {
  AppNotification,
  LiveTelemetrySnapshot,
  NavSection,
} from "../../types/telemetry";
import { NotificationCenter } from "../ui/NotificationCenter";

interface TopBarProps {
  section: NavSection;
  onSelectSection: (s: NavSection) => void;
  snapshot: LiveTelemetrySnapshot | null;
  onRefresh: () => void;
  refreshing?: boolean;
  liveConnected: boolean;
  notifications: AppNotification[];
  toasts: AppNotification[];
  onDismissToast: (id: string) => void;
  onMarkAllRead: () => void;
  onClearNotifications: () => void;
  onExportPdf: () => void;
  onExportCsv: () => void;
  exporting: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  onSelectSection,
  snapshot,
  onRefresh,
  refreshing = false,
  liveConnected,
  notifications,
  toasts,
  onDismissToast,
  onMarkAllRead,
  onClearNotifications,
  onExportPdf,
  onExportCsv,
  exporting,
}) => {
  const searchRef = useRef<HTMLInputElement | null>(null);
  const exportRef = useRef<HTMLDivElement | null>(null);
  const [quickQuery, setQuickQuery] = useState("");
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    const onOutside = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onOutside);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onOutside);
    };
  }, []);

  const handleQuickJump = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim().toLowerCase();
    if (!q) return;
    if (q.includes("proc") || q.includes("pid")) onSelectSection("processes");
    else if (q.includes("perf") || q.includes("cpu") || q.includes("gpu"))
      onSelectSection("performance");
    else if (q.includes("stor") || q.includes("disk") || q.includes("nvme"))
      onSelectSection("storage");
    else if (q.includes("net") || q.includes("ip") || q.includes("wifi"))
      onSelectSection("network");
    else if (q.includes("hard") || q.includes("bat") || q.includes("bios"))
      onSelectSection("hardware");
    else if (q.includes("serv") || q.includes("systemd"))
      onSelectSection("services");
    else if (q.includes("game") || q.includes("arc") || q.includes("snake"))
      onSelectSection("games");
    else if (q.includes("set") || q.includes("db") || q.includes("theme"))
      onSelectSection("settings");
    else onSelectSection("processes");
    setQuickQuery("");
  };

  return (
    <header className="h-[58px] shrink-0 px-6 bg-canvas border-b border-line flex items-center justify-between gap-4">
      {/* Left Segmented Live Metric Pills */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-primary border border-line text-xs whitespace-nowrap">
          <Cpu className="w-3.5 h-3.5 text-ink-secondary" />
          <span className="text-ink-secondary">CPU:</span>
          <span className="font-semibold text-ink-primary tabular-nums">
            {snapshot ? `${snapshot.cpu.usagePercent.toFixed(1)}%` : "—"}
          </span>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-primary border border-line text-xs whitespace-nowrap">
          <Activity className="w-3.5 h-3.5 text-ink-secondary" />
          <span className="text-ink-secondary">RAM:</span>
          <span className="font-semibold text-ink-primary tabular-nums">
            {snapshot
              ? `${formatBytes(snapshot.memory.usedBytes, 1)} (${snapshot.memory.usagePercent.toFixed(0)}%)`
              : "—"}
          </span>
        </div>

        <div className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-primary border border-line text-xs whitespace-nowrap">
          <Thermometer className="w-3.5 h-3.5 text-ink-secondary" />
          <span className="text-ink-secondary">Temp:</span>
          <span className="font-semibold text-ink-primary tabular-nums">
            {snapshot ? formatTemp(snapshot.temperatures.cpuCelsius) : "—"}
          </span>
        </div>

        <div className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-primary border border-line text-xs whitespace-nowrap">
          <HardDrive className="w-3.5 h-3.5 text-ink-secondary" />
          <span className="text-ink-secondary">Disk I/O:</span>
          <span className="font-semibold text-ink-primary tabular-nums">
            {snapshot
              ? formatBytesPerSec(
                  snapshot.storage.totalReadBytesPerSec +
                    snapshot.storage.totalWriteBytesPerSec
                )
              : "—"}
          </span>
        </div>

        <div className="hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-primary border border-line text-xs whitespace-nowrap">
          <Network className="w-3.5 h-3.5 text-ink-secondary" />
          <span className="text-ink-secondary">Net:</span>
          <span className="font-semibold text-ink-primary tabular-nums">
            {snapshot
              ? `↓${formatBytesPerSec(snapshot.network.totalRxBytesPerSec)}`
              : "—"}
          </span>
        </div>
      </div>

      {/* Right Quick Jump, Export, Notifications, Refresh & Machine Pill */}
      <div className="flex items-center gap-2 shrink-0">
        <form onSubmit={handleQuickJump} className="relative hidden sm:block">
          <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            ref={searchRef}
            type="text"
            value={quickQuery}
            onChange={(e) => setQuickQuery(e.target.value)}
            placeholder="Jump to module or games…"
            className="w-[185px] lg:w-[220px] pl-8 pr-11 py-1.5 rounded-full bg-surface-primary border border-line text-xs text-ink-primary placeholder:text-ink-muted focus:border-line-strong"
          />
          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-surface-secondary border border-line text-[9.5px] text-ink-muted">
            ⌘K
          </span>
        </form>

        {/* Export Report Dropdown */}
        <div className="relative" ref={exportRef}>
          <button
            type="button"
            disabled={exporting}
            onClick={() => setExportMenuOpen((v) => !v)}
            title="Export complete system report to PDF or CSV"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-primary border border-line hover:border-accent/50 text-xs font-medium text-ink-primary transition-colors disabled:opacity-50"
          >
            <Download className={`w-3.5 h-3.5 text-accent ${exporting ? "animate-bounce" : ""}`} />
            <span className="hidden md:inline">
              {exporting ? "Exporting…" : "Export"}
            </span>
          </button>

          {exportMenuOpen && (
            <div className="animate-drawer-pop absolute right-0 mt-2 w-52 rounded-xl bg-surface-primary border border-line-strong shadow-2xl z-50 overflow-hidden p-1.5 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setExportMenuOpen(false);
                  onExportPdf();
                }}
                className="w-full px-3 py-2 rounded-lg hover:bg-surface-secondary flex items-center gap-2.5 text-left text-xs text-ink-primary transition-colors"
              >
                <FileText className="w-4 h-4 text-accent shrink-0" />
                <div>
                  <div className="font-semibold">Export PDF Report</div>
                  <div className="text-[10px] text-ink-muted">
                    System, battery, GPU, drives
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportMenuOpen(false);
                  onExportCsv();
                }}
                className="w-full px-3 py-2 rounded-lg hover:bg-surface-secondary flex items-center gap-2.5 text-left text-xs text-ink-primary transition-colors"
              >
                <FileSpreadsheet className="w-4 h-4 text-status-ok shrink-0" />
                <div>
                  <div className="font-semibold">Export CSV Dataset</div>
                  <div className="text-[10px] text-ink-muted">
                    All counters &amp; processes
                  </div>
                </div>
              </button>
            </div>
          )}
        </div>

        {/* Notifications */}
        <NotificationCenter
          notifications={notifications}
          toasts={toasts}
          onDismissToast={onDismissToast}
          onMarkAllRead={onMarkAllRead}
          onClearAll={onClearNotifications}
        />

        <button
          type="button"
          onClick={onRefresh}
          title="Refresh telemetry now"
          className="w-8 h-8 rounded-full bg-surface-primary border border-line hover:bg-surface-secondary flex items-center justify-center text-ink-secondary hover:text-ink-primary transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
        </button>

        <div className="flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-full bg-surface-primary border border-line">
          <div className="w-6 h-6 rounded-full bg-accent text-ink-inverse flex items-center justify-center">
            <Laptop className="w-3.5 h-3.5" />
          </div>
          <div className="leading-tight hidden md:block">
            <div className="text-[11px] font-semibold text-ink-primary">
              {snapshot?.identity.hostname ?? "linux-host"}
            </div>
            <div className="text-[9.5px] text-ink-secondary flex items-center gap-1">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  liveConnected ? "bg-status-ok" : "bg-status-warn"
                }`}
              />
              {snapshot?.identity.architecture ?? "x86_64"}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
