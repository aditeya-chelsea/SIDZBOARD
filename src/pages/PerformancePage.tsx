import React, { useMemo, useState } from "react";
import { TelemetryChart } from "../components/charts/TelemetryChart";
import { SectionHeader } from "../components/ui/SectionHeader";
import { StatusBadge } from "../components/ui/StatusBadge";
import { TelemetryMeter } from "../components/ui/TelemetryMeter";
import {
  formatBytes,
  formatFreqMhz,
  formatShortTime,
  formatTemp,
} from "../lib/format";
import type {
  HistoricalPoint,
  LiveTelemetrySnapshot,
} from "../types/telemetry";

interface PerformancePageProps {
  snapshot: LiveTelemetrySnapshot | null;
  liveBuffer: LiveTelemetrySnapshot[];
  historyPoints: HistoricalPoint[];
  historyRange: "live" | "15m" | "1h" | "6h" | "24h";
  onChangeHistoryRange: (range: "live" | "15m" | "1h" | "6h" | "24h") => void;
}

export const PerformancePage: React.FC<PerformancePageProps> = ({
  snapshot,
  liveBuffer,
  historyPoints,
  historyRange,
  onChangeHistoryRange,
}) => {
  const [sensorFilter, setSensorFilter] = useState<string>("ALL");

  const chartData = useMemo(() => {
    if (historyRange === "live") {
      return liveBuffer.map((pt) => ({
        timeLabel: formatShortTime(pt.timestampMs),
        cpu: Number(pt.cpu.usagePercent.toFixed(1)),
        memory: Number(pt.memory.usagePercent.toFixed(1)),
        cpuTemp:
          pt.temperatures.cpuCelsius !== null
            ? Number(pt.temperatures.cpuCelsius.toFixed(1))
            : null,
        gpuTemp:
          pt.gpu.primaryTemperatureCelsius !== null
            ? Number(pt.gpu.primaryTemperatureCelsius.toFixed(1))
            : null,
      }));
    }
    return historyPoints.map((pt) => ({
      timeLabel: formatShortTime(pt.timestampMs),
      cpu: Number(pt.cpuPercent.toFixed(1)),
      memory: Number(pt.memoryPercent.toFixed(1)),
      cpuTemp: pt.cpuTempC !== null ? Number(pt.cpuTempC.toFixed(1)) : null,
      gpuTemp: pt.gpuTempC !== null ? Number(pt.gpuTempC.toFixed(1)) : null,
    }));
  }, [historyRange, liveBuffer, historyPoints]);

  if (!snapshot) {
    return (
      <div className="panel-frame p-8 text-center text-sm text-ink-secondary">
        Loading performance telemetry…
      </div>
    );
  }

  const { cpu, memory, gpu, temperatures } = snapshot;
  const gpuDevice = gpu.gpus[0];
  const categories = [
    "ALL",
    ...Array.from(new Set(temperatures.sensors.map((s) => s.category))),
  ];
  const visibleSensors =
    sensorFilter === "ALL"
      ? temperatures.sensors
      : temperatures.sensors.filter((s) => s.category === sensorFilter);

  return (
    <div className="space-y-6">
      {/* Historical Trend Charts */}
      <section className="space-y-3">
        <SectionHeader
          label="Compute & Thermal History"
          meta={`${cpu.cores.length} logical cores · Load ${cpu.loadAvg1m.toFixed(2)} ${cpu.loadAvg5m.toFixed(2)} ${cpu.loadAvg15m.toFixed(2)}`}
          right={
            <div className="inline-flex items-center border border-line rounded-[4px] bg-surface-primary overflow-hidden">
              {(["live", "15m", "1h", "6h", "24h"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onChangeHistoryRange(r)}
                  className={`px-2.5 py-1 font-mono text-[11px] uppercase transition-colors ${
                    historyRange === r
                      ? "bg-ink-primary text-ink-inverse font-medium"
                      : "text-ink-secondary hover:bg-surface-secondary hover:text-ink-primary"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          }
        />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <TelemetryChart
            title="CPU & Memory Load"
            unit="%"
            currentReadout={`CPU ${cpu.usagePercent.toFixed(1)}% · RAM ${memory.usagePercent.toFixed(1)}%`}
            data={chartData}
            series={[
              { key: "cpu", label: "CPU %", color: "#C66B43", fillOpacity: 0.13 },
              { key: "memory", label: "RAM %", color: "#3D6B4C", fillOpacity: 0.08 },
            ]}
            yDomain={[0, 100]}
            valueFormatter={(v) => `${v.toFixed(1)}%`}
          />

          <TelemetryChart
            title="Thermal Envelope"
            unit="°C"
            currentReadout={`CPU ${formatTemp(temperatures.cpuCelsius)} · GPU ${formatTemp(gpu.primaryTemperatureCelsius)}`}
            data={chartData}
            series={[
              { key: "cpuTemp", label: "CPU °C", color: "#C66B43", fillOpacity: 0.1 },
              { key: "gpuTemp", label: "GPU °C", color: "#A66F1D", fillOpacity: 0.08 },
            ]}
            yDomain={[20, 105]}
            valueFormatter={(v) => `${v.toFixed(1)} °C`}
            unavailableMessage={
              temperatures.cpuCelsius === null &&
              gpu.primaryTemperatureCelsius === null
                ? "No thermal sensors reported by kernel"
                : undefined
            }
          />
        </div>
      </section>

      {/* Per-Core CPU Utilization Grid */}
      <section className="space-y-3">
        <SectionHeader
          label="Per-Core CPU Utilization"
          meta={`Average clock ${formatFreqMhz(cpu.averageFrequencyMhz)}`}
        />
        <div className="panel-frame p-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {cpu.cores.map((core) => (
              <div
                key={core.coreId}
                className="p-3 rounded-[4px] bg-surface-secondary/50 border border-line-subtle"
              >
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="text-ink-secondary">CPU{core.coreId}</span>
                  <span className="font-semibold text-ink-primary tabular-nums">
                    {core.usagePercent.toFixed(0)}%
                  </span>
                </div>
                <div className="mt-2">
                  <TelemetryMeter value={core.usagePercent} heightClass="h-1.5" />
                </div>
                <div className="mt-1.5 font-mono text-[10px] text-ink-muted tabular-nums">
                  {formatFreqMhz(core.frequencyMhz)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* GPU + Memory Breakdown */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Memory & Swap Breakdown */}
        <div className="panel-frame p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-line pb-2">
            <span className="tech-label">Memory & Swap Breakdown</span>
            <span className="font-mono text-xs text-ink-primary tabular-nums">
              {formatBytes(memory.totalBytes)}
            </span>
          </div>

          <div className="space-y-2.5">
            <div className="flex justify-between text-xs">
              <span className="text-ink-secondary">Active / Used RAM</span>
              <span className="font-mono tabular-nums text-ink-primary">
                {formatBytes(memory.usedBytes)} ({memory.usagePercent.toFixed(1)}%)
              </span>
            </div>
            <TelemetryMeter value={memory.usagePercent} />

            <div className="pt-2 grid grid-cols-2 gap-x-6 gap-y-2 text-xs border-t border-line-subtle">
              <div className="flex justify-between">
                <span className="text-ink-secondary">Available</span>
                <span className="font-mono tabular-nums">{formatBytes(memory.availableBytes)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-secondary">Free</span>
                <span className="font-mono tabular-nums">{formatBytes(memory.freeBytes)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-secondary">Buffers</span>
                <span className="font-mono tabular-nums">{formatBytes(memory.buffersBytes)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-secondary">Cached + SReclaim</span>
                <span className="font-mono tabular-nums">{formatBytes(memory.cachedBytes)}</span>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-line space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-ink-secondary">Swap Space</span>
              <span className="font-mono tabular-nums text-ink-primary">
                {formatBytes(memory.swapUsedBytes)} / {formatBytes(memory.swapTotalBytes)}
              </span>
            </div>
            <TelemetryMeter value={memory.swapUsagePercent} />
          </div>
        </div>

        {/* GPU Compute & VRAM */}
        <div className="panel-frame p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-line pb-2">
            <span className="tech-label">GPU Compute & Memory</span>
            <StatusBadge
              level={gpu.available ? "ok" : "neutral"}
              label={gpu.available ? gpu.source : "Unavailable"}
            />
          </div>

          {gpuDevice ? (
            <div className="space-y-3">
              <div>
                <div className="text-sm font-medium text-ink-primary">
                  {gpuDevice.name}
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-ink-muted">
                  Vendor: {gpuDevice.vendor} · Driver:{" "}
                  {gpuDevice.driverVersion ?? "Unavailable"}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-ink-secondary">Core Utilization</span>
                  <span className="font-mono tabular-nums">
                    {gpuDevice.utilizationPercent !== null
                      ? `${gpuDevice.utilizationPercent.toFixed(1)}%`
                      : "Unavailable"}
                  </span>
                </div>
                <TelemetryMeter
                  value={gpuDevice.utilizationPercent}
                  tone={gpuDevice.utilizationPercent === null ? "muted" : undefined}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-ink-secondary">Dedicated VRAM</span>
                  <span className="font-mono tabular-nums">
                    {gpuDevice.memoryUsedMib !== null &&
                    gpuDevice.memoryTotalMib !== null
                      ? `${gpuDevice.memoryUsedMib} / ${gpuDevice.memoryTotalMib} MiB`
                      : "Unavailable"}
                  </span>
                </div>
                <TelemetryMeter
                  value={
                    gpuDevice.memoryUsedMib !== null &&
                    gpuDevice.memoryTotalMib
                      ? (gpuDevice.memoryUsedMib / gpuDevice.memoryTotalMib) * 100
                      : null
                  }
                  tone={gpuDevice.memoryUsedMib === null ? "muted" : undefined}
                />
              </div>

              <div className="pt-2 grid grid-cols-3 gap-3 border-t border-line-subtle font-mono text-xs">
                <div>
                  <div className="tech-label">Temp</div>
                  <div className="mt-0.5 tabular-nums">
                    {formatTemp(gpuDevice.temperatureCelsius)}
                  </div>
                </div>
                <div>
                  <div className="tech-label">Power</div>
                  <div className="mt-0.5 tabular-nums">
                    {gpuDevice.powerDrawWatts !== null
                      ? `${gpuDevice.powerDrawWatts.toFixed(1)} W`
                      : "Unavailable"}
                  </div>
                </div>
                <div>
                  <div className="tech-label">Clock</div>
                  <div className="mt-0.5 tabular-nums">
                    {gpuDevice.clockGraphicsMhz !== null
                      ? `${gpuDevice.clockGraphicsMhz} MHz`
                      : "Unavailable"}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="py-10 text-center font-mono text-xs text-ink-muted">
              No supported GPU telemetry interface detected.
            </div>
          )}
        </div>
      </section>

      {/* Thermal Sensors Table */}
      <section className="space-y-3">
        <SectionHeader
          label="Thermal Sensor Array"
          meta={
            temperatures.available
              ? `${temperatures.sensors.length} active hwmon sensors`
              : "Unavailable"
          }
          right={
            <div className="flex items-center gap-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSensorFilter(cat)}
                  className={`px-2 py-0.5 rounded-[4px] font-mono text-[10.5px] uppercase transition-colors border ${
                    sensorFilter === cat
                      ? "bg-ink-primary text-ink-inverse border-ink-primary"
                      : "bg-surface-primary text-ink-secondary border-line hover:bg-surface-secondary"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          }
        />

        <div className="panel-frame overflow-hidden">
          {visibleSensors.length === 0 ? (
            <div className="p-6 text-center font-mono text-xs text-ink-muted">
              No thermal sensors available in this category.
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-secondary/55 border-b border-line">
                  <th className="px-4 py-2 tech-label">Sensor</th>
                  <th className="px-4 py-2 tech-label">Driver</th>
                  <th className="px-4 py-2 tech-label">Category</th>
                  <th className="px-4 py-2 tech-label text-right">Current</th>
                  <th className="px-4 py-2 tech-label text-right">Max</th>
                  <th className="px-4 py-2 tech-label text-right">Critical</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-subtle text-xs">
                {visibleSensors.map((s) => {
                  const isHot =
                    s.criticalCelsius !== null
                      ? s.temperatureCelsius >= s.criticalCelsius - 8
                      : s.temperatureCelsius >= 85;
                  const isWarm = s.temperatureCelsius >= 72;
                  return (
                    <tr key={s.id} className="hover:bg-surface-secondary/35">
                      <td className="px-4 py-2 font-medium text-ink-primary">
                        {s.label}
                      </td>
                      <td className="px-4 py-2 font-mono text-ink-secondary">
                        {s.source}
                      </td>
                      <td className="px-4 py-2 font-mono text-[11px] text-ink-muted">
                        {s.category}
                      </td>
                      <td
                        className={`px-4 py-2 font-mono font-semibold text-right tabular-nums ${
                          isHot
                            ? "text-status-crit"
                            : isWarm
                            ? "text-status-warn"
                            : "text-ink-primary"
                        }`}
                      >
                        {s.temperatureCelsius.toFixed(1)} °C
                      </td>
                      <td className="px-4 py-2 font-mono text-right text-ink-secondary tabular-nums">
                        {s.maxCelsius !== null ? `${s.maxCelsius.toFixed(1)} °C` : "—"}
                      </td>
                      <td className="px-4 py-2 font-mono text-right text-ink-secondary tabular-nums">
                        {s.criticalCelsius !== null
                          ? `${s.criticalCelsius.toFixed(1)} °C`
                          : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
};

