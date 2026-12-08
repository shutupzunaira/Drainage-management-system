/** Live countdown to due_at: green → amber → red as time runs out. */
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function CountdownRing({ createdAt, dueAt, size = 72, className }: { createdAt: string; dueAt: string; size?: number; className?: string }) {
  const now = useNow(15_000);
  const start = new Date(createdAt).getTime();
  const due = new Date(dueAt).getTime();
  const total = Math.max(1, due - start);
  const left = due - now;
  const fraction = Math.min(1, Math.max(0, left / total));
  const colour = left <= 0 ? "var(--poor)" : fraction > 0.5 ? "var(--good)" : fraction > 0.2 ? "var(--moderate)" : "var(--poor)";
  const stroke = 6;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;

  const hours = Math.floor(Math.abs(left) / 3_600_000);
  const minutes = Math.floor((Math.abs(left) % 3_600_000) / 60_000);
  const compact = size < 64;
  const label = compact
    ? left <= 0
      ? `-${hours}h`
      : hours >= 1
        ? `${hours}h`
        : `${minutes}m`
    : left <= 0
      ? `${hours}h over`
      : hours >= 1
        ? `${hours}h ${minutes}m`
        : `${minutes}m`;

  return (
    <div className={cn("relative shrink-0", className)} style={{ width: size, height: size }} role="timer" aria-label={left <= 0 ? `Overdue by ${hours} hours ${minutes} minutes` : `${hours} hours ${minutes} minutes left`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--surface-2)" strokeWidth={stroke} fill="none" />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colour}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={circ}
          initial={{ strokeDashoffset: circ }}
          animate={{ strokeDashoffset: circ * (1 - fraction) }}
          transition={{ type: "spring", stiffness: 60, damping: 18 }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <span className={cn("font-bold leading-tight tabular-nums", compact ? "text-[11px]" : "text-xs")} style={{ color: colour }}>
          {label}
          {!compact && <span className="block text-[9px] font-medium uppercase tracking-wider text-muted">{left <= 0 ? "late" : "left"}</span>}
        </span>
      </div>
    </div>
  );
}
