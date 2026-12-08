/**
 * Recharts building blocks shared by the dashboard and the monthly report.
 * - Status colours are reserved for status and always paired with icon + label (legend).
 * - Single-series charts use the primary aqua; axes and grid stay recessive.
 * - Palettes validated with the dataviz validator for each theme's surface.
 */
import { AlertTriangle, Check, CircleDashed, X } from "lucide-react";
import type { ReactNode } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useTheme } from "@/app/providers";
import { cn } from "@/lib/utils";

export type StatusKey = "Good" | "Moderate" | "Poor" | "Unlogged";

export function useChartColours() {
  const { theme } = useTheme();
  const dark = theme === "dark";
  return {
    status: (dark
      ? { Good: "#10b981", Moderate: "#f59e0b", Poor: "#f43f5e", Unlogged: "#64748b" }
      : { Good: "#059669", Moderate: "#d97706", Poor: "#e11d48", Unlogged: "#94a3b8" }) as Record<StatusKey, string>,
    primary: dark ? "#22d3ee" : "#0e7490",
    surface: dark ? "#0b2234" : "#ffffff",
    grid: dark ? "rgba(125,211,252,0.10)" : "rgba(8,76,102,0.10)",
    tick: dark ? "#a3bccb" : "#3f5e6e",
  };
}

const ICON: Record<StatusKey, typeof Check> = { Good: Check, Moderate: AlertTriangle, Poor: X, Unlogged: CircleDashed };

export function ChartTooltip({ active, label, rows }: { active?: boolean; label?: ReactNode; rows: { name: string; value: ReactNode; colour?: string }[] }) {
  if (!active) return null;
  return (
    <div className="glass-strong min-w-36 rounded-xl px-3 py-2 text-sm shadow-xl">
      {label && <p className="mb-1 font-semibold text-text">{label}</p>}
      {rows.map((r) => (
        <p key={r.name} className="flex items-center justify-between gap-4 text-muted">
          <span className="flex items-center gap-1.5">
            {r.colour && <span className="size-2.5 rounded-sm" style={{ background: r.colour }} />}
            {r.name}
          </span>
          <span className="font-semibold tabular-nums text-text">{r.value}</span>
        </p>
      ))}
    </div>
  );
}

const shortDate = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/* --------------------------------------------------------------- donut */
export function StatusDonut({ data, centerLabel }: { data: { status: StatusKey; count: number }[]; centerLabel: string }) {
  const c = useChartColours();
  const total = data.reduce((s, d) => s + d.count, 0);
  const shown = data.filter((d) => d.count > 0);
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative size-44 shrink-0">
        <ResponsiveContainer>
          <PieChart>
            <Pie
              data={shown}
              dataKey="count"
              nameKey="status"
              innerRadius="64%"
              outerRadius="100%"
              stroke={c.surface}
              strokeWidth={2}
              cornerRadius={4}
              paddingAngle={shown.length > 1 ? 2 : 0}
              animationDuration={900}
            >
              {shown.map((d) => (
                <Cell key={d.status} fill={c.status[d.status]} />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) => (
                <ChartTooltip
                  active={active}
                  rows={(payload ?? []).map((p) => ({
                    name: String(p.name),
                    value: `${p.value} (${total ? Math.round((Number(p.value) / total) * 100) : 0}%)`,
                    colour: c.status[p.name as StatusKey],
                  }))}
                />
              )}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="font-display text-3xl font-bold">{total}</p>
            <p className="text-xs text-muted">{centerLabel}</p>
          </div>
        </div>
      </div>
      <ul className="w-full space-y-1.5" aria-label="Legend">
        {data.map((d) => {
          const Icon = ICON[d.status];
          return (
            <li key={d.status} className="flex items-center gap-2 text-sm">
              <span className="grid size-5 place-items-center rounded-md text-white" style={{ background: c.status[d.status] }}>
                <Icon className="size-3.5" strokeWidth={3} />
              </span>
              <span className="flex-1 whitespace-nowrap text-text">{d.status === "Unlogged" ? "Not logged" : d.status}</span>
              <span className="font-semibold tabular-nums">{d.count}</span>
              <span className="w-10 text-right text-xs text-muted">{total ? Math.round((d.count / total) * 100) : 0}%</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* --------------------------------------------------------------- area: logs per day */
export function LogsAreaChart({ data, height = 220 }: { data: { date: string; total: number; Good?: number; Moderate?: number; Poor?: number }[]; height?: number }) {
  const c = useChartColours();
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id="logs-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={c.primary} stopOpacity={0.35} />
            <stop offset="100%" stopColor={c.primary} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={c.grid} />
        <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fill: c.tick, fontSize: 12 }} axisLine={false} tickLine={false} minTickGap={24} />
        <YAxis allowDecimals={false} tick={{ fill: c.tick, fontSize: 12 }} axisLine={false} tickLine={false} width={44} />
        <Tooltip
          cursor={{ stroke: c.tick, strokeDasharray: "3 3" }}
          content={({ active, payload, label }) => {
            const row = payload?.[0]?.payload as (typeof data)[number] | undefined;
            return (
              <ChartTooltip
                active={active}
                label={label ? shortDate(String(label)) : undefined}
                rows={
                  row
                    ? [
                        { name: "Logs", value: row.total, colour: c.primary },
                        ...(row.Good !== undefined
                          ? (["Good", "Moderate", "Poor"] as const).map((s) => ({ name: s, value: row[s] ?? 0, colour: c.status[s] }))
                          : []),
                      ]
                    : []
                }
              />
            );
          }}
        />
        <Area type="monotone" dataKey="total" name="Logs" stroke={c.primary} strokeWidth={2} fill="url(#logs-fill)" activeDot={{ r: 5, stroke: c.surface, strokeWidth: 2 }} animationDuration={900} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/* --------------------------------------------------------------- bars: complaints by status */
export function CategoryBars({
  data,
  height = 220,
  valueLabel = "Complaints",
  horizontal,
}: {
  data: { label: string; value: number }[];
  height?: number;
  valueLabel?: string;
  horizontal?: boolean;
}) {
  const c = useChartColours();
  if (horizontal) {
    return (
      <ResponsiveContainer width="100%" height={Math.max(height, data.length * 30)}>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 28, left: 0, bottom: 0 }} barCategoryGap="22%">
          <CartesianGrid horizontal={false} stroke={c.grid} />
          <XAxis type="number" allowDecimals={false} tick={{ fill: c.tick, fontSize: 12 }} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="label" tick={{ fill: c.tick, fontSize: 12 }} axisLine={false} tickLine={false} width={84} />
          <Tooltip
            cursor={{ fill: c.grid }}
            content={({ active, payload, label }) => (
              <ChartTooltip active={active} label={label} rows={payload?.length ? [{ name: valueLabel, value: payload[0].value as number, colour: c.primary }] : []} />
            )}
          />
          <Bar dataKey="value" name={valueLabel} fill={c.primary} radius={[0, 4, 4, 0]} maxBarSize={18} animationDuration={800} label={{ position: "right", fill: c.tick, fontSize: 12 }} />
        </BarChart>
      </ResponsiveContainer>
    );
  }
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }} barCategoryGap="22%">
        <CartesianGrid vertical={false} stroke={c.grid} />
        <XAxis dataKey="label" tick={{ fill: c.tick, fontSize: 11 }} axisLine={false} tickLine={false} interval={0} />
        <YAxis allowDecimals={false} tick={{ fill: c.tick, fontSize: 12 }} axisLine={false} tickLine={false} width={44} />
        <Tooltip
          cursor={{ fill: c.grid }}
          content={({ active, payload, label }) => (
            <ChartTooltip active={active} label={label} rows={payload?.length ? [{ name: valueLabel, value: payload[0].value as number, colour: c.primary }] : []} />
          )}
        />
        <Bar dataKey="value" name={valueLabel} fill={c.primary} radius={[4, 4, 0, 0]} maxBarSize={36} animationDuration={800} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/* --------------------------------------------------------------- line: average score */
export function ScoreLine({ data, xKey, height = 220 }: { data: Record<string, unknown>[]; xKey: string; height?: number }) {
  const c = useChartColours();
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={c.grid} />
        <XAxis dataKey={xKey} tickFormatter={shortDate} tick={{ fill: c.tick, fontSize: 12 }} axisLine={false} tickLine={false} minTickGap={24} />
        <YAxis domain={[0, 10]} ticks={[0, 2, 4, 5, 6, 8, 10]} tick={{ fill: c.tick, fontSize: 12 }} axisLine={false} tickLine={false} width={44} />
        <ReferenceLine y={8} stroke={c.status.Good} strokeDasharray="4 4" strokeOpacity={0.6} label={{ value: "Good ≥ 8", position: "insideTopRight", fill: c.tick, fontSize: 11 }} />
        <ReferenceLine y={5} stroke={c.status.Moderate} strokeDasharray="4 4" strokeOpacity={0.6} label={{ value: "Moderate ≥ 5", position: "insideTopRight", fill: c.tick, fontSize: 11 }} />
        <Tooltip
          cursor={{ stroke: c.tick, strokeDasharray: "3 3" }}
          content={({ active, payload, label }) => (
            <ChartTooltip
              active={active}
              label={label ? `Week of ${shortDate(String(label))}` : undefined}
              rows={payload?.length ? [{ name: "Avg score", value: payload[0].value === null ? "no logs" : Number(payload[0].value).toFixed(1), colour: c.primary }] : []}
            />
          )}
        />
        <Line type="monotone" dataKey="avg_score" name="Avg score" stroke={c.primary} strokeWidth={2} connectNulls dot={{ r: 4, fill: c.primary, stroke: c.surface, strokeWidth: 2 }} activeDot={{ r: 6 }} animationDuration={900} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function ChartCard({ title, description, children, className }: { title: string; description?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("glass flex flex-col rounded-2xl p-5", className)}>
      <h2 className="font-semibold">{title}</h2>
      {description && <p className="text-sm text-muted">{description}</p>}
      <div className="mt-3 flex-1">{children}</div>
    </section>
  );
}
