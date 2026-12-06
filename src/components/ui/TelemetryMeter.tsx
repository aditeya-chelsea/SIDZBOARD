import React from "react";

interface TelemetryMeterProps {
  value: number | null | undefined;
  max?: number;
  tone?: "accent" | "ok" | "warn" | "crit" | "muted";
  heightClass?: string;
}

export const TelemetryMeter: React.FC<TelemetryMeterProps> = ({
  value,
  max = 100,
  tone,
  heightClass = "h-1.5",
}) => {
  const numeric =
    value !== null && value !== undefined && Number.isFinite(value)
      ? Math.max(0, Math.min(100, (value / max) * 100))
      : 0;

  const resolvedTone =
    tone ??
    (numeric >= 88
      ? "crit"
      : numeric >= 70
      ? "warn"
      : "accent");

  const barClass =
    resolvedTone === "crit"
      ? "bg-status-crit"
      : resolvedTone === "warn"
      ? "bg-status-warn"
      : resolvedTone === "ok"
      ? "bg-status-ok"
      : resolvedTone === "muted"
      ? "bg-ink-muted"
      : "bg-accent";

  return (
    <div
      className={`w-full ${heightClass} bg-surface-secondary rounded-[2px] overflow-hidden border border-line-subtle`}
      role="progressbar"
      aria-valuenow={Math.round(numeric)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`h-full transition-[width] duration-300 ease-out ${barClass}`}
        style={{ width: `${numeric}%` }}
      />
    </div>
  );
};

