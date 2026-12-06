import React, { useCallback, useEffect, useState } from "react";
import { FileSpreadsheet, FileText, RefreshCw } from "lucide-react";
import { SectionHeader } from "../components/ui/SectionHeader";
import { StatusBadge } from "../components/ui/StatusBadge";
import { TelemetryMeter } from "../components/ui/TelemetryMeter";
import { formatBytes, formatTemp } from "../lib/format";
import { fetchHardwareInventory, isTauriRuntime } from "../lib/tauri";
import type { HardwareInventory } from "../types/telemetry";

interface HardwarePageProps {
  onExportPdf?: () => void;
  onExportCsv?: () => void;
}

export const HardwarePage: React.FC<HardwarePageProps> = ({
  onExportPdf,
  onExportCsv,
}) => {
  const [inventory, setInventory] = useState<HardwareInventory | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHardware = useCallback(async () => {
    if (!isTauriRuntime()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await fetchHardwareInventory();
      setInventory(data);
      setError(null);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHardware();
  }, [loadHardware]);

  if (loading && !inventory) {
    return (
      <div className="panel-frame p-8 text-center text-xs font-mono text-ink-muted">
        Inspecting system DMI, PCI/DRM, storage, power supply, and hwmon nodes…
      </div>
    );
  }

  if (error) {
    return (
      <div className="panel-frame p-5 text-xs font-mono text-status-crit">
        Failed to read hardware inventory: {error}
      </div>
    );
  }

  if (!inventory) {
    return (
      <div className="panel-frame p-8 text-center text-xs font-mono text-ink-muted">
        Hardware inventory requires native Tauri runtime.
      </div>
    );
  }

  const { board, cpu, gpu, memoryTotalBytes, swapTotalBytes, storageDevices, batteries, acOnline, thermals } =
    inventory;

  return (
    <div className="space-y-6">
      {/* Platform & DMI Identity */}
      <section className="space-y-3">
        <SectionHeader
          label="Platform & Firmware"
          right={
            <div className="flex items-center gap-2">
              {onExportPdf && (
                <button
                  type="button"
                  onClick={onExportPdf}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-line bg-surface-primary hover:border-accent/50 text-xs font-medium"
                >
                  <FileText className="w-3 h-3 text-accent" />
                  Export PDF
                </button>
              )}
              {onExportCsv && (
                <button
                  type="button"
                  onClick={onExportCsv}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-line bg-surface-primary hover:border-status-ok/50 text-xs font-medium"
                >
                  <FileSpreadsheet className="w-3 h-3 text-status-ok" />
                  Export CSV
                </button>
              )}
              <button
                type="button"
                onClick={loadHardware}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-line bg-surface-primary hover:bg-surface-secondary text-xs font-medium"
              >
                <RefreshCw className="w-3 h-3 text-ink-secondary" />
                Re-scan
              </button>
            </div>
          }
        />

        <div className="panel-frame grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-line">
          <div className="p-4">
            <div className="tech-label">Vendor</div>
            <div className="mt-1 text-sm font-medium text-ink-primary">
              {board.sysVendor ?? "Unavailable"}
            </div>
          </div>
          <div className="p-4">
            <div className="tech-label">Product Model</div>
            <div className="mt-1 text-sm font-medium text-ink-primary">
              {board.productName ?? "Unavailable"}
            </div>
          </div>
          <div className="p-4">
            <div className="tech-label">System Board</div>
            <div className="mt-1 font-mono text-xs text-ink-primary">
              {board.boardName ?? "Unavailable"}
            </div>
          </div>
          <div className="p-4">
            <div className="tech-label">BIOS / Firmware</div>
            <div className="mt-1 font-mono text-xs text-ink-primary">
              {board.biosVersion ?? "Unavailable"}
            </div>
          </div>
        </div>
      </section>

      {/* CPU & Memory Architecture */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="panel-frame p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-line pb-2">
            <span className="tech-label">Processor Topology</span>
            <StatusBadge level="ok" label={cpu.architecture} />
          </div>

          <div className="text-sm font-semibold text-ink-primary">{cpu.model}</div>

          <div className="grid grid-cols-2 gap-3 text-xs pt-1">
            <div>
              <div className="tech-label">Vendor ID</div>
              <div className="mt-0.5 font-mono text-ink-primary">{cpu.vendor}</div>
            </div>
            <div>
              <div className="tech-label">Core Layout</div>
              <div className="mt-0.5 font-mono text-ink-primary">
                {cpu.physicalCores} physical / {cpu.logicalCores} logical
              </div>
            </div>
            <div>
              <div className="tech-label">Virtualization</div>
              <div className="mt-0.5 font-mono text-ink-primary">
                {cpu.virtualization ?? "Unavailable"}
              </div>
            </div>
            <div>
              <div className="tech-label">Memory / Swap</div>
              <div className="mt-0.5 font-mono text-ink-primary tabular-nums">
                {formatBytes(memoryTotalBytes)} / {formatBytes(swapTotalBytes)}
              </div>
            </div>
          </div>

          {cpu.cacheSizes.length > 0 && (
            <div className="pt-2 border-t border-line-subtle">
              <div className="tech-label mb-1.5">Per-Core Cache Hierarchy</div>
              <div className="flex flex-wrap gap-1.5">
                {cpu.cacheSizes.map((c) => (
                  <span
                    key={c}
                    className="px-2 py-0.5 rounded bg-surface-secondary border border-line font-mono text-[11px] text-ink-primary"
                  >
                    {c}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Graphics Adapters */}
        <div className="panel-frame p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-line pb-2">
            <span className="tech-label">Graphics Subsystems</span>
            <StatusBadge
              level={gpu.available ? "ok" : "neutral"}
              label={gpu.available ? gpu.source : "Unavailable"}
            />
          </div>

          {gpu.gpus.length === 0 ? (
            <div className="py-8 text-center font-mono text-xs text-ink-muted">
              No GPU telemetry devices exposed.
            </div>
          ) : (
            <div className="space-y-3">
              {gpu.gpus.map((g) => (
                <div
                  key={g.index}
                  className="p-3 rounded-[4px] bg-surface-secondary/45 border border-line-subtle space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink-primary">
                      {g.name}
                    </span>
                    <span className="font-mono text-[11px] text-ink-secondary">
                      {g.vendor}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 font-mono text-[11px] text-ink-secondary">
                    <span>Driver: {g.driverVersion ?? "Unavailable"}</span>
                    <span>
                      VRAM:{" "}
                      {g.memoryTotalMib !== null
                        ? `${g.memoryTotalMib} MiB`
                        : "Unavailable"}
                    </span>
                    <span>
                      Power Limit:{" "}
                      {g.powerLimitWatts !== null
                        ? `${g.powerLimitWatts.toFixed(0)} W`
                        : "Unavailable"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Power & Battery */}
      <section className="space-y-3">
        <SectionHeader
          label="Power Supply & Battery"
          meta={
            acOnline === null
              ? "Mains sensor unavailable"
              : acOnline
              ? "AC Mains Connected"
              : "Running on Battery"
          }
        />

        <div className="panel-frame overflow-hidden">
          {batteries.length === 0 ? (
            <div className="p-6 text-center font-mono text-xs text-ink-muted">
              No battery device reported under /sys/class/power_supply (desktop or AC-only system).
            </div>
          ) : (
            <div className="divide-y divide-line">
              {batteries.map((bat) => (
                <div key={bat.name} className="p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-sm font-semibold text-ink-primary">
                        {bat.name}
                      </span>
                      <StatusBadge
                        level={
                          bat.status === "Charging" || bat.status === "Full"
                            ? "ok"
                            : bat.status === "Discharging"
                            ? "warn"
                            : "neutral"
                        }
                        label={bat.status}
                      />
                      {bat.manufacturer && (
                        <span className="text-xs text-ink-secondary">
                          {bat.manufacturer} {bat.modelName ?? ""}
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-sm font-semibold tabular-nums">
                      {bat.capacityPercent !== null
                        ? `${bat.capacityPercent}%`
                        : "Unavailable"}
                    </div>
                  </div>

                  <TelemetryMeter value={bat.capacityPercent} />

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
                    <div>
                      <div className="tech-label">Power Draw</div>
                      <div className="mt-0.5 tabular-nums">
                        {bat.powerWatts !== null
                          ? `${bat.powerWatts.toFixed(2)} W`
                          : "Unavailable"}
                      </div>
                    </div>
                    <div>
                      <div className="tech-label">Voltage</div>
                      <div className="mt-0.5 tabular-nums">
                        {bat.voltageVolts !== null
                          ? `${bat.voltageVolts.toFixed(2)} V`
                          : "Unavailable"}
                      </div>
                    </div>
                    <div>
                      <div className="tech-label">Design Health</div>
                      <div className="mt-0.5 tabular-nums">
                        {bat.healthPercent !== null
                          ? `${bat.healthPercent.toFixed(1)}%`
                          : "Unavailable"}
                      </div>
                    </div>
                    <div>
                      <div className="tech-label">Cycle / Tech</div>
                      <div className="mt-0.5 tabular-nums">
                        {bat.cycleCount !== null ? `${bat.cycleCount} cycles` : "N/A"} ·{" "}
                        {bat.technology ?? "Unknown"}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Storage Hardware & Sensor Availability Summary */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="panel-frame p-4 space-y-3">
          <SectionHeader label="Storage Drives" meta={`${storageDevices.length} detected`} />
          {storageDevices.length === 0 ? (
            <div className="py-6 text-center font-mono text-xs text-ink-muted">
              No physical block devices detected.
            </div>
          ) : (
            <div className="divide-y divide-line-subtle">
              {storageDevices.map((d) => (
                <div
                  key={d.name}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-medium text-ink-primary">
                      {d.model ?? `/dev/${d.name}`}
                    </div>
                    <div className="font-mono text-[11px] text-ink-muted">
                      /dev/{d.name} · {d.transport}
                    </div>
                  </div>
                  <div className="font-mono font-medium tabular-nums">
                    {formatBytes(d.sizeBytes)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="panel-frame p-4 space-y-3">
          <SectionHeader
            label="Sensor & Telemetry Availability"
            meta={`${thermals.sensors.length} thermal channels`}
          />
          <div className="divide-y divide-line-subtle text-xs">
            <div className="py-2 flex items-center justify-between">
              <span className="text-ink-secondary">CPU Thermal Sensor</span>
              <span className="font-mono text-ink-primary">
                {thermals.cpuCelsius !== null
                  ? formatTemp(thermals.cpuCelsius)
                  : "Unavailable"}
              </span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-ink-secondary">GPU Telemetry Interface</span>
              <span className="font-mono text-ink-primary">
                {gpu.available ? gpu.source : "Unavailable"}
              </span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-ink-secondary">Battery Telemetry</span>
              <span className="font-mono text-ink-primary">
                {batteries.length > 0 ? `${batteries.length} battery unit(s)` : "Unavailable"}
              </span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-ink-secondary">Total hwmon Sensors</span>
              <span className="font-mono text-ink-primary tabular-nums">
                {thermals.sensors.length}
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

