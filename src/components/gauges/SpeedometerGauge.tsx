import React, { useId } from "react";

interface SpeedometerGaugeProps {
  title: string;
  value: number;
  unit?: string;
  statusLabel: string;
  statusLevel: "ok" | "warn" | "crit";
  subtitle?: string;
}

export const SpeedometerGauge: React.FC<SpeedometerGaugeProps> = ({
  title,
  value,
  unit = "%",
  statusLabel,
  statusLevel,
  subtitle,
}) => {
  const gradId = useId();
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));

  // Arc sweeps from 140 deg to 400 deg (260 deg span)
  const cx = 90;
  const cy = 84;
  const r = 62;
  const startAngle = 140;
  const sweep = 260;

  const polar = (deg: number, radius: number) => {
    const rad = (deg * Math.PI) / 180;
    return {
      x: cx + radius * Math.cos(rad),
      y: cy + radius * Math.sin(rad),
    };
  };

  const arcPath = (degStart: number, degEnd: number, radius: number) => {
    const p1 = polar(degStart, radius);
    const p2 = polar(degEnd, radius);
    const largeArc = degEnd - degStart > 180 ? 1 : 0;
    return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  };

  const needleAngle = startAngle + (clamped / 100) * sweep;
  const needleTip = polar(needleAngle, r - 13);
  const needleBaseL = polar(needleAngle - 90, 4);
  const needleBaseR = polar(needleAngle + 90, 4);

  const ticks = [0, 25, 50, 75, 100];
  const badgeClass =
    statusLevel === "crit"
      ? "bg-status-crit-bg text-status-crit border-status-crit/25"
      : statusLevel === "warn"
      ? "bg-status-warn-bg text-status-warn border-status-warn/25"
      : "bg-status-ok-bg text-status-ok border-status-ok/25";

  return (
    <div className="sub-panel p-3.5 flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-ink-secondary">{title}</span>
        <span
          className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-medium border ${badgeClass}`}
        >
          {statusLabel}
        </span>
      </div>

      <div className="mt-1 flex flex-col items-center">
        <svg viewBox="0 0 180 144" className="w-full max-w-[172px] h-auto overflow-visible">
          <defs>
            <linearGradient id={gradId} x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#6EE787" />
              <stop offset="55%" stopColor="#E5A93C" />
              <stop offset="100%" stopColor="#E05C4D" />
            </linearGradient>
          </defs>

          {/* Background track */}
          <path
            d={arcPath(startAngle, startAngle + sweep, r)}
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="10"
            strokeLinecap="round"
          />

          {/* Active gradient arc */}
          {clamped > 0.5 && (
            <path
              d={arcPath(startAngle, needleAngle, r)}
              fill="none"
              stroke={`url(#${gradId})`}
              strokeWidth="10"
              strokeLinecap="round"
            />
          )}

          {/* Tick marks and labels */}
          {Array.from({ length: 21 }).map((_, idx) => {
            const frac = idx / 20;
            const deg = startAngle + frac * sweep;
            const isMajor = idx % 5 === 0;
            const pOut = polar(deg, r - 9);
            const pIn = polar(deg, r - (isMajor ? 16 : 13));
            return (
              <line
                key={idx}
                x1={pOut.x}
                y1={pOut.y}
                x2={pIn.x}
                y2={pIn.y}
                stroke={isMajor ? "rgba(255,255,255,0.45)" : "rgba(255,255,255,0.16)"}
                strokeWidth={isMajor ? 1.5 : 1}
              />
            );
          })}

          {ticks.map((t) => {
            const deg = startAngle + (t / 100) * sweep;
            const pos = polar(deg, r - 25);
            return (
              <text
                key={t}
                x={pos.x}
                y={pos.y + 3}
                textAnchor="middle"
                className="fill-ink-muted font-mono text-[8.5px]"
              >
                {t}
              </text>
            );
          })}

          {/* Needle */}
          <polygon
            points={`${needleTip.x.toFixed(1)},${needleTip.y.toFixed(1)} ${needleBaseL.x.toFixed(1)},${needleBaseL.y.toFixed(1)} ${needleBaseR.x.toFixed(1)},${needleBaseR.y.toFixed(1)}`}
            fill="#F4F5F0"
          />
          <circle cx={cx} cy={cy} r="5.5" fill="#F4F5F0" />
          <circle cx={cx} cy={cy} r="2.5" fill="#1A1B1A" />

          {/* Digital value */}
          <text
            x={cx}
            y={cy + 36}
            textAnchor="middle"
            className="fill-ink-primary font-mono text-[15px] font-semibold tabular-nums"
          >
            {clamped.toFixed(1)} {unit}
          </text>
          {subtitle && (
            <text
              x={cx}
              y={cy + 50}
              textAnchor="middle"
              className="fill-ink-muted font-mono text-[9.5px]"
            >
              {subtitle}
            </text>
          )}
        </svg>
      </div>
    </div>
  );
};

