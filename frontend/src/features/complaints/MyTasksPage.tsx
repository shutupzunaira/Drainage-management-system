/** Staff "My Tasks": swipeable cards, live countdown rings, Start / Resolve with after-photo. */
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion, useMotionValue, useTransform } from "motion/react";
import { CheckCircle2, ChevronsRight, Hammer, MapPin, Play, RotateCcw, ShieldAlert, Wrench } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { CountdownRing } from "@/components/CountdownRing";
import { PageTransition } from "@/components/motion";
import { PhotoThumb } from "@/components/PhotoViewer";
import { ComplaintPill } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Card, EmptyState, Field, PageHeader, Skeleton, Textarea } from "@/components/ui/primitives";
import { PhotoCapture, type CapturedPhoto } from "@/features/logs/PhotoCapture";
import { api } from "@/lib/api";
import { qk } from "@/lib/queryClient";
import type { Complaint, ComplaintEvent } from "@/lib/types";
import { cn, timeAgo, vibrate } from "@/lib/utils";
import { useComplaintTransition } from "./api";

const KEY = qk.complaints({ mine: true });

export default function MyTasksPage() {
  const list = useQuery({ queryKey: KEY, queryFn: () => api<{ items: Complaint[] }>("/complaints", { query: { mine: true } }), refetchInterval: 60_000 });
  const mutation = useComplaintTransition(KEY);
  const [resolving, setResolving] = useState<Complaint | null>(null);

  const all = list.data?.items ?? [];
  const active = all.filter((c) => ["Assigned", "In Progress", "Reopened", "Escalated"].includes(c.status)).sort((a, b) => a.due_at.localeCompare(b.due_at));
  const done = all.filter((c) => ["Resolved", "Closed"].includes(c.status)).slice(0, 10);

  const act = (c: Complaint, event: ComplaintEvent) => {
    if (event === "resolve") return setResolving(c);
    vibrate(20);
    mutation.mutate({ id: c.complaint_id, event });
  };

  return (
    <PageTransition>
      <PageHeader eyebrow="Maintenance" title="My tasks" description={`${active.length} active · swipe a card right to do its next step`} />
      {list.isPending ? (
        <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-44 rounded-3xl" />)}</div>
      ) : !active.length ? (
        <Card>
          <EmptyState icon={<Wrench />} title="All clear!" description="No tasks assigned to you right now. New assignments arrive by email and in the bell." />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <AnimatePresence initial>
            {active.map((c, i) => (
              <motion.div
                key={c.complaint_id}
                layout
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: 120 }}
                transition={{ type: "spring", stiffness: 260, damping: 26, delay: Math.min(i, 8) * 0.06 }}
              >
                <TaskCard c={c} onAct={act} busy={mutation.isPending && mutation.variables?.id === c.complaint_id} />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {done.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg font-semibold">Recently finished</h2>
          <ul className="space-y-2">
            {done.map((c) => (
              <li key={c.complaint_id} className="glass flex items-center justify-between gap-3 rounded-2xl px-4 py-3">
                <span>
                  <span className="font-semibold">#{c.complaint_id}</span> <span className="text-muted">{c.site_id} · {c.site?.site_name}</span>
                </span>
                <ComplaintPill status={c.status} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <ResolveSheet
        complaint={resolving}
        onClose={() => setResolving(null)}
        onSubmit={(photo, remarks) => {
          if (!resolving) return;
          mutation.mutate({ id: resolving.complaint_id, event: "resolve", after_photo: photo.blob, remarks });
          setResolving(null);
        }}
      />
    </PageTransition>
  );
}

function primaryAction(c: Complaint): { event: ComplaintEvent; label: string; icon: typeof Play } | null {
  if (c.status === "Assigned") return { event: "start", label: "Start work", icon: Play };
  if (c.status === "In Progress") return { event: "resolve", label: "Mark resolved", icon: CheckCircle2 };
  if (c.status === "Reopened") return { event: "restart", label: "Restart work", icon: RotateCcw };
  return null;
}

function TaskCard({ c, onAct, busy }: { c: Complaint; onAct: (c: Complaint, e: ComplaintEvent) => void; busy: boolean }) {
  const action = primaryAction(c);
  const x = useMotionValue(0);
  const hint = useTransform(x, [0, 140], [0, 1]);
  const bg = useTransform(x, [0, 140], ["rgb(34 211 238 / 0)", "rgb(34 211 238 / 0.25)"]);

  return (
    <div className="relative overflow-hidden rounded-3xl">
      {action && (
        <motion.div className="absolute inset-0 flex items-center gap-2 rounded-3xl pl-6 font-semibold text-primary" style={{ background: bg, opacity: hint }}>
          <ChevronsRight className="size-6" /> {action.label}
        </motion.div>
      )}
      <motion.article
        drag={action ? "x" : false}
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: 0, right: 0.6 }}
        style={{ x }}
        onDragEnd={(_, info) => {
          if (action && info.offset.x > 120) onAct(c, action.event);
        }}
        className={cn("glass relative rounded-3xl p-4 sm:p-5", c.status === "Escalated" && "ring-2 ring-moderate/60")}
      >
        <div className="flex gap-4">
          <CountdownRing createdAt={c.created_at} dueAt={c.due_at} size={76} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="font-display text-lg font-bold">#{c.complaint_id}</span>
              <ComplaintPill status={c.status} animate />
            </div>
            <p className="truncate font-semibold">{c.site?.site_name}</p>
            <p className="flex items-center gap-1 truncate text-sm text-muted">
              <MapPin className="size-3.5 shrink-0" />
              {c.site_id} · {c.site?.location}
            </p>
            <p className="mt-0.5 text-xs text-subtle">Raised {timeAgo(c.created_at)}</p>
          </div>
          <PhotoThumb src={c.before_photo_path} alt={`Reported photo for ${c.site_id}`} id={`task-${c.complaint_id}`} className="hidden size-20 shrink-0 sm:block" />
        </div>
        {c.remarks && c.status === "Reopened" && <p className="mt-3 rounded-xl bg-poor-bg px-3 py-2 text-sm text-poor">In-charge: “{c.remarks}”</p>}
        <div className="mt-4 flex gap-2">
          {action ? (
            <Button size="lg" className="flex-1" variant={action.event === "resolve" ? "success" : "primary"} loading={busy} onClick={() => onAct(c, action.event)}>
              <action.icon /> {action.label}
            </Button>
          ) : (
            <p className="flex flex-1 items-center gap-2 rounded-2xl bg-moderate-bg px-4 py-3 text-sm font-medium text-moderate">
              <ShieldAlert className="size-5 shrink-0" /> Escalated — waiting for the in-charge to reassign.
            </p>
          )}
          <Button size="lg" variant="secondary" asChild>
            <Link to={`/sites/${c.site_id}`} aria-label="Site history">
              <Hammer />
            </Link>
          </Button>
        </div>
      </motion.article>
    </div>
  );
}

function ResolveSheet({ complaint, onClose, onSubmit }: { complaint: Complaint | null; onClose: () => void; onSubmit: (p: CapturedPhoto, remarks: string) => void }) {
  const [photo, setPhoto] = useState<CapturedPhoto | null>(null);
  const [remarks, setRemarks] = useState("");
  const [errors, setErrors] = useState<{ photo?: string; remarks?: string }>({});
  const reset = () => {
    setPhoto(null);
    setRemarks("");
    setErrors({});
  };
  return (
    <Dialog
      open={!!complaint}
      onOpenChange={(o) => {
        if (!o) {
          reset();
          onClose();
        }
      }}
      variant="sheet"
      title={`Resolve #${complaint?.complaint_id}`}
      description="An after-photo and a short note are required."
      footer={
        <Button
          size="lg"
          variant="success"
          className="w-full"
          onClick={() => {
            const errs = { photo: photo ? undefined : "Add an after-photo.", remarks: remarks.trim() ? undefined : "Describe what you fixed." };
            setErrors(errs);
            if (errs.photo || errs.remarks) {
              vibrate([60, 40, 60]);
              return;
            }
            onSubmit(photo!, remarks.trim());
            reset();
          }}
        >
          <CheckCircle2 /> Submit as resolved
        </Button>
      }
    >
      <div className="space-y-4">
        <Field label="After-photo" htmlFor="photo-input" error={errors.photo}>
          <PhotoCapture value={photo} error={errors.photo} onChange={(p, err) => { setPhoto(p); setErrors((e) => ({ ...e, photo: err })); }} />
        </Field>
        <Field label="What did you do?" htmlFor="resolve-remarks" error={errors.remarks}>
          <Textarea id="resolve-remarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} maxLength={1000} placeholder="e.g. Cleared the blockage and removed 2 bags of plastic." aria-invalid={!!errors.remarks} />
        </Field>
      </div>
    </Dialog>
  );
}
