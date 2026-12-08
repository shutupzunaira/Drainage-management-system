/** Monthly report — sites and delays (never ranks individual staff). CSV export + print/PDF view. */
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Download, FileBarChart, Printer, Repeat } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { CountUp, PageTransition, Stagger, StaggerItem } from "@/components/motion";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, PageHeader, PageSkeleton, Select } from "@/components/ui/primitives";
import { api, downloadFile } from "@/lib/api";
import { qk } from "@/lib/queryClient";
import type { MonthlyReport } from "@/lib/types";
import { formatHours, MONTHS } from "@/lib/utils";
import { CategoryBars, ChartCard, LogsAreaChart, ScoreLine, StatusDonut } from "@/features/dashboard/charts";

export default function ReportsPage() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [exporting, setExporting] = useState(false);
  const report = useQuery({ queryKey: qk.report(year, month), queryFn: () => api<MonthlyReport>("/reports/monthly", { query: { year, month } }) });
  const years = Array.from({ length: 4 }, (_, i) => now.getFullYear() - i);

  const exportCsv = async () => {
    setExporting(true);
    try {
      await downloadFile("/reports/monthly.csv", { year, month }, `aquatrace-report-${year}-${month}.csv`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setExporting(false);
    }
  };

  const r = report.data;
  return (
    <PageTransition>
      <PageHeader
        eyebrow="Reports"
        title={`Monthly report · ${MONTHS[month - 1]} ${year}`}
        description="Logs, scores, complaints and delays per site."
        actions={
          <>
            <Select value={month} onChange={(e) => setMonth(Number(e.target.value))} className="w-40" aria-label="Month">
              {MONTHS.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </Select>
            <Select value={year} onChange={(e) => setYear(Number(e.target.value))} className="w-28" aria-label="Year">
              {years.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </Select>
            <Button variant="secondary" onClick={exportCsv} loading={exporting}>
              <Download /> CSV
            </Button>
            <Button onClick={() => window.print()} disabled={!r}>
              <Printer /> Print / PDF
            </Button>
          </>
        }
      />
      <div className="mb-4 hidden print:block">
        <p className="text-sm">AquaTrace — Campus Water Body &amp; Drainage Health Log Portal · BMSIT&amp;M · generated {new Date().toLocaleString("en-IN")}</p>
      </div>

      {report.isPending ? (
        <PageSkeleton />
      ) : report.isError || !r ? (
        <Card>
          <EmptyState icon={<FileBarChart />} title="Couldn't load the report" description={(report.error as Error)?.message} />
        </Card>
      ) : (
        <>
          <Stagger className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
            <Stat label="Logs" value={r.summary.logs} />
            <Stat label="Average score" value={r.summary.avg_score} decimals={1} suffix="/10" />
            <Stat label="Complaints raised" value={r.summary.complaints_raised} />
            <Stat label="Resolved · closed" value={r.summary.complaints_resolved}>
              <span className="text-sm font-medium text-muted"> · {r.summary.complaints_closed}</span>
            </Stat>
            <Stat label="Escalated" value={r.summary.complaints_escalated} />
            <Stat label="Avg resolution" text={formatHours(r.summary.avg_resolution_hours)} hint={`${r.summary.resolved_within_sla}/${r.summary.complaints_resolved} within ${r.rules.sla_hours} h`} />
          </Stagger>

          <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3 print:grid-cols-2">
            <ChartCard title="Status distribution" description="All valid logs this month" className="print-avoid">
              <StatusDonut
                data={(["Good", "Moderate", "Poor"] as const).map((s) => ({ status: s, count: r.summary.status_distribution[s] }))}
                centerLabel="logs"
              />
            </ChartCard>
            <ChartCard title="Logs per day" className="print-avoid lg:col-span-2">
              <LogsAreaChart data={r.daily.map((d) => ({ date: d.date, total: d.logs }))} height={200} />
            </ChartCard>
            <ChartCard title="Average score per site" className="print-avoid lg:col-span-2">
              <CategoryBars data={r.sites.filter((s) => s.avg_score !== null).map((s) => ({ label: s.site_id, value: s.avg_score ?? 0 }))} valueLabel="Avg score" height={200} />
            </ChartCard>
            <ChartCard title="Daily average score" className="print-avoid">
              <ScoreLine data={r.daily} xKey="date" height={200} />
            </ChartCard>
          </div>

          <section className="glass print-avoid mt-3 rounded-2xl p-5">
            <div className="flex items-center gap-2">
              <Repeat className="size-5 text-poor" />
              <h2 className="font-semibold">Repeat problem spots</h2>
            </div>
            <p className="text-sm text-muted">
              At least {r.rules.repeat_min_complaints} complaints or {r.rules.repeat_min_poor_logs} Poor logs in the month. Invalid logs are excluded.
            </p>
            {r.repeat_problem_spots.length ? (
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {r.repeat_problem_spots.map((s, i) => (
                  <motion.div key={s.site_id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} className="rounded-xl border border-poor/30 bg-poor-bg p-3">
                    <p className="font-semibold">
                      <span className="font-mono text-xs">{s.site_id}</span> {s.site_name}
                    </p>
                    <p className="text-sm text-muted">
                      {s.complaints_raised} complaints · {s.poor} Poor logs · avg {s.avg_score ?? "—"}
                    </p>
                  </motion.div>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-sm text-good">No repeat problem spots this month.</p>
            )}
          </section>

          <section className="glass mt-3 overflow-hidden rounded-2xl">
            <h2 className="p-5 pb-3 font-semibold">Per-site summary</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-sm">
                <thead className="text-muted">
                  <tr className="border-y border-border">
                    {["Site", "Status", "Logs", "Avg", "Good", "Mod.", "Poor", "Raised", "Resolved", "Escalated", "Late", "Avg resolution"].map((h) => (
                      <th key={h} scope="col" className="px-3 py-2.5 text-left font-semibold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {r.sites.map((s) => (
                    <tr key={s.site_id} className="border-b border-border/60">
                      <td className="px-3 py-2.5">
                        <span className="font-mono text-xs text-primary">{s.site_id}</span> {s.site_name}
                        {s.repeat_problem_spot && <span className="ml-2 rounded-full bg-poor-bg px-2 py-0.5 text-xs font-semibold text-poor">Repeat</span>}
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusBadge status={s.current_status} size="sm" />
                      </td>
                      <td className="px-3 py-2.5 tabular-nums">{s.logs}</td>
                      <td className="px-3 py-2.5 tabular-nums">{s.avg_score ?? "—"}</td>
                      <td className="px-3 py-2.5 tabular-nums">{s.good}</td>
                      <td className="px-3 py-2.5 tabular-nums">{s.moderate}</td>
                      <td className="px-3 py-2.5 tabular-nums">{s.poor}</td>
                      <td className="px-3 py-2.5 tabular-nums">{s.complaints_raised}</td>
                      <td className="px-3 py-2.5 tabular-nums">{s.complaints_resolved}</td>
                      <td className="px-3 py-2.5 tabular-nums">{s.escalations}</td>
                      <td className="px-3 py-2.5 tabular-nums">{s.resolved_late}</td>
                      <td className="px-3 py-2.5">{formatHours(s.avg_resolution_hours)}</td>
                    </tr>
                  ))}
                  {!r.sites.length && (
                    <tr>
                      <td colSpan={12} className="py-10 text-center text-muted">
                        No activity this month.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="p-4 text-xs text-muted">This report covers sites and delays only; it does not rank individual staff.</p>
          </section>
        </>
      )}
    </PageTransition>
  );
}

function Stat({ label, value, text, decimals = 0, suffix, hint, children }: { label: string; value?: number | null; text?: string; decimals?: number; suffix?: string; hint?: string; children?: ReactNode }) {
  return (
    <StaggerItem>
      <div className="glass h-full rounded-2xl p-4">
        <p className="text-sm text-muted">{label}</p>
        <p className="mt-1 font-display text-2xl font-bold sm:text-3xl">
          {text ?? <CountUp value={value} decimals={decimals} suffix={suffix} />}
          {children}
        </p>
        {hint && <p className="text-xs text-subtle">{hint}</p>}
      </div>
    </StaggerItem>
  );
}
