/** /log/:siteId — the < 60-second phone form. */
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { Bug, Clock, Droplet, MapPinOff, Palette, Send, Trash2, Waves, Wind } from "lucide-react";
import { useMemo, useState } from "react";
import { Controller, useForm, useWatch, type FieldErrors } from "react-hook-form";
import { Link, useLocation, useParams } from "react-router";
import { toast } from "sonner";
import { LiquidGauge } from "@/components/LiquidGauge";
import { PageTransition } from "@/components/motion";
import { SiteTypeTile } from "@/components/SiteTypeIcon";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, Field, Skeleton, Textarea } from "@/components/ui/primitives";
import { api, ApiError, uploadForm } from "@/lib/api";
import { enqueueLog } from "@/lib/offlineQueue";
import { qk } from "@/lib/queryClient";
import { logFormSchema, type LogFormValues } from "@/lib/schemas";
import { computeHealthScore, DEDUCTIONS } from "@/lib/score";
import type { Site, SubmitLogResponse } from "@/lib/types";
import { cn, timeAgo, vibrate } from "@/lib/utils";
import { ChecklistCard } from "./ChecklistCard";
import { LogSuccess } from "./LogSuccess";
import { PhSlider } from "./PhSlider";
import { PhotoCapture, type CapturedPhoto } from "./PhotoCapture";
import { TurbidityPicker } from "./TurbidityPicker";

const CHECKS = [
  { key: "blockage", label: "Blocked / not flowing", question: "Is the drain blocked or the water not flowing?", icon: Waves },
  { key: "larvae", label: "Mosquito larvae", question: "Are mosquito larvae visible?", icon: Bug },
  { key: "stagnation", label: "Standing > 1 day", question: "Has water been standing for more than a day?", icon: Clock },
  { key: "smell", label: "Bad smell", question: "Is there a bad smell?", icon: Wind },
  { key: "floating_waste", label: "Plastic / garbage", question: "Is there plastic or garbage in the water?", icon: Trash2 },
  { key: "colour_abnormal", label: "Dark / odd colour", question: "Is the water dark or an unusual colour?", icon: Palette },
] as const;

type Phase = { kind: "form" } | { kind: "success"; result: SubmitLogResponse } | { kind: "offline" };

export default function LogFormPage() {
  const { siteId = "" } = useParams();
  const id = siteId.toUpperCase();
  const location = useLocation();
  const fromScan = (location.state as { fromScan?: boolean } | null)?.fromScan;
  const client = useQueryClient();

  const site = useQuery({
    queryKey: qk.site(id),
    queryFn: () => api<Site>(`/sites/${id}`),
    retry: (n, e) => (e as ApiError).status !== 404 && n < 2,
  });

  const [phase, setPhase] = useState<Phase>({ kind: "form" });
  const [progress, setProgress] = useState<number | null>(null);
  const [photo, setPhoto] = useState<CapturedPhoto | null>(null);

  const form = useForm<LogFormValues>({
    resolver: zodResolver(logFormSchema),
    defaultValues: {
      colour_abnormal: false,
      smell: false,
      floating_waste: false,
      blockage: false,
      stagnation: false,
      larvae: false,
      remarks: "",
    },
  });
  const { errors, isSubmitting, submitCount } = form.formState;
  const values = useWatch({ control: form.control });

  const preview = useMemo(
    () =>
      computeHealthScore({
        blockage: !!values.blockage,
        larvae: !!values.larvae,
        stagnation: !!values.stagnation,
        smell: !!values.smell,
        floating_waste: !!values.floating_waste,
        colour_abnormal: !!values.colour_abnormal,
        ph_value: values.ph_value ?? 7,
        turbidity: values.turbidity ?? "Clear",
      }),
    [values],
  );

  const toFields = (v: LogFormValues) => ({
    colour_abnormal: String(v.colour_abnormal),
    smell: String(v.smell),
    floating_waste: String(v.floating_waste),
    blockage: String(v.blockage),
    stagnation: String(v.stagnation),
    larvae: String(v.larvae),
    ph_value: v.ph_value.toFixed(1),
    turbidity: v.turbidity,
    remarks: v.remarks ?? "",
  });

  const saveOffline = async (v: LogFormValues) => {
    await enqueueLog({
      site_id: id,
      site_name: site.data?.site_name ?? id,
      fields: toFields(v),
      photo: v.photo,
      photo_name: photo?.name ?? "site.jpg",
      observed_at: new Date().toISOString(),
    });
    vibrate([20, 40, 20]);
    setPhase({ kind: "offline" });
  };

  const submit = async (v: LogFormValues) => {
    if (!navigator.onLine) return saveOffline(v);
    const fd = new FormData();
    for (const [k, val] of Object.entries(toFields(v))) fd.append(k, val);
    fd.append("site_id", id);
    fd.append("photo", v.photo, photo?.name ?? "site.jpg");
    setProgress(0);
    try {
      const result = await uploadForm<SubmitLogResponse>("/logs", fd, setProgress);
      vibrate([30, 50, 30]);
      setPhase({ kind: "success", result });
      client.invalidateQueries({ queryKey: qk.myLogs });
      client.invalidateQueries({ queryKey: ["sites"] });
      client.invalidateQueries({ queryKey: qk.site(id) });
      client.invalidateQueries({ queryKey: qk.siteHistory(id) });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      const e = err as ApiError;
      if (e.isNetwork) {
        await saveOffline(v);
        return;
      }
      if (e.status === 422 && e.errors) {
        for (const [k, msg] of Object.entries(e.fieldErrors())) form.setError(k as keyof LogFormValues, { message: msg });
      }
      toast.error("Your log was not saved", {
        description: e.message,
        action: { label: "Retry", onClick: () => form.handleSubmit(submit, onInvalid)() },
        duration: 10_000,
      });
    } finally {
      setProgress(null);
    }
  };

  const onInvalid = (errs: FieldErrors<LogFormValues>) => {
    vibrate([60, 40, 60]);
    const first = ["ph_value", "turbidity", "photo", "original_size", "remarks"].find((k) => k in errs);
    const target = first === "original_size" ? "photo" : first;
    document.getElementById(`section-${target}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  if (site.isPending) return <LogSkeleton />;
  if (site.isError) {
    const notFound = (site.error as ApiError).status === 404;
    return (
      <PageTransition>
        <Card className="mx-auto max-w-lg">
          <EmptyState
            icon={
              <motion.span animate={{ rotate: [0, -10, 10, -6, 0] }} transition={{ duration: 0.8, delay: 0.2 }}>
                <MapPinOff />
              </motion.span>
            }
            title={notFound ? "Invalid site" : "Couldn't load this site"}
            description={
              notFound
                ? `"${id}" doesn't match an active site. The QR may be old or the site was retired. Nothing was saved.`
                : (site.error as Error).message
            }
            action={
              <div className="flex gap-2">
                <Button asChild>
                  <Link to="/scan">Scan again</Link>
                </Button>
                {!notFound && (
                  <Button variant="secondary" onClick={() => site.refetch()}>
                    Retry
                  </Button>
                )}
              </div>
            }
          />
        </Card>
      </PageTransition>
    );
  }

  const s = site.data;
  if (phase.kind !== "form") {
    return (
      <PageTransition className="py-4">
        <LogSuccess result={phase.kind === "success" ? phase.result : null} offline={phase.kind === "offline"} siteId={s.site_id} siteName={s.site_name} />
      </PageTransition>
    );
  }

  return (
    <PageTransition className="mx-auto max-w-5xl">
      <form onSubmit={form.handleSubmit(submit, onInvalid)} noValidate>
        {/* Site header (morph target from the scanner) */}
        <motion.div
          layoutId={fromScan ? "scan-morph" : undefined}
          initial={fromScan ? { borderRadius: 999, scale: 0.6, opacity: 0 } : false}
          animate={{ borderRadius: 24, scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 240, damping: 26 }}
          className="glass mb-5 flex items-center gap-4 rounded-3xl p-4"
        >
          <SiteTypeTile type={s.site_type} />
          <div className="min-w-0 flex-1">
            <p className="font-mono text-xs font-semibold text-primary">{s.site_id}</p>
            <h1 className="truncate text-xl font-bold">{s.site_name}</h1>
            <p className="truncate text-sm text-muted">
              {s.site_type} · {s.location}
            </p>
          </div>
          <div className="hidden shrink-0 flex-col items-end gap-1 sm:flex">
            <StatusBadge status={s.current_status} />
            <span className="text-xs text-muted">Last log {timeAgo(s.last_log_at)}</span>
          </div>
        </motion.div>
        <div className="mb-4 flex items-center justify-between gap-2 sm:hidden">
          <StatusBadge status={s.current_status} size="sm" />
          <span className="text-xs text-muted">Last log {timeAgo(s.last_log_at)}</span>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_320px]">
          <div className="space-y-5">
            <Card className="p-4 sm:p-5">
              <h2 className="text-lg font-bold">What do you see?</h2>
              <p className="mb-4 text-sm text-muted">Tap a card if the problem is present.</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {CHECKS.map((c) => (
                  <Controller
                    key={c.key}
                    control={form.control}
                    name={c.key}
                    render={({ field }) => (
                      <ChecklistCard
                        id={`check-${c.key}`}
                        label={c.label}
                        question={c.question}
                        icon={c.icon}
                        points={DEDUCTIONS.find((d) => d.key === c.key)!.points}
                        checked={!!field.value}
                        onChange={field.onChange}
                      />
                    )}
                  />
                ))}
              </div>
            </Card>

            <Card className="p-4 sm:p-5" id="section-ph_value">
              <Field label={<span className="text-lg font-bold">Water pH</span>} htmlFor="ph-input" error={errors.ph_value?.message}>
                <Controller
                  control={form.control}
                  name="ph_value"
                  render={({ field }) => <PhSlider value={field.value} onChange={field.onChange} invalid={!!errors.ph_value} />}
                />
              </Field>
            </Card>

            <Card className="p-4 sm:p-5" id="section-turbidity">
              <Field label={<span className="text-lg font-bold">How clear is the water?</span>} htmlFor="turbidity" error={errors.turbidity?.message}>
                <Controller
                  control={form.control}
                  name="turbidity"
                  render={({ field }) => <TurbidityPicker value={field.value} onChange={field.onChange} invalid={!!errors.turbidity} />}
                />
              </Field>
            </Card>

            <Card className="p-4 sm:p-5" id="section-photo">
              <Field
                label={<span className="text-lg font-bold">Photo</span>}
                htmlFor="photo-input"
                error={errors.photo?.message ?? errors.original_size?.message}
              >
                <PhotoCapture
                  value={photo}
                  error={errors.photo?.message ?? errors.original_size?.message}
                  onChange={(p, err) => {
                    setPhoto(p);
                    if (p) {
                      form.setValue("photo", p.blob, { shouldValidate: submitCount > 0 });
                      form.setValue("original_size", p.originalSize, { shouldValidate: submitCount > 0 });
                    } else {
                      form.resetField("photo");
                      form.resetField("original_size");
                      if (err) form.setError("photo", { message: err });
                    }
                  }}
                />
              </Field>
            </Card>

            <Card className="p-4 sm:p-5" id="section-remarks">
              <Field label={<span className="text-lg font-bold">Remarks <span className="text-sm font-normal text-muted">(optional)</span></span>} htmlFor="remarks" error={errors.remarks?.message}>
                <Textarea id="remarks" maxLength={500} placeholder="Anything maintenance should know?" {...form.register("remarks")} />
              </Field>
            </Card>
          </div>

          {/* Live score */}
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <Card className="p-5">
              <div className="flex items-center gap-4 lg:flex-col lg:text-center">
                <LiquidGauge score={preview.score} status={preview.status} size={148} />
                <div className="min-w-0 flex-1 lg:w-full">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Live preview</p>
                  <p className="text-sm text-muted">The server confirms the final score.</p>
                  <ul className="mt-2 space-y-1 text-left text-sm" aria-live="polite">
                    <AnimatePresence initial={false}>
                      {preview.deductions.map((d) => (
                        <motion.li
                          key={d.key}
                          layout
                          initial={{ opacity: 0, x: -12, height: 0 }}
                          animate={{ opacity: 1, x: 0, height: "auto" }}
                          exit={{ opacity: 0, x: 12, height: 0 }}
                          className="flex justify-between gap-2 overflow-hidden"
                        >
                          <span className="truncate">{d.label}</span>
                          <span className="shrink-0 font-bold text-poor">−{d.points}</span>
                        </motion.li>
                      ))}
                    </AnimatePresence>
                    {!preview.deductions.length && <li className="text-good">No problems ticked</li>}
                  </ul>
                </div>
              </div>
            </Card>
            <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-border bg-bg/85 p-3 backdrop-blur-xl lg:static lg:mt-4 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
              <div className="flex items-center gap-3">
                <MiniScore score={preview.score} status={preview.status} />
                <div className="flex-1">
                  <SubmitButton submitting={isSubmitting} progress={progress} status={preview.status} />
                </div>
              </div>
            </div>
          </aside>
        </div>
      </form>
    </PageTransition>
  );
}

/** Compact live score for the sticky mobile bar (the big gauge is further down on phones). */
function MiniScore({ score, status }: { score: number; status: string }) {
  const colour = status === "Good" ? "var(--good)" : status === "Moderate" ? "var(--moderate)" : "var(--poor)";
  const r = 22;
  const circ = 2 * Math.PI * r;
  return (
    <div className="relative size-14 shrink-0 lg:hidden" aria-hidden>
      <svg viewBox="0 0 52 52" className="size-full -rotate-90">
        <circle cx="26" cy="26" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="5" />
        <motion.circle
          cx="26"
          cy="26"
          r={r}
          fill="none"
          stroke={colour}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circ}
          animate={{ strokeDashoffset: circ * (1 - score / 10), stroke: colour }}
          transition={{ type: "spring", stiffness: 160, damping: 20 }}
        />
      </svg>
      <motion.span key={score} initial={{ scale: 1.3 }} animate={{ scale: 1 }} className="absolute inset-0 grid place-items-center font-display text-lg font-bold tabular-nums" style={{ color: colour }}>
        {score}
      </motion.span>
    </div>
  );
}

function SubmitButton({ submitting, progress, status }: { submitting: boolean; progress: number | null; status: string }) {
  const r = 11;
  const circ = 2 * Math.PI * r;
  return (
    <Button type="submit" size="lg" className={cn("w-full", status === "Poor" && "bg-none bg-[#e11d48] text-white")} disabled={submitting}>
      {progress !== null ? (
        <>
          <svg className="size-6 -rotate-90" viewBox="0 0 26 26" aria-hidden>
            <circle cx="13" cy="13" r={r} fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
            <motion.circle
              cx="13"
              cy="13"
              r={r}
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={circ}
              animate={{ strokeDashoffset: circ * (1 - progress) }}
            />
          </svg>
          {progress < 1 ? `Uploading ${Math.round(progress * 100)}%` : "Scoring…"}
        </>
      ) : (
        <>
          {status === "Poor" ? <Droplet /> : <Send />}
          {status === "Poor" ? "Submit — site is Poor" : "Submit log"}
        </>
      )}
    </Button>
  );
}

function LogSkeleton() {
  return (
    <div className="mx-auto max-w-5xl space-y-5" aria-busy="true" aria-label="Loading site">
      <Skeleton className="h-24 rounded-3xl" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <Skeleton className="h-80 rounded-2xl" />
          <Skeleton className="h-36 rounded-2xl" />
        </div>
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    </div>
  );
}
