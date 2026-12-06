import React, { useId } from "react";

interface LiquidGaugeProps {
  title: string;
  percent: number;
  primaryText: string;
  secondaryPill?: string;
  badgeText: string;
  tone?: "amber" | "lime" | "teal";
}

export const LiquidGauge: React.FC<LiquidGaugeProps> = ({
  title,
  percent,
  primaryText,
  secondaryPill,
  badgeText,
  tone = "amber",
}) => {
  const clipId = useId();
  const gradId = useId();
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));

  const fillTopY = 124 - (clamped / 100) * 108;
  const waveColorTop =
    tone === "lime" ? "#B8DF5B" : tone === "teal" ? "#4EB8C4" : "#ECA13C";
  const waveColorBot =
    tone === "lime" ? "#79A832" : tone === "teal" ? "#2E7B85" : "#C96A2E";

  return (
    <div className="sub-panel p-3.5 flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-ink-secondary">{title}</span>
        <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-medium bg-surface-elevated border border-line text-ink-secondary tabular-nums">
          {badgeText}
        </span>
      </div>

      <div className="mt-2 flex items-center justify-center">
        <svg viewBox="0 0 140 140" className="w-full max-w-[132px] h-auto">
          <defs>
            <clipPath id={clipId}>
              <circle cx="70" cy="70" r="54" />
            </clipPath>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={waveColorTop} stopOpacity="0.92" />
              <stop offset="100%" stopColor={waveColorBot} stopOpacity="0.95" />
            </linearGradient>
          </defs>

          <circle
            cx="70"
            cy="70"
            r="56"
            fill="#141514"
            stroke="rgba(255,255,255,0.1)"
            strokeWidth="1.5"
          />

          <g clipPath={`url(#${clipId})`}>
            <g className="animate-wave-fast">
              <path
                d={`M -70 ${fillTopY.toFixed(1)} Q -35 ${(fillTopY - 6).toFixed(1)} 0 ${fillTopY.toFixed(1)} T 70 ${fillTopY.toFixed(1)} T 140 ${fillTopY.toFixed(1)} T 210 ${fillTopY.toFixed(1)} L 210 140 L -70 140 Z`}
                fill={`url(#${gradId})`}
              />
            </g>
            <g className="animate-wave-slow">
              <path
                d={`M -70 ${(fillTopY + 3).toFixed(1)} Q -35 ${(fillTopY + 8).toFixed(1)} 0 ${(fillTopY + 3).toFixed(1)} T 70 ${(fillTopY + 3).toFixed(1)} T 140 ${(fillTopY + 3).toFixed(1)} T 210 ${(fillTopY + 3).toFixed(1)} L 210 140 L -70 140 Z`}
                fill={waveColorTop}
                fillOpacity="0.32"
              />
            </g>
          </g>

          <circle
            cx="70"
            cy="70"
            r="54"
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="1"
          />

          <text
            x="70"
            y="65"
            textAnchor="middle"
            className="fill-[#F5F6F2] text-[14px] font-semibold tabular-nums"
          >
            {primaryText}
          </text>

          {secondaryPill && (
            <g>
              <rect
                x="41"
                y="74"
                width="58"
                height="18"
                rx="5"
                fill="rgba(18,19,18,0.78)"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="0.75"
              />
              <text
                x="70"
                y="86"
                textAnchor="middle"
                className="fill-[#E5E6E1] text-[9.5px] tabular-nums"
              >
                {secondaryPill}
              </text>
            </g>
          )}
        </svg>
      </div>
    </div>
  );
};
