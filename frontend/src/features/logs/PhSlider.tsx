/** pH slider with an acidic→neutral→alkaline gradient track, safe band marker and numeric input. */
import { motion } from "motion/react";
import { Slider } from "radix-ui";
import { PH_MAX, PH_MIN } from "@/lib/score";
import { cn } from "@/lib/utils";

const GRADIENT =
  "linear-gradient(90deg,#ef4444 0%,#f97316 14%,#f59e0b 28%,#eab308 38%,#22c55e 50%,#14b8a6 60%,#0ea5e9 72%,#6366f1 86%,#7c3aed 100%)";

export function PhSlider({ value, onChange, invalid }: { value: number | undefined; onChange: (v: number) => void; invalid?: boolean }) {
  const set = value !== undefined && !Number.isNaN(value);
  const shown = set ? value : 7;
  const outside = set && (value < PH_MIN || value > PH_MAX);
  const label = !set ? "Not set" : value < PH_MIN ? "Acidic" : value > PH_MAX ? "Alkaline" : "Neutral (safe)";

  return (
    <div>
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <motion.p
            key={label}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className={cn("text-sm font-semibold", !set ? "text-muted" : outside ? "text-poor" : "text-good")}
          >
            {label}
            {outside && " · −1"}
          </motion.p>
          <p className="text-xs text-muted">Safe range 6.5 – 8.5 · use a pH strip</p>
        </div>
        <label className="sr-only" htmlFor="ph-input">
          pH value
        </label>
        <input
          id="ph-input"
          type="number"
          inputMode="decimal"
          step="0.1"
          min={0}
          max={14}
          placeholder="7.0"
          value={set ? value : ""}
          aria-invalid={invalid}
          onChange={(e) => {
            const v = parseFloat(e.target.value);
            if (!Number.isNaN(v)) onChange(Math.min(14, Math.max(0, Math.round(v * 10) / 10)));
          }}
          className="h-12 w-24 rounded-xl border border-border bg-surface-2 text-center font-display text-xl font-bold tabular-nums focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/15 aria-[invalid=true]:border-poor"
        />
      </div>
      <Slider.Root
        className="relative flex h-10 touch-none select-none items-center"
        min={0}
        max={14}
        step={0.1}
        value={[shown]}
        onValueChange={([v]) => onChange(Math.round(v * 10) / 10)}
        aria-label="pH value slider"
      >
        <Slider.Track className="relative h-3 grow rounded-full" style={{ background: GRADIENT }}>
          {/* Safe band */}
          <span
            className="absolute -top-1.5 h-6 rounded-md border-2 border-white/80 bg-white/10"
            style={{ left: `${(PH_MIN / 14) * 100}%`, width: `${((PH_MAX - PH_MIN) / 14) * 100}%` }}
            aria-hidden
          />
        </Slider.Track>
        <Slider.Thumb
          className={cn(
            "block size-8 rounded-full border-4 border-white shadow-lg transition-transform focus:outline-none focus-visible:ring-4 focus-visible:ring-primary/40 active:scale-110",
            !set && "opacity-70",
          )}
          style={{ background: GRADIENT, backgroundSize: "1400% 100%", backgroundPosition: `${(shown / 14) * 100}% 0` }}
        />
      </Slider.Root>
      <div className="mt-1 flex justify-between text-[11px] font-medium text-subtle" aria-hidden>
        <span>0 acidic</span>
        <span>7</span>
        <span>14 alkaline</span>
      </div>
    </div>
  );
}
