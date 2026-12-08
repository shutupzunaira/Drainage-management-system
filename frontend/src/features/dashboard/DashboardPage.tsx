/** Admin dashboard — bento grid of KPIs, animated charts and the sites table. */
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { Activity, AlertTriangle, ArrowDownUp, Check, ClipboardList, Clock, MapPin, Search, Siren, X } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { CountUp, PageTransition, Stagger, StaggerItem } from "@/components/motion";
import { SiteTypeIcon } from "@/components/SiteTypeIcon";
import { ComplaintPill, StatusBadge } from "@/components/StatusBadge";
import { Input, PageHeader, PageSkeleton, Select } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { qk } from "@/lib/queryClient";
import { SITE_TYPES, type DashboardSummary, type Site } from "@/lib/types";
import { cn, timeAgo } from "@/lib/utils";
import { CategoryBars, ChartCard, LogsAreaChart, ScoreLine, StatusDonut } from "./charts";

export default function DashboardPage() {
  const summary = useQuery({ queryKey: qk.dashboard, queryFn: () => api<DashboardSummary>("/dashboard/summary"), refetchInterval: 60_000 });
  const sites = useQuery({ queryKey: qk.sites(), queryFn: () => api<{ items: Site[] }>("/sites") });

  if (summary.isPending) return <PageSkeleton />;
  if (summary.isError) return <p className="text-poor">{(summary.error as Error).message}</p>;
  const d = summary.data;
  const k = d.kpis;

  return (
    <PageTransition>
      <PageHeader
        eyebrow="Facility in-charge"
        title="Campus water health"
        description={<>Live overview · press <kbd className="rounded border border-border px-1 text-xs">⌘K</kbd> to jump anywhere</>}
      />
      <Stagger className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <Kpi className="col-span-2 xl:col-span-2" label="Sites monitored" value={k.total_sites} icon={<MapPin />} accent="from-cyan-400/30">
          <div className="mt-3 flex gap-1.5">
            <Mini colour="bg-good-bg text-good" icon={<Check strokeWidth={3} />} label="Good" n={k.good} />
            <Mini colour="bg-moderate-bg text-moderate" icon={<AlertTriangle />} label="Moderate" n={k.moderate} />
            <Mini colour="bg-poor-bg text-poor" icon={<X strokeWidth={3} />} label="Poor" n={k.poor} />
          </div>
        </Kpi>
        <Kpi label="Open complaints" value={k.open_complaints} icon={<ClipboardList />} to="/complaints" accent="from-sky-400/30" />
        <Kpi label="Escalated" value={k.escalated_complaints} icon={<Siren />} to="/complaints" accent="from-amber-400/30" alert={k.escalated_complaints > 0} />
        <Kpi label="Logs this week" value={k.logs_this_week} icon={<Activity />} accent="from-teal-400/30" />
        <Kpi label="Avg. resolution" value={k.avg_resolution_hours} decimals={1} suffix=" h" icon={<Clock />} accent="from-violet-400/30" hint="last 90 days" />
      </Stagger>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3">
        <ChartCard title="Site status" description="Current status of active sites">
          <StatusDonut data={d.status_distribution} centerLabel="sites" />
        </ChartCard>
        <ChartCard title="Logs per day" description="Last 30 days (valid logs)" className="lg:col-span-2">
          <LogsAreaChart data={d.logs_per_day} />
        </ChartCard>
        <ChartCard title="Complaints by status" description="All time" className="lg:col-span-1">
          <CategoryBars horizontal data={d.complaints_by_status.map((x) => ({ label: x.status, value: x.count }))} />
        </ChartCard>
        <ChartCard title="Average score trend" description="Weekly average, last 12 weeks" className="lg:col-span-2">
          <ScoreLine data={d.score_trend} xKey="week_start" />
        </ChartCard>
      </div>

      <SitesTable sites={sites.data?.items} loading={sites.isPending} needsLogDays={d.needs_log_days} />
    </PageTransition>
  );
}

function Kpi({
  label,
  value,
  icon,
  accent,
  to,
  alert,
  decimals = 0,
  suffix,
  hint,
  className,
  children,
}: {
  label: string;
  value: number | null;
  icon: ReactNode;
  accent: string;
  to?: string;
  alert?: boolean;
  decimals?: number;
  suffix?: string;
  hint?: string;
  className?: string;
  children?: ReactNode;
}) {
  const body = (
    <motion.div
      whileHover={{ y: -3 }}
      className={cn("glass relative h-full overflow-hidden rounded-2xl p-4", alert && "ring-1 ring-moderate/50")}
    >
      <span className={cn("absolute -right-10 -top-10 size-32 rounded-full bg-gradient-to-br to-transparent blur-2xl", accent)} aria-hidden />
      <div className="relative flex items-center justify-between text-sm text-muted">
        {label}
        <span className={cn("[&_svg]:size-4", alert ? "text-moderate" : "text-primary")}>{icon}</span>
      </div>
      <p className="relative mt-1 font-display text-3xl font-bold sm:text-4xl">
        <CountUp value={value} decimals={decimals} suffix={suffix} />
      </p>
      {hint && <p className="relative text-xs text-subtle">{hint}</p>}
      {children}
    </motion.div>
  );
  return (
    <StaggerItem className={className}>
      {to ? (
        <Link to={to} className="block h-full">
          {body}
        </Link>
      ) : (
        body
      )}
    </StaggerItem>
  );
}

function Mini({ colour, icon, label, n }: { colour: string; icon: ReactNode; label: string; n: number }) {
  return (
    <span className={cn("flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold [&_svg]:size-3", colour)}>
      {icon}
      {n} {label}
    </span>
  );
}

type SortKey = "site_id" | "site_name" | "status" | "last_log_at";
const STATUS_ORDER = { Poor: 0, Moderate: 1, Good: 2 } as Record<string, number>;

function SitesTable({ sites, loading, needsLogDays }: { sites: Site[] | undefined; loading: boolean; needsLogDays: number }) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "status", dir: 1 });

  const rows = useMemo(() => {
    const list = (sites ?? []).filter((s) => {
      if (type && s.site_type !== type) return false;
      if (status === "Needs a log") return s.needs_log;
      if (status && (s.current_status ?? "Unlogged") !== status) return false;
      return `${s.site_id} ${s.site_name} ${s.location}`.toLowerCase().includes(q.toLowerCase());
    });
    const val = (s: Site): string | number =>
      sort.key === "status" ? (STATUS_ORDER[s.current_status ?? ""] ?? 3) : sort.key === "last_log_at" ? (s.last_log_at ?? "") : s[sort.key];
    return list.sort((a, b) => (val(a) < val(b) ? -1 : val(a) > val(b) ? 1 : 0) * sort.dir);
  }, [sites, q, status, type, sort]);

  const th = (key: SortKey, label: string) => (
    <th scope="col" className="px-3 py-3 text-left font-semibold" aria-sort={sort.key === key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button className="flex items-center gap-1 hover:text-text" onClick={() => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : 1 }))}>
        {label}
        <ArrowDownUp className={cn("size-3.5", sort.key === key ? "text-primary" : "text-subtle")} />
      </button>
    </th>
  );

  return (
    <section className="glass mt-3 overflow-hidden rounded-2xl">
      <div className="flex flex-col gap-2 border-b border-border p-4 md:flex-row md:items-center">
        <div className="mr-auto">
          <h2 className="font-semibold">Sites</h2>
          <p className="text-sm text-muted">Sites without a log in {needsLogDays} days are flagged.</p>
        </div>
        <div className="relative md:w-64">
          <Search className="absolute left-3.5 top-3.5 size-5 text-subtle" />
          <Input className="pl-11" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search sites" />
        </div>
        <Select className="md:w-44" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          {["Good", "Moderate", "Poor", "Unlogged", "Needs a log"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
        <Select className="md:w-48" value={type} onChange={(e) => setType(e.target.value)} aria-label="Filter by type">
          <option value="">All types</option>
          {SITE_TYPES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </Select>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="text-muted">
            <tr className="border-b border-border">
              {th("site_id", "ID")}
              {th("site_name", "Site")}
              {th("status", "Status")}
              {th("last_log_at", "Last log")}
              <th scope="col" className="px-3 py-3 text-left font-semibold">Complaint</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={5} className="p-4">
                  <div className="skeleton h-40" />
                </td>
              </tr>
            )}
            <AnimatePresence initial={false}>
              {rows.map((s) => (
                <motion.tr key={s.site_id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="border-b border-border/60 hover:bg-surface-2">
                  <td className="px-3 py-3 font-mono text-xs font-semibold text-primary">
                    <Link to={`/sites/${s.site_id}`} className="hover:underline">
                      {s.site_id}
                    </Link>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <SiteTypeIcon type={s.site_type} className="size-4 text-muted" />
                      <span className="font-medium">{s.site_name}</span>
                    </div>
                    <p className="text-xs text-muted">{s.location}</p>
                  </td>
                  <td className="px-3 py-3">
                    <StatusBadge status={s.current_status} size="sm" pulse />
                  </td>
                  <td className="px-3 py-3">
                    <span className="text-muted">{timeAgo(s.last_log_at)}</span>
                    {s.needs_log && (
                      <span className="ml-2 inline-flex items-center gap-1.5 rounded-full bg-moderate-bg px-2 py-0.5 text-xs font-semibold text-moderate">
                        <span className="relative size-1.5 rounded-full bg-moderate">
                          <span className="absolute inset-0 rounded-full bg-moderate animate-pulse-ring" />
                        </span>
                        Needs a log
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    {s.open_complaint ? (
                      <Link to={`/complaints?c=${s.open_complaint.complaint_id}`} className="flex items-center gap-2 hover:underline">
                        #{s.open_complaint.complaint_id} <ComplaintPill status={s.open_complaint.status} />
                      </Link>
                    ) : (
                      <span className="text-subtle">—</span>
                    )}
                  </td>
                </motion.tr>
              ))}
            </AnimatePresence>
          </tbody>
        </table>
        {!loading && !rows.length && <p className="py-10 text-center text-sm text-muted">No sites match these filters.</p>}
      </div>
    </section>
  );
}
