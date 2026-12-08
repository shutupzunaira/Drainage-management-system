/**
 * Live health-score gauge: a circular "water level" that drains and changes colour
 * as problems are toggled. Wave motion uses transform only.
 */
import { animate, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import { useEffect, useState } from "react";
import type { Status } from "@/lib/types";
import { cn } from "@/lib/utils";

const COLOURS: Record<Status, [string, string]> = {
  Good: ["#34d399", "#059669"],
  Moderate: ["#fcd34d", "#d97706"],
  Poor: ["#fb7185", "#e11d48"],
};

export function LiquidGauge({ score, status, size = 168, className }: { score: number; status: Status; size?: number; className?: string }) {
  const reduce = useReducedMotion();
  const level = useSpring(score / 10, { stiffness: 120, damping: 18 });
  const [display, setDisplay] = useState(score);
  const num = useMotionValue(score);

  useEffect(() => {
    level.set(score / 10);
    const c = animate(num, score, { duration: 0.5, ease: "easeOut", onUpdate: (v) => setDisplay(Math.round(v)) });
    return () => c.stop();
  }, [score, level, num]);

  const y = useTransform(level, (v) => `${(1 - v) * 100}%`);
  const [c1, c2] = COLOURS[status];
  const r = size / 2;

  return (
    <div
      className={cn("relative shrink-0", className)}
      style={{ width: size, height: size }}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={10}
      aria-valuenow={score}
      aria-label={`Health score ${score} out of 10, ${status}`}
    >
      <div
        className="absolute inset-0 overflow-hidden rounded-full border-2 bg-surface-2 transition-colors duration-500"
        style={{ borderColor: c1, boxShadow: `0 0 40px -8px ${c1}` }}
      >
        <motion.div className="absolute inset-x-0 bottom-0 top-0" style={{ y }}>
          {/* two offset waves sliding horizontally */}
          <svg
            className="absolute -top-3 left-0 h-6"
            style={{ width: size * 2, animation: reduce ? undefined : "wave-x 3.2s linear infinite" }}
            viewBox="0 0 200 20"
            preserveAspectRatio="none"
            aria-hidden
          >
            <path d="M0 10 Q 25 0 50 10 T 100 10 T 150 10 T 200 10 V 20 H 0 Z" fill={c1} opacity="0.55" />
          </svg>
          <svg
            className="absolute -top-2 left-0 h-5"
            style={{ width: size * 2, animation: reduce ? undefined : "wave-x 2.1s linear infinite reverse" }}
            viewBox="0 0 200 20"
            preserveAspectRatio="none"
            aria-hidden
          >
            <path d="M0 10 Q 25 20 50 10 T 100 10 T 150 10 T 200 10 V 20 H 0 Z" fill={c1} />
          </svg>
          <div className="absolute inset-x-0 bottom-0 top-2 transition-colors duration-500" style={{ background: `linear-gradient(180deg, ${c1}, ${c2})` }} />
        </motion.div>
      </div>
      <div className="absolute inset-0 grid place-items-center">
        <div className="text-center" style={{ textShadow: "0 1px 12px rgb(0 0 0 / 0.45)" }}>
          <div className="font-display font-bold leading-none text-white tabular-nums" style={{ fontSize: r * 0.62 }}>
            {display}
            <span className="text-[0.45em] font-semibold opacity-80">/10</span>
          </div>
          <div className="mt-1 text-sm font-semibold uppercase tracking-widest text-white/95">{status}</div>
        </div>
      </div>
    </div>
  );
}
