import { useId } from "react";
import { Link } from "react-router";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  // Unique gradient id: a shared id breaks when the first instance is display:none.
  const id = `logo-g-${useId().replace(/:/g, "")}`;
  return (
    <svg viewBox="0 0 64 64" className={cn("size-9", className)} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#a5f3fc" />
          <stop offset="0.55" stopColor="#22d3ee" />
          <stop offset="1" stopColor="#0d9488" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill="#04111f" />
      <path d="M32 9C32 9 15 28 15 40a17 17 0 0 0 34 0C49 28 32 9 32 9z" fill={`url(#${id})`} />
      <path d="M21 42q5.5-4.5 11 0t11 0" stroke="#04111f" strokeWidth="3.4" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ to = "/", compact, className }: { to?: string; compact?: boolean; className?: string }) {
  return (
    <Link to={to} className={cn("group flex items-center gap-2.5", className)} aria-label="AquaTrace home">
      <LogoMark className="transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105" />
      {!compact && (
        <span className="leading-none">
          <span className="block font-display text-lg font-bold tracking-tight">AquaTrace</span>
          <span className="block text-[11px] font-medium uppercase tracking-[0.14em] text-muted">Campus Water Health</span>
        </span>
      )}
    </Link>
  );
}
