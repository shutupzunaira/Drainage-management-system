/** Site history: staggered timeline, score sparkline, photo lightbox, admin moderation. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { ArrowLeft, Ban, ClipboardList, ImageOff, MapPinOff, RotateCcw, ScanLine } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { useAuth } from "@/app/providers";
import { PageTransition } from "@/components/motion";
import { PhotoThumb } from "@/components/PhotoViewer";
import { SiteTypeTile } from "@/components/SiteTypeIcon";
import { Sparkline } from "@/components/Sparkline";
import { ComplaintPill, StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Badge, Card, CardHeader, EmptyState, Input, PageSkeleton } from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api";
import { qk } from "@/lib/queryClient";
import { computeHealthScore } from "@/lib/score";
import type { Complaint, HealthLog, Site } from "@/lib/types";
import { cn, formatDateTime, timeAgo } from "@/lib/utils";

interface History {
  site: Site;
  logs: HealthLog[];
  complaints: Complaint[];
}

export default function SiteHistoryPage() {
  const { siteId = "" } = useParams();
  const id = siteId.toUpperCase();
  const { user } = useAuth();
  const isAdmin = user?.role === "Admin";
  const navigate = useNavigate();
  const q = useQuery({ queryKey: qk.siteHistory(id), queryFn: () => api<History>(`/sites/${id}/logs`, { query: { limit: 100 } }) });

  if (q.isPending) return <PageSkeleton />;
  if (q.isError) {
    return (
      <Card className="mx-auto max-w-lg">
        <EmptyState
          icon={<MapPinOff />}
          title={(q.error as ApiError).status === 404 ? "Site not found" : "Couldn't load history"}
          description={(q.error as Error).message}
          action={<Button onClick={() => navigate(-1)}>Go back</Button>}
        />
      </Card>
    );
  }
  const { site, logs, complaints } = q.data;
  const valid = logs.filter((l) => l.is_valid);
  const scores = [...valid].reverse().map((l) => l.health_score);
  const avg = valid.length ? valid.reduce((s, l) => s + l.health_score, 0) / valid.length : null;

  return (
    <PageTransition>
      <button onClick={() => navigate(-1)} className="mb-3 flex items-center gap-1 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" /> Back
      </button>
      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-4">
          <SiteTypeTile type={site.site_type} />
          <div className="min-w-0 flex-1">
            <p className="font-mono text-xs font-semibold text-primary">{site.site_id}</p>
            <h1 className="text-2xl font-bold">{site.site_name}</h1>
            <p className="text-sm text-muted">
              {site.site_type} · {site.location}
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <StatusBadge status={site.current_status} size="lg" pulse />
            {site.needs_log && <Badge tone="moderate">Needs a log</Badge>}
          </div>
        </div>
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Score trend</p>
            <Sparkline values={scores.slice(-30)} width={520} height={72} className="mt-1 h-[72px] w-full" />
          </div>
          <div className="flex gap-6 text-sm">
            <div>
              <p className="text-muted">Logs</p>
              <p className="font-display text-2xl font-bold">{valid.length}</p>
            </div>
            <div>
              <p className="text-muted">Average</p>
              <p className="font-display text-2xl font-bold">{avg === null ? "—" : avg.toFixed(1)}</p>
            </div>
            <div>
              <p className="text-muted">Last log</p>
              <p className="font-display text-2xl font-bold">{timeAgo(site.last_log_at)}</p>
            </div>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button asChild>
            <Link to={`/log/${site.site_id}`}>
              <ScanLine /> Log this site
            </Link>
          </Button>
          {site.open_complaint && isAdmin && (
            <Button asChild variant="secondary">
              <Link to={`/complaints?c=${site.open_complaint.complaint_id}`}>
                <ClipboardList /> Open complaint #{site.open_complaint.complaint_id}
              </Link>
            </Button>
          )}
        </div>
      </Card>

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader title="Timeline" description={isAdmin ? "Invalid logs are shown faded (admins only)." : undefined} />
          <div className="p-5">
            {!logs.length ? (
              <EmptyState icon={<ScanLine />} title="No logs yet" description="Be the first to log this site." />
            ) : (
              <ol className="relative space-y-4 border-l-2 border-border pl-6">
                {logs.map((log, i) => (
                  <TimelineItem key={log.log_id} log={log} index={i} isAdmin={isAdmin} siteId={site.site_id} />
                ))}
              </ol>
            )}
          </div>
        </Card>
        <Card>
          <CardHeader title="Complaints" description="Most recent first" />
          <ul className="space-y-2 p-4">
            {!complaints.length && <li className="py-6 text-center text-sm text-muted">No complaints for this site.</li>}
            {complaints.map((c) => (
              <li key={c.complaint_id} className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-3 py-2.5">
                <div>
                  <p className="font-semibold">#{c.complaint_id}</p>
                  <p className="text-xs text-muted">Raised {timeAgo(c.created_at)}</p>
                </div>
                <ComplaintPill status={c.status} />
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </PageTransition>
  );
}

function TimelineItem({ log, index, isAdmin, siteId }: { log: HealthLog; index: number; isAdmin: boolean; siteId: string }) {
  const client = useQueryClient();
  const [reasonOpen, setReasonOpen] = useState(false);
  const [reason, setReason] = useState("");
  const { deductions } = computeHealthScore(log);
  const refresh = () => {
    client.invalidateQueries({ queryKey: qk.siteHistory(siteId) });
    client.invalidateQueries({ queryKey: ["sites"] });
  };
  const validity = useMutation({
    mutationFn: (body: { is_valid: boolean; reason?: string }) => api(`/logs/${log.log_id}/validity`, { method: "PATCH", json: body }),
    onSuccess: (_d, v) => {
      toast.success(v.is_valid ? "Log restored" : "Log marked invalid — excluded from scores and reports");
      setReasonOpen(false);
      refresh();
    },
    onError: (e) => toast.error((e as Error).message),
  });
  const removePhoto = useMutation({
    mutationFn: () => api(`/logs/${log.log_id}/photo`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Photo removed");
      refresh();
    },
    onError: (e) => toast.error((e as Error).message),
  });
  const dot = { Good: "bg-good", Moderate: "bg-moderate", Poor: "bg-poor" }[log.status];

  return (
    <motion.li
      initial={{ opacity: 0, x: -16 }}
      animate={{ opacity: log.is_valid ? 1 : 0.55, x: 0 }}
      transition={{ delay: Math.min(index, 12) * 0.05, type: "spring", stiffness: 260, damping: 26 }}
      className="relative"
    >
      <span className={cn("absolute -left-[33px] top-1.5 size-4 rounded-full ring-4 ring-[var(--bg)]", dot)} aria-hidden />
      <div className="flex gap-3">
        <PhotoThumb src={log.photo_path} alt={`Site ${siteId} on ${formatDateTime(log.date_time)}`} id={`hist-${log.log_id}`} className="size-20 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={log.status} size="sm" />
            <span className="font-display font-bold">{log.health_score}/10</span>
            {!log.is_valid && <Badge tone="neutral">Invalid</Badge>}
            {log.complaint_id && <Badge tone="poor">Complaint #{log.complaint_id}</Badge>}
          </div>
          <p className="mt-1 text-xs text-muted">
            {formatDateTime(log.date_time)}
            {log.user && <> · {log.user.name}</>} · pH {log.ph_value.toFixed(1)} · {log.turbidity}
          </p>
          {deductions.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {deductions.map((d) => (
                <span key={d.key} className="rounded-md bg-poor-bg px-1.5 py-0.5 text-[11px] font-medium text-poor">
                  {d.label}
                </span>
              ))}
            </div>
          )}
          {log.remarks && <p className="mt-1.5 text-sm">“{log.remarks}”</p>}
          {isAdmin && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {log.is_valid ? (
                <Button size="sm" variant="ghost" onClick={() => setReasonOpen(true)}>
                  <Ban /> Mark invalid
                </Button>
              ) : (
                <Button size="sm" variant="ghost" loading={validity.isPending} onClick={() => validity.mutate({ is_valid: true })}>
                  <RotateCcw /> Restore
                </Button>
              )}
              {log.photo_path && (
                <Button size="sm" variant="ghost" loading={removePhoto.isPending} onClick={() => removePhoto.mutate()}>
                  <ImageOff /> Remove photo
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
      <Dialog
        open={reasonOpen}
        onOpenChange={setReasonOpen}
        title="Mark this log invalid?"
        description="It will be excluded from scores, reports and repeat-problem counts. You can restore it later."
        footer={
          <>
            <Button variant="ghost" onClick={() => setReasonOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={validity.isPending} onClick={() => validity.mutate({ is_valid: false, reason: reason || undefined })}>
              Mark invalid
            </Button>
          </>
        }
      >
        <label className="text-sm font-medium" htmlFor={`reason-${log.log_id}`}>
          Reason (optional)
        </label>
        <Input id={`reason-${log.log_id}`} className="mt-1.5" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. duplicate, wrong site, test entry" />
      </Dialog>
    </motion.li>
  );
}
