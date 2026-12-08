/** Three illustrated segmented choices for turbidity. */
import { motion } from "motion/react";
import type { Turbidity } from "@/lib/types";
import { cn, vibrate } from "@/lib/utils";

const OPTIONS: { value: Turbidity; hint: string; murk: number; particles: number }[] = [
  { value: "Clear", hint: "See the bottom", murk: 0.05, particles: 0 },
  { value: "Slightly turbid", hint: "A little cloudy", murk: 0.35, particles: 6 },
  { value: "Very turbid", hint: "Can't see through · −1", murk: 0.8, particles: 14 },
];

function Glass({ murk, particles }: { murk: number; particles: number }) {
  return (
    <svg viewBox="0 0 48 56" className="h-12 w-10" aria-hidden>
      <path d="M8 6h32l-4 44a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4z" fill="none" stroke="currentColor" strokeOpacity="0.5" strokeWidth="2.5" />
      <path d="M10.6 20h26.8l-3 30a2.4 2.4 0 0 1-2.4 2.2H16a2.4 2.4 0 0 1-2.4-2.2z" fill="#22d3ee" fillOpacity={0.35} />
      <path d="M10.6 20h26.8l-3 30a2.4 2.4 0 0 1-2.4 2.2H16a2.4 2.4 0 0 1-2.4-2.2z" fill="#78502a" fillOpacity={murk} />
      {Array.from({ length: particles }).map((_, i) => (
        <circle key={i} cx={15 + ((i * 37) % 19)} cy={24 + ((i * 23) % 24)} r={1 + (i % 2)} fill="#5b3a1a" fillOpacity="0.7" />
      ))}
    </svg>
  );
}

export function TurbidityPicker({ value, onChange, invalid }: { value: Turbidity | undefined; onChange: (v: Turbidity) => void; invalid?: boolean }) {
  return (
    <div role="radiogroup" aria-label="Turbidity" aria-invalid={invalid} className="grid grid-cols-3 gap-2">
      {OPTIONS.map((o) => {
        const active = value === o.value;
        return (
          <motion.button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            whileTap={{ scale: 0.95 }}
            onClick={() => {
              vibrate(10);
              onChange(o.value);
            }}
            className={cn(
              "relative flex flex-col items-center gap-1.5 rounded-2xl border p-3 text-center transition-colors",
              active ? "border-primary text-text" : "border-border bg-surface-2 text-muted hover:text-text",
              invalid && !value && "border-poor/60",
            )}
          >
            {active && (
              <motion.span
                layoutId="turbidity-active"
                className="absolute inset-0 rounded-2xl bg-primary/12 ring-2 ring-primary"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
              />
            )}
            <span className="relative">
              <Glass murk={o.murk} particles={o.particles} />
            </span>
            <span className="relative text-sm font-semibold leading-tight">{o.value}</span>
            <span className="relative text-[11px] leading-tight text-muted">{o.hint}</span>
          </motion.button>
        );
      })}
    </div>
  );
}
