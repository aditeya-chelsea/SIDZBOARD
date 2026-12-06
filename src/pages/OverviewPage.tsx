import React, { useMemo, useState } from "react";
import { AlertTriangle, Cpu, Laptop, RefreshCw, ShieldCheck } from "lucide-react";
import { TelemetryChart } from "../components/charts/TelemetryChart";
import { LiquidGauge } from "../components/gauges/LiquidGauge";
import { SpeedometerGauge } from "../components/gauges/SpeedometerGauge";
import {
  LaptopCutaway3D,
  type HardwareBayId,
} from "../components/three/LaptopCutaway3D";
import { StatusBadge, type StatusLevel } from "../components/ui/StatusBadge";
import {
  formatBytes,
  formatBytesPerSec,
  formatFreqMhz,
  formatShortTime,
  formatTemp,
  formatUptime,
} from "../lib/format";
import type {
  HistoricalPoint,
  LiveTelemetrySnapshot,
  NavSection,
} from "../types/telemetry";

interface OverviewPageProps {
  snapshot: LiveTelemetrySnapshot | null;
  liveBuffer: LiveTelemetrySnapshot[];
  historyPoints: HistoricalPoint[];
  historyRange: "live" | "15m" | "1h" | "6h" | "24h";
  onChangeHistoryRange: (range: "live" | "15m" | "1h" | "6h" | "24h") => void;
  onSelectSection: (section: NavSection) => void;
  onRefresh: () => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  snapshot,
  liveBuffer,
  historyPoints,
  historyRange,
  onChangeHistoryRange,
  onSelectSection,
  onRefresh,
}) => {
  const [selectedBay, setSelectedBay] = useState<HardwareBayId>("cpu");
  const [showAlertsBanner, setShowAlertsBanner] = useState(true);
  const [activeFilter, setActiveFilter] = useState<
    "all" | "compute" | "thermals" | "storage" | "network"
  >("all");

  const chartData = useMemo(() => {
    if (historyRange === "live") {
      return liveBuffer.map((pt) => ({
        timeLabel: formatShortTime(pt.timestampMs),
        cpu: Number(pt.cpu.usagePercent.toFixed(1)),
        memory: Number(pt.memory.usagePercent.toFixed(1)),
        gpu:
          pt.gpu.primaryUtilizationPercent !== null
            ? Number(pt.gpu.primaryUtilizationPercent.toFixed(1))
            : null,
      }));
    }
    return historyPoints.map((pt) => ({
      timeLabel: formatShortTime(pt.timestampMs),
      cpu: Number(pt.cpuPercent.toFixed(1)),
      memory: Number(pt.memoryPercent.toFixed(1)),
      gpu: pt.gpuPercent !== null ? Number(pt.gpuPercent.toFixed(1)) : null,
    }));
  }, [historyRange, liveBuffer, historyPoints]);

  if (!snapshot) {
    return (
      <div className="panel-frame p-10 text-center">
        <div className="tech-label">Initializing Telemetry</div>
        <p className="mt-2 text-xs text-ink-secondary">
          Reading initial Linux kernel counters from /proc and /sys…
        </p>
      </div>
    );
  }

  const { identity, cpu, memory, gpu, temperatures, storage, network } = snapshot;

  const cpuTemp = temperatures.cpuCelsius;
  const gpuTemp = gpu.primaryTemperatureCelsius;
  const maxTemp = Math.max(cpuTemp ?? -1, gpuTemp ?? -1);

  const cpuGaugeLevel: "ok" | "warn" | "crit" =
    cpu.usagePercent >= 85 ? "crit" : cpu.usagePercent >= 60 ? "warn" : "ok";
  const cpuGaugeLabel =
    cpuGaugeLevel === "crit" ? "High" : cpuGaugeLevel === "warn" ? "Active" : "Normal";

  const chassisStatusLevel: StatusLevel =
    maxTemp >= 88 || memory.usagePercent >= 90
      ? "crit"
      : maxTemp >= 75 || memory.usagePercent >= 78
      ? "warn"
      : "ok";
  const chassisStatusLabel =
    chassisStatusLevel === "crit"
      ? "Thermal / Load Alert"
      : chassisStatusLevel === "warn"
      ? "Elevated Load"
      : "Nominal";

  const rootMount =
    storage.mounts.find((m) => m.mountPoint === "/") ?? storage.mounts[0];

  const thermalBarPct = maxTemp > 0 ? Math.min(100, (maxTemp / 100) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Top Title & Filter Bar */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-ink-primary leading-tight">
            System Intelligence
          </h1>
          <p className="mt-0.5 text-xs text-ink-secondary">
            {identity.distro} · Kernel {identity.kernel} · Uptime{" "}
            {formatUptime(identity.uptimeSeconds)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-0.5 rounded-full bg-surface-primary border border-line">
            {(["all", "compute", "thermals", "storage", "network"] as const).map(
              (f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => {
                    setActiveFilter(f);
                    if (f === "compute") setSelectedBay("cpu");
                    else if (f === "thermals") setSelectedBay("thermals");
                    else if (f === "storage") setSelectedBay("storage");
                    else if (f === "network") setSelectedBay("power");
                  }}
                  className={`px-3 py-1 rounded-full text-[11px] font-medium capitalize transition-colors ${
                    activeFilter === f
                      ? "bg-ink-primary text-ink-inverse"
                      : "text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  {f}
                </button>
              )
            )}
          </div>

          <div className="inline-flex items-center p-0.5 rounded-full bg-surface-primary border border-line">
            {(["live", "15m", "1h", "6h", "24h"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onChangeHistoryRange(r)}
                className={`px-2.5 py-1 rounded-full font-mono text-[10.5px] uppercase transition-colors ${
                  historyRange === r
                    ? "bg-accent text-ink-inverse font-semibold"
                    : "text-ink-secondary hover:text-ink-primary"
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowAlertsBanner((v) => !v)}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface-primary border border-line text-[11px] text-ink-secondary"
          >
            <span>Notices</span>
            <span
              className={`w-7 h-4 rounded-full p-0.5 transition-colors flex items-center ${
                showAlertsBanner
                  ? "bg-status-ok justify-end"
                  : "bg-surface-elevated justify-start"
              }`}
            >
              <span className="w-3 h-3 rounded-full bg-white" />
            </span>
          </button>
        </div>
      </div>

      {/* Main 12-Column Asymmetric Cockpit */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* LEFT COLUMN (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <TelemetryChart
            title="Compute & Memory Performance"
            subtitle={historyRange === "live" ? "Real-time" : `SQLite ${historyRange}`}
            unit="%"
            currentReadout={`CPU ${cpu.usagePercent.toFixed(1)}%`}
            data={chartData}
            series={[
              { key: "cpu", label: "CPU %", color: "#766DF4", fillOpacity: 0.55 },
              { key: "memory", label: "RAM %", color: "#5CD483", fillOpacity: 0.16 },
            ]}
            yDomain={[0, 100]}
            valueFormatter={(v) => `${v.toFixed(1)}%`}
            height={165}
          />

          <div className="panel-frame p-4 flex-1 flex flex-col justify-between gap-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-surface-secondary border border-line flex items-center justify-center shrink-0">
                  <Laptop className="w-5 h-5 text-ink-primary" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-ink-primary truncate">
                      {identity.hostname}
                    </span>
                    <StatusBadge level="ok" label="Active" />
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-ink-muted truncate">
                    {identity.cpuModel}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectSection("hardware")}
                className="px-2.5 py-1 rounded-lg bg-surface-secondary hover:bg-surface-elevated border border-line font-mono text-[10.5px] text-ink-secondary hover:text-ink-primary transition-colors shrink-0"
              >
                Specs
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-ink-secondary">RAM Used → Available</span>
                <span className="font-mono font-medium text-ink-primary tabular-nums">
                  {formatBytes(memory.usedBytes)} / {formatBytes(memory.totalBytes)}{" "}
                  <span className="text-ink-muted">
                    ({memory.usagePercent.toFixed(0)}%)
                  </span>
                </span>
              </div>
              <div className="w-full h-2.5 rounded-md bg-surface-secondary overflow-hidden border border-line-subtle">
                <div
                  className="h-full bg-gradient-to-r from-[#E59A3C] to-[#D8F275] segmented-bar transition-[width] duration-300"
                  style={{ width: `${Math.min(100, memory.usagePercent)}%` }}
                />
              </div>
              <div className="flex items-center justify-between font-mono text-[10.5px] text-ink-muted tabular-nums">
                <span>
                  Load {cpu.loadAvg1m.toFixed(2)} · {cpu.loadAvg5m.toFixed(2)} ·{" "}
                  {cpu.loadAvg15m.toFixed(2)}
                </span>
                <span>{formatFreqMhz(cpu.averageFrequencyMhz)}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <SpeedometerGauge
                title="CPU Load"
                value={cpu.usagePercent}
                unit="%"
                statusLabel={cpuGaugeLabel}
                statusLevel={cpuGaugeLevel}
                subtitle={`${identity.cpuCoresLogical} threads`}
              />

              <LiquidGauge
                title="Memory Level"
                percent={memory.usagePercent}
                primaryText={formatBytes(memory.usedBytes, 1)}
                secondaryPill={
                  cpuTemp !== null ? `${cpuTemp.toFixed(0)}°C` : "No Temp"
                }
                badgeText={`${memory.usagePercent.toFixed(0)}%`}
                tone="amber"
              />
            </div>

            {showAlertsBanner && (
              <div
                className={`px-3 py-2 rounded-lg border flex items-center gap-2 text-xs ${
                  chassisStatusLevel === "crit"
                    ? "bg-status-crit-bg border-status-crit/25 text-status-crit"
                    : chassisStatusLevel === "warn"
                    ? "bg-status-warn-bg border-status-warn/25 text-status-warn"
                    : "bg-surface-secondary border-line text-ink-secondary"
                }`}
              >
                {chassisStatusLevel === "ok" ? (
                  <ShieldCheck className="w-4 h-4 text-status-ok shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                <span className="truncate">
                  {chassisStatusLevel === "ok"
                    ? `Nominal envelope · Peak temp ${maxTemp > 0 ? formatTemp(maxTemp) : "N/A"} · Swap ${formatBytes(memory.swapUsedBytes)}`
                    : `Attention: Peak temperature ${formatTemp(maxTemp)} · Memory ${memory.usagePercent.toFixed(1)}%`}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN (7 cols) */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          <div className="panel-frame p-4 flex flex-col gap-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Cpu className="w-4 h-4 text-ink-secondary" />
                <span className="text-sm font-semibold text-ink-primary">
                  Laptop Hardware Layout
                </span>
                <StatusBadge
                  level={chassisStatusLevel}
                  label={chassisStatusLabel}
                />
              </div>

              <button
                type="button"
                onClick={onRefresh}
                title="Sample hardware sensors"
                className="w-7 h-7 rounded-full bg-surface-secondary border border-line hover:bg-surface-elevated flex items-center justify-center text-ink-secondary hover:text-ink-primary transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <div>
                    <span className="font-mono font-semibold text-ink-primary tabular-nums">
                      {maxTemp > 0 ? `${maxTemp.toFixed(1)} °C` : "Unavailable"}
                    </span>
                    <span className="text-ink-muted ml-1.5">/ 100 °C max</span>
                  </div>
                  <span className="px-1.5 py-0.5 rounded bg-surface-secondary border border-line font-mono text-[10px] text-ink-secondary tabular-nums">
                    {thermalBarPct.toFixed(0)}%
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-surface-secondary overflow-hidden">
                  <div
                    className="h-full bg-[#E59A3C] segmented-bar transition-[width] duration-300"
                    style={{ width: `${thermalBarPct}%` }}
                  />
                </div>
                <div className="text-[11px] text-ink-muted">
                  Thermal envelope ({temperatures.sensors.length} hwmon sensors)
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <div>
                    <span className="font-mono font-semibold text-ink-primary tabular-nums">
                      {rootMount ? formatBytes(rootMount.usedBytes) : "0 B"}
                    </span>
                    <span className="text-ink-muted ml-1.5">
                      / {rootMount ? formatBytes(rootMount.totalBytes) : "0 B"}
                    </span>
                  </div>
                  <span className="px-1.5 py-0.5 rounded bg-surface-secondary border border-line font-mono text-[10px] text-ink-secondary tabular-nums">
                    {rootMount ? `${rootMount.usagePercent.toFixed(0)}%` : "0%"}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-surface-secondary overflow-hidden">
                  <div
                    className="h-full bg-[#E06358] segmented-bar transition-[width] duration-300"
                    style={{ width: `${rootMount ? rootMount.usagePercent : 0}%` }}
                  />
                </div>
                <div className="text-[11px] text-ink-muted">
                  Primary volume ({rootMount?.mountPoint ?? "/"})
                </div>
              </div>
            </div>

            <LaptopCutaway3D
              snapshot={snapshot}
              selectedBay={selectedBay}
              onSelectBay={setSelectedBay}
              onNavigateModule={onSelectSection}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 flex-1">
            <div className="md:col-span-7 panel-frame p-4 flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-ink-primary truncate">
                      {identity.gpuModel ?? "Integrated Graphics"}
                    </span>
                    <StatusBadge
                      level={gpu.available ? "ok" : "neutral"}
                      label={gpu.available ? gpu.source : "No GPU"}
                    />
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-ink-muted truncate">
                    {identity.cpuCoresPhysical} physical cores · {identity.cpuCoresLogical}{" "}
                    threads · Swap {formatBytes(identity.totalSwapBytes)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-2 border-t border-line-subtle">
                <div>
                  <div className="font-mono text-sm font-semibold text-ink-primary tabular-nums">
                    {formatUptime(identity.uptimeSeconds)}
                  </div>
                  <div className="text-[11px] text-ink-muted">System Uptime</div>
                </div>
                <div>
                  <div className="font-mono text-sm font-semibold text-ink-primary tabular-nums">
                    {temperatures.sensors.length} active
                  </div>
                  <div className="text-[11px] text-ink-muted">Thermal Sensors</div>
                </div>
                <div>
                  <div className="font-mono text-sm font-semibold text-ink-primary tabular-nums">
                    {
                      network.interfaces.filter(
                        (i) => !i.isLoopback && i.status === "up"
                      ).length
                    }{" "}
                    up
                  </div>
                  <div className="text-[11px] text-ink-muted">Network Links</div>
                </div>
              </div>
            </div>

            <div className="md:col-span-5 flex flex-col gap-3">
              <div className="panel-frame p-3.5 flex-1 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink-secondary">GPU Load & VRAM</span>
                  <span className="font-mono font-semibold text-ink-primary tabular-nums">
                    {gpu.primaryUtilizationPercent !== null
                      ? `${gpu.primaryUtilizationPercent.toFixed(0)}%`
                      : "Unavailable"}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-ink-muted tabular-nums">
                  <span>
                    {gpu.primaryMemoryUsedMib !== null &&
                    gpu.primaryMemoryTotalMib !== null
                      ? `${gpu.primaryMemoryUsedMib} / ${gpu.primaryMemoryTotalMib} MiB`
                      : "VRAM N/A"}
                  </span>
                  <span>{formatTemp(gpu.primaryTemperatureCelsius)}</span>
                </div>
                <div className="mt-2 w-full h-1.5 rounded-full bg-surface-secondary overflow-hidden">
                  <div
                    className="h-full bg-accent transition-[width] duration-300"
                    style={{
                      width: `${gpu.primaryUtilizationPercent ?? 0}%`,
                    }}
                  />
                </div>
              </div>

              <div className="panel-frame p-3.5 flex-1 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink-secondary">Network Throughput</span>
                  <span className="font-mono text-[11px] font-semibold text-ink-primary tabular-nums">
                    ↓ {formatBytesPerSec(network.totalRxBytesPerSec)} · ↑{" "}
                    {formatBytesPerSec(network.totalTxBytesPerSec)}
                  </span>
                </div>
                <div className="mt-2 w-full h-1.5 rounded-full bg-surface-secondary overflow-hidden">
                  <div
                    className="h-full bg-[#4EB8C4] transition-[width] duration-300"
                    style={{
                      width: `${Math.min(
                        100,
                        ((network.totalRxBytesPerSec + network.totalTxBytesPerSec) /
                          (1024 * 1024)) *
                          15
                      )}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
