import React, { useMemo } from "react";
import { TelemetryChart } from "../components/charts/TelemetryChart";
import { SectionHeader } from "../components/ui/SectionHeader";
import { StatusBadge } from "../components/ui/StatusBadge";
import { TelemetryMeter } from "../components/ui/TelemetryMeter";
import {
  formatBytes,
  formatBytesPerSec,
  formatShortTime,
} from "../lib/format";
import type {
  HistoricalPoint,
  LiveTelemetrySnapshot,
} from "../types/telemetry";

interface StoragePageProps {
  snapshot: LiveTelemetrySnapshot | null;
  liveBuffer: LiveTelemetrySnapshot[];
  historyPoints: HistoricalPoint[];
  historyRange: "live" | "15m" | "1h" | "6h" | "24h";
  onChangeHistoryRange: (range: "live" | "15m" | "1h" | "6h" | "24h") => void;
}

export const StoragePage: React.FC<StoragePageProps> = ({
  snapshot,
  liveBuffer,
  historyPoints,
  historyRange,
  onChangeHistoryRange,
}) => {
  const ioChartData = useMemo(() => {
    if (historyRange === "live") {
      return liveBuffer.map((pt) => ({
        timeLabel: formatShortTime(pt.timestampMs),
        readKib: Number((pt.storage.totalReadBytesPerSec / 1024).toFixed(1)),
        writeKib: Number((pt.storage.totalWriteBytesPerSec / 1024).toFixed(1)),
        usedPct:
          pt.storage.totalCapacityBytes > 0
            ? Number(
                (
                  (pt.storage.totalUsedBytes / pt.storage.totalCapacityBytes) *
                  100
                ).toFixed(2)
              )
            : 0,
      }));
    }
    return historyPoints.map((pt) => ({
      timeLabel: formatShortTime(pt.timestampMs),
      readKib: Number((pt.diskReadBps / 1024).toFixed(1)),
      writeKib: Number((pt.diskWriteBps / 1024).toFixed(1)),
      usedPct: Number(pt.storageUsedPercent.toFixed(2)),
    }));
  }, [historyRange, liveBuffer, historyPoints]);

  if (!snapshot) {
    return (
      <div className="panel-frame p-8 text-center text-xs font-mono text-ink-muted">
        Loading storage volumes…
      </div>
    );
  }

  const { storage } = snapshot;
  const aggUsedPct =
    storage.totalCapacityBytes > 0
      ? (storage.totalUsedBytes / storage.totalCapacityBytes) * 100
      : 0;

  return (
    <div className="space-y-6">
      {/* Aggregate Storage Summary */}
      <section className="panel-frame grid grid-cols-1 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-line">
        <div className="p-4">
          <div className="tech-label">Total Allocated Capacity</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums">
            {formatBytes(storage.totalCapacityBytes)}
          </div>
          <div className="mt-1 font-mono text-[11px] text-ink-muted">
            {storage.mounts.length} mounted filesystems
          </div>
        </div>
        <div className="p-4">
          <div className="tech-label">Used Space</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums">
            {formatBytes(storage.totalUsedBytes)}
          </div>
          <div className="mt-2">
            <TelemetryMeter value={aggUsedPct} />
          </div>
        </div>
        <div className="p-4">
          <div className="tech-label">Live Disk Read</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums">
            {formatBytesPerSec(storage.totalReadBytesPerSec)}
          </div>
          <div className="mt-1 font-mono text-[11px] text-ink-muted">
            Across {storage.blockDevices.length} block devices
          </div>
        </div>
        <div className="p-4">
          <div className="tech-label">Live Disk Write</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums">
            {formatBytesPerSec(storage.totalWriteBytesPerSec)}
          </div>
          <div className="mt-1 font-mono text-[11px] text-ink-muted">
            /proc/diskstats sector delta
          </div>
        </div>
      </section>

      {/* Mounted Filesystems */}
      <section className="space-y-3">
        <SectionHeader
          label="Mounted Filesystems"
          meta={`${storage.mounts.length} volumes`}
        />
        <div className="panel-frame overflow-hidden">
          {storage.mounts.length === 0 ? (
            <div className="p-6 text-center font-mono text-xs text-ink-muted">
              No persistent mounts detected.
            </div>
          ) : (
            <div className="divide-y divide-line">
              {storage.mounts.map((mount) => (
                <div key={mount.mountPoint} className="p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono text-sm font-semibold text-ink-primary">
                        {mount.mountPoint}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-surface-secondary border border-line font-mono text-[10.5px] text-ink-secondary">
                        {mount.fsType}
                      </span>
                      {mount.readOnly && (
                        <StatusBadge level="warn" label="RO" />
                      )}
                    </div>
                    <div className="font-mono text-xs text-ink-primary tabular-nums">
                      <strong>{formatBytes(mount.usedBytes)}</strong> used of{" "}
                      {formatBytes(mount.totalBytes)} ·{" "}
                      <span className="text-ink-secondary">
                        {formatBytes(mount.availableBytes)} free (
                        {mount.usagePercent.toFixed(1)}%)
                      </span>
                    </div>
                  </div>
                  <TelemetryMeter value={mount.usagePercent} heightClass="h-2" />
                  <div className="font-mono text-[11px] text-ink-muted truncate">
                    Device: {mount.device}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Physical Block Devices */}
      <section className="space-y-3">
        <SectionHeader
          label="Physical Block Devices"
          meta={`${storage.blockDevices.length} drives`}
        />
        <div className="panel-frame overflow-hidden">
          {storage.blockDevices.length === 0 ? (
            <div className="p-6 text-center font-mono text-xs text-ink-muted">
              No block devices reported under /sys/block.
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-secondary/55 border-b border-line">
                  <th className="px-4 py-2.5 tech-label">Device</th>
                  <th className="px-4 py-2.5 tech-label">Model</th>
                  <th className="px-4 py-2.5 tech-label">Bus / Media</th>
                  <th className="px-4 py-2.5 tech-label text-right">Capacity</th>
                  <th className="px-4 py-2.5 tech-label text-right">Read/s</th>
                  <th className="px-4 py-2.5 tech-label text-right">Write/s</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-subtle text-xs">
                {storage.blockDevices.map((dev) => (
                  <tr key={dev.name} className="hover:bg-surface-secondary/35">
                    <td className="px-4 py-2.5 font-mono font-medium text-ink-primary">
                      /dev/{dev.name}
                    </td>
                    <td className="px-4 py-2.5 text-ink-primary">
                      {dev.model ?? "Standard Block Device"}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-ink-secondary">
                      {dev.transport} · {dev.rotational ? "Rotational" : "Solid State"}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-right tabular-nums">
                      {formatBytes(dev.sizeBytes)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-right tabular-nums">
                      {formatBytesPerSec(dev.readBytesPerSec)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-right tabular-nums">
                      {formatBytesPerSec(dev.writeBytesPerSec)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Storage History Charts */}
      <section className="space-y-3">
        <SectionHeader
          label="Storage Activity & Utilization History"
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
            title="Disk I/O Throughput"
            unit="KiB/s"
            currentReadout={`R ${formatBytesPerSec(storage.totalReadBytesPerSec)} · W ${formatBytesPerSec(storage.totalWriteBytesPerSec)}`}
            data={ioChartData}
            series={[
              { key: "readKib", label: "Read", color: "#3D6B4C", fillOpacity: 0.1 },
              { key: "writeKib", label: "Write", color: "#C66B43", fillOpacity: 0.1 },
            ]}
            yDomain={[0, "auto"]}
            valueFormatter={(v) => formatBytesPerSec(v * 1024)}
          />

          <TelemetryChart
            title="Aggregate Volume Utilization"
            unit="%"
            currentReadout={`${aggUsedPct.toFixed(1)}%`}
            data={ioChartData}
            series={[
              { key: "usedPct", label: "Used %", color: "#A66F1D", fillOpacity: 0.1 },
            ]}
            yDomain={[0, 100]}
            valueFormatter={(v) => `${v.toFixed(1)}%`}
          />
        </div>
      </section>
    </div>
  );
};

