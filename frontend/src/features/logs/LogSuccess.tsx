/** Success screen: droplet splash → check morph; complaint pill when the site is Poor. */
import { motion, useReducedMotion } from "motion/react";
import { CloudUpload, History, House, ScanLine } from "lucide-react";
import { Link } from "react-router";
import { ComplaintPill, StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import type { SubmitLogResponse } from "@/lib/types";

function SplashCheck({ colour }: { colour: string }) {
  const reduce = useReducedMotion();
  return (
    <div className="relative mx-auto size-40" aria-hidden>
      {!reduce &&
        Array.from({ length: 10 }).map((_, i) => {
          const angle = (i / 10) * Math.PI * 2;
          return (
            <motion.span
              key={i}
              className="absolute left-1/2 top-1/2 size-3 rounded-full"
              style={{ background: colour }}
              initial={{ x: -6, y: -6, scale: 0, opacity: 1 }}
              animate={{ x: Math.cos(angle) * 78 - 6, y: Math.sin(angle) * 78 - 6, scale: [0, 1.2, 0.4], opacity: [1, 1, 0] }}
              transition={{ duration: 0.9, delay: 0.35, ease: "easeOut" }}
            />
          );
        })}
      <motion.span
        className="absolute inset-4 rounded-full"
        style={{ background: colour }}
        initial={{ scale: 0 }}
        animate={{ scale: [0, 1.15, 1] }}
        transition={{ duration: 0.6, times: [0, 0.6, 1] }}
      />
      <motion.span
        className="absolute inset-0 rounded-full border-4"
        style={{ borderColor: colour }}
        initial={{ scale: 0.6, opacity: 0.8 }}
        animate={{ scale: 1.5, opacity: 0 }}
        transition={{ duration: 1.1, delay: 0.3 }}
      />
      <svg viewBox="0 0 52 52" className="absolute inset-4">
        {/* droplet morphs into a check */}
        <motion.path
          fill="none"
          stroke="#04111f"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ d: "M26 12 C26 12 16 24 16 30 a10 10 0 0 0 20 0 C36 24 26 12 26 12z", pathLength: 1 }}
          animate={{ d: "M15 27 L23 35 L37 19", pathLength: [1, 0, 1] }}
          transition={{ duration: 0.8, delay: 0.25 }}
        />
      </svg>
    </div>
  );
}

const COLOUR = { Good: "#34d399", Moderate: "#fbbf24", Poor: "#fb7185" };

export function LogSuccess({ result, offline, siteId, siteName }: { result: SubmitLogResponse | null; offline?: boolean; siteId: string; siteName: string }) {
  if (offline || !result) {
    return (
      <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="glass mx-auto max-w-lg rounded-3xl p-8 text-center">
        <motion.div
          className="mx-auto grid size-24 place-items-center rounded-full bg-moderate-bg text-moderate"
          animate={{ y: [0, -8, 0] }}
          transition={{ repeat: Infinity, duration: 2.2, ease: "easeInOut" }}
        >
          <CloudUpload className="size-11" />
        </motion.div>
        <h1 className="mt-5 text-2xl font-bold">Saved on your phone</h1>
        <p className="mt-2 text-muted">
          You're offline. Your log for <strong className="text-text">{siteId}</strong> will upload automatically when you're back online.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button asChild>
            <Link to="/scan">
              <ScanLine /> Log another site
            </Link>
          </Button>
          <Button asChild variant="secondary">
            <Link to="/home">
              <House /> Home
            </Link>
          </Button>
        </div>
      </motion.section>
    );
  }

  const { log, complaint, complaint_created, deductions } = result;
  return (
    <motion.section initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="glass mx-auto max-w-lg rounded-3xl p-6 text-center sm:p-8" aria-live="polite">
      <SplashCheck colour={COLOUR[log.status]} />
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}>
        <h1 className="mt-2 text-2xl font-bold">Log saved — thank you!</h1>
        <p className="mt-1 text-muted">
          {siteId} · {siteName}
        </p>
        <div className="mt-4 flex items-center justify-center gap-3">
          <span className="font-display text-4xl font-bold tabular-nums">
            {log.health_score}
            <span className="text-lg text-muted">/10</span>
          </span>
          <StatusBadge status={log.status} size="lg" />
        </div>
        {deductions.length > 0 && (
          <ul className="mx-auto mt-4 max-w-sm space-y-1 text-left text-sm">
            {deductions.map((d) => (
              <li key={d.key} className="flex justify-between rounded-lg bg-surface-2 px-3 py-1.5">
                <span>{d.label}</span>
                <span className="font-semibold text-poor">−{d.points}</span>
              </li>
            ))}
          </ul>
        )}
      </motion.div>

      {complaint && (
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ delay: 0.85, type: "spring", stiffness: 260, damping: 20 }}
          className="mt-6 rounded-2xl border border-poor/30 bg-poor-bg p-4 text-left"
        >
          <div className="flex items-center justify-between gap-3">
            <p className="font-semibold">
              {complaint_created ? `Complaint #${complaint.complaint_id} raised` : `Added to complaint #${complaint.complaint_id}`}
            </p>
            <ComplaintPill status={complaint.status} animate />
          </div>
          <p className="mt-1 text-sm text-muted">
            {complaint_created
              ? "Maintenance has been notified. It must be fixed within 48 hours or it escalates."
              : "This site already has an open complaint, so your log was linked to it as fresh evidence."}
          </p>
        </motion.div>
      )}

      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }} className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
        <Button asChild>
          <Link to="/scan">
            <ScanLine /> Log another site
          </Link>
        </Button>
        <Button asChild variant="secondary">
          <Link to={`/sites/${siteId}`}>
            <History /> Site history
          </Link>
        </Button>
      </motion.div>
    </motion.section>
  );
}
