import React, { useId } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface ChartSeriesConfig {
  key: string;
  label: string;
  color: string;
  fillOpacity?: number;
}

interface TelemetryChartProps {
  title: string;
  unit: string;
  currentReadout: string;
  subtitle?: string;
  data: Array<Record<string, number | string | null>>;
  series: ChartSeriesConfig[];
  yDomain?: [number, number | "auto"];
  valueFormatter?: (val: number) => string;
  height?: number;
  unavailableMessage?: string;
}

export const TelemetryChart: React.FC<TelemetryChartProps> = ({
  title,
  unit,
  currentReadout,
  subtitle,
  data,
  series,
  yDomain = [0, 100],
  valueFormatter,
  height = 176,
  unavailableMessage,
}) => {
  const uid = useId();
  const formatVal = (v: number) =>
    valueFormatter ? valueFormatter(v) : `${v.toFixed(1)} ${unit}`;

  return (
    <div className="panel-frame p-4 flex flex-col justify-between">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-ink-primary">{title}</span>
            {subtitle && (
              <span className="font-mono text-[10.5px] text-ink-muted">
                {subtitle}
              </span>
            )}
          </div>
          <div className="mt-1 flex items-center gap-3">
            {series.map((s) => (
              <span
                key={s.key}
                className="inline-flex items-center gap-1.5 text-[10.5px] text-ink-secondary font-mono"
              >
                <span
                  className="w-2 h-2 rounded-full inline-block"
                  style={{ backgroundColor: s.color }}
                />
                {s.label}
              </span>
            ))}
          </div>
        </div>
        <div className="text-right">
          <div className="font-mono text-xs font-semibold text-ink-primary tabular-nums px-2 py-0.5 rounded-md bg-surface-secondary border border-line">
            {currentReadout}
          </div>
        </div>
      </div>

      {unavailableMessage ? (
        <div
          style={{ height }}
          className="flex items-center justify-center border border-dashed border-line rounded-lg bg-surface-secondary/40 text-xs font-mono text-ink-muted"
        >
          {unavailableMessage}
        </div>
      ) : data.length < 2 ? (
        <div
          style={{ height }}
          className="flex items-center justify-center border border-dashed border-line rounded-lg bg-surface-secondary/30 text-xs font-mono text-ink-muted"
        >
          Collecting initial telemetry samples…
        </div>
      ) : (
        <div style={{ width: "100%", height }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={data}
              margin={{ top: 6, right: 6, left: -18, bottom: 0 }}
            >
              <defs>
                {series.map((s, idx) => (
                  <linearGradient
                    key={s.key}
                    id={`${uid}-grad-${idx}`}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="0%"
                      stopColor={s.color}
                      stopOpacity={s.fillOpacity ?? 0.55}
                    />
                    <stop offset="100%" stopColor={s.color} stopOpacity={0.04} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid
                stroke="var(--border-subtle)"
                strokeDasharray="2 3"
                vertical={false}
              />
              <XAxis
                dataKey="timeLabel"
                tick={{
                  fill: "var(--text-muted)",
                  fontSize: 10,
                  fontFamily: "Playfair Display, Georgia, serif",
                }}
                axisLine={{ stroke: "var(--border-primary)" }}
                tickLine={false}
                minTickGap={34}
              />
              <YAxis
                domain={yDomain}
                tick={{
                  fill: "var(--text-muted)",
                  fontSize: 10,
                  fontFamily: "Playfair Display, Georgia, serif",
                }}
                axisLine={false}
                tickLine={false}
                width={44}
                tickFormatter={(v: number) =>
                  valueFormatter ? valueFormatter(v) : `${Math.round(v)}`
                }
              />
              <Tooltip
                cursor={{ stroke: "var(--border-strong)", strokeWidth: 1 }}
                contentStyle={{
                  backgroundColor: "var(--bg-surface-secondary)",
                  border: "1px solid var(--border-strong)",
                  borderRadius: "8px",
                  fontSize: "11px",
                  fontFamily: "Playfair Display, Georgia, serif",
                  color: "var(--text-primary)",
                  padding: "6px 10px",
                }}
                labelStyle={{
                  color: "var(--text-secondary)",
                  marginBottom: "3px",
                  fontSize: "10px",
                }}
                formatter={(val: number, name: string) => [
                  formatVal(Number(val)),
                  name,
                ]}
              />
              {series.map((s, idx) => (
                <Area
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  stroke={s.color}
                  strokeWidth={1.75}
                  fill={`url(#${uid}-grad-${idx})`}
                  isAnimationActive={false}
                  connectNulls
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
};
