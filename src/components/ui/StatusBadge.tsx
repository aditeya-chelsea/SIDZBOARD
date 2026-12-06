import React from "react";

export type StatusLevel = "ok" | "warn" | "crit" | "neutral";

interface StatusBadgeProps {
  level: StatusLevel;
  label: string;
  mono?: boolean;
}

const LEVEL_STYLES: Record<StatusLevel, string> = {
  ok: "bg-status-ok-bg text-status-ok border-status-ok/20",
  warn: "bg-status-warn-bg text-status-warn border-status-warn/25",
  crit: "bg-status-crit-bg text-status-crit border-status-crit/25",
  neutral: "bg-surface-secondary text-ink-secondary border-line",
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  level,
  label,
  mono = true,
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium border leading-tight ${
        mono ? "font-mono uppercase tracking-wider" : ""
      } ${LEVEL_STYLES[level]}`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          level === "ok"
            ? "bg-status-ok"
            : level === "warn"
            ? "bg-status-warn"
            : level === "crit"
            ? "bg-status-crit"
            : "bg-ink-muted"
        }`}
      />
      {label}
    </span>
  );
};

