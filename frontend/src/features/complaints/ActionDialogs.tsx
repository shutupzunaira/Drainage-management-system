/** Dialogs that collect input for a transition: choose staff (assign/reassign) or give a reason (reject). */
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Check, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Skeleton, Textarea } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { qk } from "@/lib/queryClient";
import type { Complaint, ComplaintEvent, StaffOption } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface PendingAction {
  complaint: Complaint;
  event: ComplaintEvent;
}

export function ActionDialog({
  action,
  onCancel,
  onConfirm,
  busy,
}: {
  action: PendingAction | null;
  onCancel: () => void;
  onConfirm: (input: { staff_id?: number; remarks?: string }) => void;
  busy?: boolean;
}) {
  const needsStaff = action?.event === "assign" || action?.event === "reassign";
  const needsReason = action?.event === "reject";
  const staff = useQuery({
    queryKey: qk.staff,
    queryFn: () => api<{ items: StaffOption[] }>("/users/staff"),
    enabled: needsStaff,
  });
  const [staffId, setStaffId] = useState<number | null>(null);
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setStaffId(action?.complaint.assigned_to && action.event === "reassign" ? null : (action?.complaint.assigned_to ?? null));
    setRemarks("");
    setError(null);
  }, [action]);

  if (!action) return <Dialog open={false} onOpenChange={() => {}} title="">{null}</Dialog>;
  const c = action.complaint;
  const title =
    action.event === "assign"
      ? `Assign complaint #${c.complaint_id}`
      : action.event === "reassign"
        ? `Reassign escalated #${c.complaint_id}`
        : action.event === "reject"
          ? `Reject the fix for #${c.complaint_id}?`
          : action.event === "verify"
            ? `Verify & close #${c.complaint_id}?`
            : `Update #${c.complaint_id}`;

  const confirm = () => {
    if (needsStaff && !staffId) return setError("Choose a staff member.");
    if (needsReason && !remarks.trim()) return setError("Say what still needs fixing.");
    onConfirm({ staff_id: staffId ?? undefined, remarks: remarks.trim() || undefined });
  };

  return (
    <Dialog
      open={!!action}
      onOpenChange={(o) => !o && onCancel()}
      title={title}
      description={`${c.site_id} · ${c.site?.site_name ?? ""}${action.event === "reassign" ? " — the new 48-hour deadline starts now." : ""}`}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant={action.event === "reject" ? "danger" : action.event === "verify" ? "success" : "primary"} loading={busy} onClick={confirm}>
            {action.event === "verify" ? "Close complaint" : action.event === "reject" ? "Reopen" : "Confirm"}
          </Button>
        </>
      }
    >
      {needsStaff && (
        <div role="radiogroup" aria-label="Maintenance staff" className="space-y-2">
          {staff.isPending && Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-16" />)}
          {staff.data?.items.length === 0 && <p className="text-sm text-muted">No active staff. Add one under Users.</p>}
          {staff.data?.items.map((s) => (
            <motion.button
              key={s.user_id}
              role="radio"
              aria-checked={staffId === s.user_id}
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                setStaffId(s.user_id);
                setError(null);
              }}
              className={cn(
                "flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-colors",
                staffId === s.user_id ? "border-primary bg-primary/10" : "border-border bg-surface-2 hover:border-border-strong",
              )}
            >
              <span className="grid size-10 place-items-center rounded-xl bg-surface-solid text-primary">
                <UserRound className="size-5" />
              </span>
              <span className="flex-1">
                <span className="block font-semibold">{s.name}</span>
                <span className="block text-xs text-muted">{s.open_tasks} open task{s.open_tasks === 1 ? "" : "s"}</span>
              </span>
              {staffId === s.user_id && <Check className="size-5 text-primary" />}
            </motion.button>
          ))}
        </div>
      )}
      {(needsReason || action.event === "verify") && (
        <div>
          <label htmlFor="action-remarks" className="mb-1.5 block text-sm font-medium">
            {needsReason ? "What still needs fixing?" : "Note (optional)"}
          </label>
          <Textarea id="action-remarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} maxLength={1000} />
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 animate-shake text-sm font-medium text-poor">
          {error}
        </p>
      )}
    </Dialog>
  );
}
