/** Student home: big breathing Scan button, contribution stats + streak badge, recent logs, sites needing a log. */
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Award, ChevronRight, Flame, MapPin, ScanLine, Sparkles, TriangleAlert } from "lucide-react";
import { Link } from "react-router";
import { useAuth } from "@/app/providers";
import { CountUp, PageTransition, Stagger, StaggerItem } from "@/components/motion";
import { PhotoThumb } from "@/components/PhotoViewer";
import { SiteTypeIcon } from "@/components/SiteTypeIcon";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, EmptyState, Skeleton } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { qk } from "@/lib/queryClient";
import type { MyLogs, Site } from "@/lib/types";
import { cn, timeAgo } from "@/lib/utils";

function badgeFor(total: number) {
  if (total >= 50) return { name: "Water Guardian", tone: "from-amber-300 to-orange-500" };
  if (total >= 20) return { name: "Drain Detective", tone: "from-cyan-300 to-teal-500" };
  if (total >= 5) return { name: "Ripple Maker", tone: "from-sky-300 to-indigo-500" };
  return { name: "First Drop", tone: "from-emerald-300 to-teal-500" };
}

export default function StudentHome() {
  const { user } = useAuth();
  const mine = useQuery({ queryKey: qk.myLogs, queryFn: () => api<MyLogs>("/logs/mine") });
  const sites = useQuery({ queryKey: qk.sites(), queryFn: () => api<{ items: Site[] }>("/sites") });
  const stats = mine.data?.stats;
  const needs = (sites.data?.items ?? []).filter((s) => s.needs_log).slice(0, 4);
  const badge = badgeFor(stats?.total ?? 0);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <PageTransition>
      <section className="relative overflow-hidden rounded-3xl p-6 sm:p-8 glass">
        <div className="absolute -right-16 -top-16 size-64 rounded-full bg-primary/20 blur-3xl" aria-hidden />
        <p className="text-sm font-medium text-muted">{greeting},</p>
        <h1 className="text-3xl font-bold sm:text-4xl">{user?.name.split(" ")[0]} 👋</h1>
        <p className="mt-2 max-w-md text-muted">Spotted a blocked drain or stagnant water? Scan the site's QR and log it in under a minute.</p>
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <Link
            to="/scan"
            className="inline-flex h-16 items-center gap-3 rounded-full bg-aqua-gradient px-7 text-lg font-bold text-[#03222b] animate-breathe active:scale-95"
          >
            <ScanLine className="size-7" /> Scan QR
          </Link>
          <Link to="/map" className="text-sm font-semibold text-primary hover:underline">
            or find a site on the map →
          </Link>
        </div>
      </section>

      <Stagger className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StaggerItem>
          <Stat label="Logs contributed" value={stats?.total} loading={mine.isPending} />
        </StaggerItem>
        <StaggerItem>
          <Card className="h-full p-4">
            <div className="flex items-center gap-2 text-sm text-muted">
              <Flame className={cn("size-4", (stats?.streak_days ?? 0) > 0 ? "text-orange-400" : "text-subtle")} /> Streak
            </div>
            <p className="mt-1 font-display text-3xl font-bold">
              <CountUp value={stats?.streak_days ?? (mine.isPending ? null : 0)} />
              <span className="ml-1 text-base font-medium text-muted">days</span>
            </p>
          </Card>
        </StaggerItem>
        <StaggerItem>
          <Stat label="Sites covered" value={stats?.sites} loading={mine.isPending} />
        </StaggerItem>
        <StaggerItem>
          <Card className="h-full p-4">
            <div className="flex items-center gap-2 text-sm text-muted">
              <Award className="size-4 text-primary" /> Badge
            </div>
            <motion.p
              className={cn("mt-1.5 inline-block rounded-full bg-gradient-to-r px-3 py-1 text-sm font-bold text-[#04111f]", badge.tone)}
              initial={{ scale: 0.6, rotate: -8 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 14, delay: 0.3 }}
            >
              <Sparkles className="mr-1 inline size-3.5" />
              {badge.name}
            </motion.p>
            <p className="mt-1 text-xs text-muted">For Eco Club / NSS records</p>
          </Card>
        </StaggerItem>
      </Stagger>

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader title="My recent logs" description="Your last 30 submissions" />
          <div className="p-3">
            {mine.isPending ? (
              <div className="space-y-2 p-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>
            ) : !mine.data?.items.length ? (
              <EmptyState
                icon={<ScanLine />}
                title="No logs yet"
                description="Your first scan earns the “First Drop” badge."
                action={
                  <Button asChild>
                    <Link to="/scan">Scan your first site</Link>
                  </Button>
                }
              />
            ) : (
              <Stagger as="ul" className="space-y-1">
                {mine.data.items.map((log) => (
                  <motion.li key={log.log_id} variants={{ hidden: { opacity: 0, x: -10 }, show: { opacity: 1, x: 0 } }}>
                    <Link to={`/sites/${log.site_id}`} className="flex items-center gap-3 rounded-xl p-2.5 hover:bg-surface-2">
                      <PhotoThumb src={log.photo_path} alt={`Photo of ${log.site_id}`} id={`home-${log.log_id}`} className="size-12 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">
                          {log.site_id} <span className="font-normal text-muted">· score {log.health_score}/10</span>
                        </p>
                        <p className="text-xs text-muted">
                          {timeAgo(log.date_time)}
                          {!log.is_valid && <span className="ml-2 text-moderate">· marked invalid</span>}
                        </p>
                      </div>
                      <StatusBadge status={log.status} size="sm" />
                    </Link>
                  </motion.li>
                ))}
              </Stagger>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Sites that need a log" description="No check-in for 7+ days" />
          <ul className="space-y-1 p-3">
            {sites.isPending && Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-14" />)}
            {!sites.isPending && !needs.length && <li className="px-2 py-6 text-center text-sm text-muted">Every site was logged this week. 🎉</li>}
            {needs.map((s) => (
              <li key={s.site_id}>
                <Link to={`/log/${s.site_id}`} className="flex items-center gap-3 rounded-xl p-2.5 hover:bg-surface-2">
                  <span className="relative grid size-10 place-items-center rounded-xl bg-moderate-bg text-moderate">
                    <SiteTypeIcon type={s.site_type} />
                    <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-moderate">
                      <span className="absolute inset-0 rounded-full bg-moderate animate-pulse-ring" />
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{s.site_name}</span>
                    <span className="flex items-center gap-1 truncate text-xs text-muted">
                      <MapPin className="size-3" /> {s.location}
                    </span>
                  </span>
                  <ChevronRight className="size-4 text-subtle" />
                </Link>
              </li>
            ))}
          </ul>
          {(stats?.poor_reports ?? 0) > 0 && (
            <p className="mx-5 mb-5 flex items-center gap-2 rounded-xl bg-poor-bg px-3 py-2 text-sm text-poor">
              <TriangleAlert className="size-4" /> You've flagged {stats?.poor_reports} Poor site{stats?.poor_reports === 1 ? "" : "s"}. Thank you!
            </p>
          )}
        </Card>
      </div>
    </PageTransition>
  );
}

function Stat({ label, value, loading }: { label: string; value: number | undefined; loading: boolean }) {
  return (
    <Card className="h-full p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 font-display text-3xl font-bold">{loading ? <Skeleton className="h-9 w-14" /> : <CountUp value={value ?? 0} />}</p>
    </Card>
  );
}
