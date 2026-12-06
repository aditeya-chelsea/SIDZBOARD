import React, { useMemo } from "react";
import { TelemetryChart } from "../components/charts/TelemetryChart";
import { SectionHeader } from "../components/ui/SectionHeader";
import { StatusBadge } from "../components/ui/StatusBadge";
import {
  formatBytes,
  formatBytesPerSec,
  formatShortTime,
} from "../lib/format";
import type {
  HistoricalPoint,
  LiveTelemetrySnapshot,
} from "../types/telemetry";

interface NetworkPageProps {
  snapshot: LiveTelemetrySnapshot | null;
  liveBuffer: LiveTelemetrySnapshot[];
  historyPoints: HistoricalPoint[];
  historyRange: "live" | "15m" | "1h" | "6h" | "24h";
  onChangeHistoryRange: (range: "live" | "15m" | "1h" | "6h" | "24h") => void;
}

export const NetworkPage: React.FC<NetworkPageProps> = ({
  snapshot,
  liveBuffer,
  historyPoints,
  historyRange,
  onChangeHistoryRange,
}) => {
  const chartData = useMemo(() => {
    if (historyRange === "live") {
      return liveBuffer.map((pt) => ({
        timeLabel: formatShortTime(pt.timestampMs),
        rxKib: Number((pt.network.totalRxBytesPerSec / 1024).toFixed(1)),
        txKib: Number((pt.network.totalTxBytesPerSec / 1024).toFixed(1)),
      }));
    }
    return historyPoints.map((pt) => ({
      timeLabel: formatShortTime(pt.timestampMs),
      rxKib: Number((pt.netRxBps / 1024).toFixed(1)),
      txKib: Number((pt.netTxBps / 1024).toFixed(1)),
    }));
  }, [historyRange, liveBuffer, historyPoints]);

  if (!snapshot) {
    return (
      <div className="panel-frame p-8 text-center text-xs font-mono text-ink-muted">
        Loading network interface telemetry…
      </div>
    );
  }

  const { network } = snapshot;

  return (
    <div className="space-y-6">
      {/* Aggregate Throughput Strip */}
      <section className="panel-frame grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 sm:divide-x divide-line">
        <div className="p-4">
          <div className="tech-label">Download Speed</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-ink-primary">
            {formatBytesPerSec(network.totalRxBytesPerSec)}
          </div>
          <div className="mt-1 font-mono text-[11px] text-ink-muted">
            Non-loopback aggregate
          </div>
        </div>
        <div className="p-4">
          <div className="tech-label">Upload Speed</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-ink-primary">
            {formatBytesPerSec(network.totalTxBytesPerSec)}
          </div>
          <div className="mt-1 font-mono text-[11px] text-ink-muted">
            Non-loopback aggregate
          </div>
        </div>
        <div className="p-4">
          <div className="tech-label">Total Received</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-ink-primary">
            {formatBytes(network.totalRxBytes)}
          </div>
          <div className="mt-1 font-mono text-[11px] text-ink-muted">
            Since boot
          </div>
        </div>
        <div className="p-4">
          <div className="tech-label">Total Transmitted</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-ink-primary">
            {formatBytes(network.totalTxBytes)}
          </div>
          <div className="mt-1 font-mono text-[11px] text-ink-muted">
            Since boot
          </div>
        </div>
      </section>

      {/* Network Throughput Chart */}
      <section className="space-y-3">
        <SectionHeader
          label="Network Throughput History"
          meta="Aggregate interface counter rates (no packet inspection)"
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

        <TelemetryChart
          title="Aggregate Rx / Tx Rate"
          unit="KiB/s"
          currentReadout={`↓ ${formatBytesPerSec(network.totalRxBytesPerSec)} · ↑ ${formatBytesPerSec(network.totalTxBytesPerSec)}`}
          data={chartData}
          series={[
            { key: "rxKib", label: "Download", color: "#2D6A7A", fillOpacity: 0.12 },
            { key: "txKib", label: "Upload", color: "#C66B43", fillOpacity: 0.1 },
          ]}
          yDomain={[0, "auto"]}
          valueFormatter={(v) => formatBytesPerSec(v * 1024)}
          height={210}
        />
      </section>

      {/* Interface Ledger */}
      <section className="space-y-3">
        <SectionHeader
          label="Network Interfaces"
          meta={`${network.interfaces.length} interfaces detected`}
        />
        <div className="space-y-3">
          {network.interfaces.map((iface) => {
            const level =
              iface.status === "up"
                ? "ok"
                : iface.isLoopback
                ? "neutral"
                : "warn";
            return (
              <div key={iface.name} className="panel-frame p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-subtle pb-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-sm font-semibold text-ink-primary">
                      {iface.name}
                    </span>
                    <StatusBadge
                      level={level}
                      label={iface.isLoopback ? "loopback" : iface.status}
                    />
                    {iface.linkSpeedMbps && (
                      <span className="font-mono text-[11px] text-ink-secondary">
                        {iface.linkSpeedMbps} Mbps
                      </span>
                    )}
                    {iface.mtu && (
                      <span className="font-mono text-[11px] text-ink-muted">
                        MTU {iface.mtu}
                      </span>
                    )}
                  </div>

                  <div className="font-mono text-xs tabular-nums text-ink-primary">
                    ↓ {formatBytesPerSec(iface.rxBytesPerSec)}{" "}
                    <span className="text-ink-muted mx-1.5">|</span> ↑{" "}
                    {formatBytesPerSec(iface.txBytesPerSec)}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <div className="tech-label">Private IPv4</div>
                    <div className="mt-1 font-mono text-ink-primary">
                      {iface.ipv4Addresses.length > 0
                        ? iface.ipv4Addresses.join(", ")
                        : "Unassigned"}
                    </div>
                  </div>
                  <div>
                    <div className="tech-label">IPv6</div>
                    <div
                      className="mt-1 font-mono text-ink-secondary truncate"
                      title={iface.ipv6Addresses.join(", ")}
                    >
                      {iface.ipv6Addresses.length > 0
                        ? iface.ipv6Addresses[0]
                        : "Unassigned"}
                    </div>
                  </div>
                  <div>
                    <div className="tech-label">MAC Address</div>
                    <div className="mt-1 font-mono text-ink-secondary">
                      {iface.macAddress ?? "N/A"}
                    </div>
                  </div>
                  <div>
                    <div className="tech-label">Cumulative Transfer</div>
                    <div className="mt-1 font-mono tabular-nums text-ink-primary">
                      Rx {formatBytes(iface.rxBytesTotal)} · Tx{" "}
                      {formatBytes(iface.txBytesTotal)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

