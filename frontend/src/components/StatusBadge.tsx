/** Status is always shown as text + colour + icon (never colour alone). */
import { motion } from "motion/react";
import { AlertTriangle, Check, CircleDashed, X } from "lucide-react";
import type { ComplaintStatus, Status } from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUS = {
  Good: { icon: Check, cls: "bg-good-bg text-good ring-good/30", label: "Good" },
  Moderate: { icon: AlertTriangle, cls: "bg-moderate-bg text-moderate ring-moderate/30", label: "Moderate" },
  Poor: { icon: X, cls: "bg-poor-bg text-poor ring-poor/30", label: "Poor" },
  None: { icon: CircleDashed, cls: "bg-surface-2 text-muted ring-border", label: "Not logged" },
} as const;

export function StatusBadge({ status, size = "md", className, pulse }: { status: Status | null | undefined; size?: "sm" | "md" | "lg"; className?: string; pulse?: boolean }) {
  const s = STATUS[status ?? "None"];
  const Icon = s.icon;
  return (
    <span
      className={cn(
        "relative inline-flex items-center gap-1.5 rounded-full font-semibold ring-1 ring-inset",
        size === "sm" && "px-2 py-0.5 text-xs",
        size === "md" && "px-2.5 py-1 text-sm",
        size === "lg" && "px-3.5 py-1.5 text-base",
        s.cls,
        className,
      )}
    >
      {pulse && status === "Poor" && (
        <span className="absolute -left-0.5 -top-0.5 size-2.5 rounded-full bg-poor">
          <span className="absolute inset-0 rounded-full bg-poor animate-pulse-ring" />
        </span>
      )}
      <Icon className={cn(size === "sm" ? "size-3.5" : "size-4")} strokeWidth={3} aria-hidden />
      {s.label}
    </span>
  );
}

export const COMPLAINT_TONE: Record<ComplaintStatus, string> = {
  Open: "bg-info-bg text-info ring-info/30",
  Assigned: "bg-[rgb(139_92_246/0.16)] text-[#a78bfa] [[data-theme=light]_&]:text-[#6d28d9] ring-[#8b5cf6]/30",
  "In Progress": "bg-[rgb(34_211_238/0.14)] text-primary ring-primary/30",
  Escalated: "bg-moderate-bg text-moderate ring-moderate/30",
  Resolved: "bg-good-bg text-good ring-good/30",
  Reopened: "bg-poor-bg text-poor ring-poor/30",
  Closed: "bg-surface-2 text-muted ring-border",
};

export function ComplaintPill({ status, className, animate }: { status: ComplaintStatus; className?: string; animate?: boolean }) {
  return (
    <motion.span
      layout={animate}
      key={animate ? status : undefined}
      initial={animate ? { scale: 0.7, opacity: 0 } : false}
      animate={{ scale: 1, opacity: 1 }}
      className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset", COMPLAINT_TONE[status], className)}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {status}
    </motion.span>
  );
}
