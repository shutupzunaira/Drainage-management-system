/** Right-hand drawer: details, before/after compare slider, actions, animated history timeline. */
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { CalendarClock, History, MapPin, SearchX, UserRound } from "lucide-react";
import { Link } from "react-router";
import { CountdownRing } from "@/components/CountdownRing";
import { CompareSlider, PhotoThumb } from "@/components/PhotoViewer";
import { ComplaintPill, StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState, Skeleton } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { qk } from "@/lib/queryClient";
import type { Complaint, ComplaintEvent } from "@/lib/types";
import { formatDateTime, timeAgo } from "@/lib/utils";
import { TRANSITIONS } from "./api";

export function ComplaintDrawer({
  id,
  onClose,
  onAction,
}: {
  id: number | null;
  onClose: () => void;
  onAction: (c: Complaint, event: ComplaintEvent) => void;
}) {
  const q = useQuery({
    queryKey: qk.complaint(id ?? 0),
    queryFn: () => api<Complaint>(`/complaints/${id}`),
    enabled: id !== null,
    retry: false,
  });
  const c = q.data;
  const open = id !== null;
  const active = c && !["Resolved", "Closed"].includes(c.status);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      variant="drawer"
      title={
        <span className="flex items-center gap-3">
          Complaint #{id} {c && <ComplaintPill status={c.status} animate />}
        </span>
      }
      description={c ? `${c.site_id} · ${c.site?.site_name}` : undefined}
    >
      {q.isError ? (
        <EmptyState
          icon={<SearchX />}
          title="Complaint not found"
          description={(q.error as Error).message}
          action={<Button onClick={onClose}>Back to board</Button>}
        />
      ) : q.isPending || !c ? (
        <div className="space-y-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-64" />
          <Skeleton className="h-40" />
        </div>
      ) : (
        <div className="space-y-6 pb-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <Info icon={<MapPin />} label="Site">
                <Link to={`/sites/${c.site_id}`} className="font-semibold text-primary hover:underline">
                  {c.site_id}
                </Link>{" "}
                <StatusBadge status={c.site?.current_status} size="sm" />
              </Info>
              <Info icon={<UserRound />} label="Assigned to">
                {c.assignee?.name ?? <span className="text-muted">Unassigned</span>}
              </Info>
              <Info icon={<CalendarClock />} label="Raised">
                {formatDateTime(c.created_at)}
              </Info>
              <Info icon={<CalendarClock />} label="Due">
                {formatDateTime(c.due_at)}
              </Info>
              {c.escalated_at && (
                <Info icon={<CalendarClock />} label="Escalated">
                  {formatDateTime(c.escalated_at)}
                </Info>
              )}
              {c.resolved_at && (
                <Info icon={<CalendarClock />} label="Resolved">
                  {formatDateTime(c.resolved_at)}
                </Info>
              )}
            </dl>
            {active && <CountdownRing createdAt={c.created_at} dueAt={c.due_at} size={88} />}
          </div>

          {c.allowed_events.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {c.allowed_events.map((e) => {
                const t = TRANSITIONS.find((x) => x.event === e)!;
                return (
                  <Button key={e} variant={e === "reject" ? "danger" : e === "verify" ? "success" : "primary"} onClick={() => onAction(c, e)}>
                    {t.label}
                  </Button>
                );
              })}
            </div>
          )}

          <section>
            <h3 className="mb-2 font-semibold">Before / after</h3>
            <CompareSlider before={c.before_photo_path} after={c.after_photo_path} />
            {c.remarks && <p className="mt-2 rounded-xl bg-surface-2 px-3 py-2 text-sm">“{c.remarks}”</p>}
          </section>

          {c.logs && c.logs.length > 0 && (
            <section>
              <h3 className="mb-2 font-semibold">Linked logs ({c.logs.length})</h3>
              <ul className="space-y-2">
                {c.logs.map((l) => (
                  <li key={l.log_id} className="flex items-center gap-3 rounded-xl bg-surface-2 p-2">
                    <PhotoThumb src={l.photo_path} alt={`Log ${l.log_id}`} id={`drawer-${l.log_id}`} className="size-12" />
                    <div className="flex-1 text-sm">
                      <p className="font-semibold">
                        Score {l.health_score}/10 · {l.user?.name ?? "Reporter"}
                      </p>
                      <p className="text-xs text-muted">{timeAgo(l.date_time)}</p>
                    </div>
                    <StatusBadge status={l.status} size="sm" />
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h3 className="mb-3 flex items-center gap-2 font-semibold">
              <History className="size-4" /> History
            </h3>
            <ol className="relative ml-2 space-y-4 border-l-2 border-border pl-5">
              {c.history?.map((h, i) => (
                <motion.li
                  key={h.id}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.07, type: "spring", stiffness: 260, damping: 24 }}
                  className="relative"
                >
                  <motion.span
                    className="absolute -left-[27px] top-1 size-3 rounded-full bg-primary ring-4 ring-[var(--surface-solid)]"
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ delay: i * 0.07 + 0.1 }}
                  />
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    {h.from_status && (
                      <>
                        <ComplaintPill status={h.from_status} />→
                      </>
                    )}
                    <ComplaintPill status={h.to_status} />
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {formatDateTime(h.changed_at)} · {h.changed_by_name}
                  </p>
                  {h.remarks && <p className="mt-1 text-sm">{h.remarks}</p>}
                </motion.li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </Dialog>
  );
}

function Info({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-surface-2 p-3">
      <dt className="flex items-center gap-1.5 text-xs text-muted [&_svg]:size-3.5">
        {icon}
        {label}
      </dt>
      <dd className="mt-1 flex flex-wrap items-center gap-1.5">{children}</dd>
    </div>
  );
}
