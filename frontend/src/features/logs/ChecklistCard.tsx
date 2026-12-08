/**
 * Large toggle card that flips (3D) between "OK" and "Problem". Keyboard: Space/Enter.
 * Pure CSS transitions with spring-like easing — six of these render on the log page,
 * so they avoid per-card JS animation cost. Reduced motion: the global CSS rule shortens
 * the transition to a quick cross-fade.
 */
import { Check, type LucideIcon } from "lucide-react";
import { cn, vibrate } from "@/lib/utils";

interface Props {
  id: string;
  label: string;
  question: string;
  points: number;
  icon: LucideIcon;
  checked: boolean;
  onChange: (value: boolean) => void;
}

const FACE = "absolute inset-0 flex flex-col justify-between rounded-2xl p-3.5 [backface-visibility:hidden]";

export function ChecklistCard({ id, label, question, points, icon: Icon, checked, onChange }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={`${question} ${checked ? "Yes — problem" : "No"}`}
      id={id}
      onClick={() => {
        vibrate(12);
        onChange(!checked);
      }}
      className="relative h-[124px] w-full text-left transition-transform duration-150 [perspective:900px] active:scale-[0.96] focus-visible:outline-none"
    >
      <div
        className={cn(
          "relative size-full transition-transform duration-500 ease-[cubic-bezier(0.34,1.45,0.64,1)] [transform-style:preserve-3d]",
          checked && "[transform:rotateY(180deg)]",
        )}
      >
        {/* Front: OK */}
        <div className={cn(FACE, "border border-border bg-surface-2")}>
          <div className="flex items-start justify-between">
            <span className="grid size-10 place-items-center rounded-xl bg-good-bg text-good">
              <Icon className="size-5" />
            </span>
            <span className="flex items-center gap-1 rounded-full bg-good-bg px-2 py-0.5 text-xs font-semibold text-good">
              <Check className="size-3.5" strokeWidth={3} /> No
            </span>
          </div>
          <div>
            <p className="font-semibold leading-tight">{label}</p>
            <p className="mt-0.5 text-xs text-muted">Tap if you see it</p>
          </div>
        </div>
        {/* Back: Problem */}
        <div className={cn(FACE, "border border-poor/40 bg-poor-bg [transform:rotateY(180deg)]")}>
          <div className="flex items-start justify-between">
            <span className="grid size-10 place-items-center rounded-xl bg-poor text-white">
              <Icon className="size-5" />
            </span>
            <span className="rounded-full bg-poor px-2 py-0.5 text-xs font-bold text-white">−{points}</span>
          </div>
          <div>
            <p className="font-semibold leading-tight text-poor">{label}</p>
            <p className="mt-0.5 text-xs font-medium text-text/80">Yes — problem seen</p>
          </div>
        </div>
      </div>
    </button>
  );
}
