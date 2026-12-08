import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, ApiError, uploadForm } from "@/lib/api";
import type { Complaint, ComplaintEvent, ComplaintStatus, Transition } from "@/lib/types";

/** Mirror of the server table (GET /complaints/meta is the source of truth). */
export const TRANSITIONS: Transition[] = [
  { event: "assign", from: ["Open"], to: "Assigned", actor: "Admin", label: "Assign staff" },
  { event: "start", from: ["Assigned"], to: "In Progress", actor: "Staff", label: "Start work" },
  { event: "escalate", from: ["Open", "Assigned", "In Progress"], to: "Escalated", actor: "System", label: "Escalate" },
  { event: "reassign", from: ["Escalated"], to: "Assigned", actor: "Admin", label: "Reassign staff" },
  { event: "resolve", from: ["In Progress"], to: "Resolved", actor: "Staff", label: "Mark resolved" },
  { event: "verify", from: ["Resolved"], to: "Closed", actor: "Admin", label: "Verify & close" },
  { event: "reject", from: ["Resolved"], to: "Reopened", actor: "Admin", label: "Reject & reopen" },
  { event: "restart", from: ["Reopened"], to: "In Progress", actor: "Staff", label: "Restart work" },
];

export function adminEventFor(from: ComplaintStatus, to: ComplaintStatus): Transition | undefined {
  return TRANSITIONS.find((t) => t.actor === "Admin" && t.from.includes(from) && t.to === to);
}

export interface TransitionInput {
  id: number;
  event: ComplaintEvent;
  staff_id?: number;
  remarks?: string;
  after_photo?: Blob;
}

export function fireTransition({ id, event, staff_id, remarks, after_photo }: TransitionInput, onProgress?: (f: number) => void) {
  const fd = new FormData();
  fd.append("event", event);
  if (staff_id) fd.append("staff_id", String(staff_id));
  if (remarks) fd.append("remarks", remarks);
  if (after_photo) fd.append("after_photo", after_photo, "after.jpg");
  return after_photo ? uploadForm<Complaint>(`/complaints/${id}/transitions`, fd, onProgress) : api<Complaint>(`/complaints/${id}/transitions`, { form: fd });
}

const TARGET: Record<ComplaintEvent, ComplaintStatus> = Object.fromEntries(TRANSITIONS.map((t) => [t.event, t.to])) as Record<
  ComplaintEvent,
  ComplaintStatus
>;

/** Optimistic transition: moves the card immediately, rolls back on error (e.g. 409). */
export function useComplaintTransition(listKey: QueryKey) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: TransitionInput) => fireTransition(input),
    onMutate: async (input) => {
      await client.cancelQueries({ queryKey: listKey });
      const prev = client.getQueryData<{ items: Complaint[] }>(listKey);
      client.setQueryData<{ items: Complaint[] }>(listKey, (old) =>
        old
          ? {
              items: old.items.map((c) =>
                c.complaint_id === input.id ? { ...c, status: TARGET[input.event], allowed_events: [] } : c,
              ),
            }
          : old,
      );
      return { prev };
    },
    onError: (err, _input, ctx) => {
      if (ctx?.prev) client.setQueryData(listKey, ctx.prev);
      const e = err as ApiError;
      toast.error(e.status === 409 ? "That move isn't allowed" : "Update failed", { description: e.message });
    },
    onSuccess: (data) => {
      client.setQueryData(["complaint", data.complaint_id], data);
      toast.success(`Complaint #${data.complaint_id} → ${data.status}`);
    },
    onSettled: () => {
      client.invalidateQueries({ queryKey: ["complaints"] });
      client.invalidateQueries({ queryKey: ["dashboard"] });
      client.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}
