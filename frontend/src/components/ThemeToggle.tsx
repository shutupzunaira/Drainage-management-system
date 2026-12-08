/** Animated sun/moon swap with CSS transitions only (kept motion-free: it ships on every page). */
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/app/providers";
import { cn } from "@/lib/utils";

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggle } = useTheme();
  const dark = theme === "dark";
  const icon = "absolute size-5 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]";
  return (
    <button
      type="button"
      onClick={toggle}
      className={cn("relative grid size-10 place-items-center overflow-hidden rounded-xl text-muted hover:bg-surface-2 hover:text-text", className)}
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
    >
      <Moon className={cn(icon, dark ? "translate-y-0 rotate-0 opacity-100" : "-translate-y-5 rotate-90 opacity-0")} />
      <Sun className={cn(icon, dark ? "translate-y-5 -rotate-90 opacity-0" : "translate-y-0 rotate-0 opacity-100")} />
    </button>
  );
}
