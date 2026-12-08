/** Admin complaints: Kanban (drag only to allowed columns) + filterable table + detail drawer. */
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { ArrowDownUp, ClipboardList, Columns3, GripVertical, Search, Table2 } from "lucide-react";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { CountdownRing } from "@/components/CountdownRing";
import { PageTransition } from "@/components/motion";
import { ComplaintPill, StatusBadge } from "@/components/StatusBadge";
import { Card, EmptyState, Input, PageHeader, Select, Skeleton } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { qk } from "@/lib/queryClient";
import { COMPLAINT_STATUSES, type Complaint, type ComplaintEvent, type ComplaintStatus } from "@/lib/types";
import { cn, formatDateTime, timeAgo } from "@/lib/utils";
import { ActionDialog, type PendingAction } from "./ActionDialogs";
import { adminEventFor, TRANSITIONS, useComplaintTransition } from "./api";
import { ComplaintDrawer } from "./ComplaintDrawer";

const LIST_KEY = qk.complaints();

export default function ComplaintsPage() {
  const [params, setParams] = useSearchParams();
  const view = params.get("view") === "table" ? "table" : "board";
  const openId = params.get("c") ? Number(params.get("c")) : null;
  const [q, setQ] = useState("");
  const list = useQuery({ queryKey: LIST_KEY, queryFn: () => api<{ items: Complaint[] }>("/complaints"), refetchInterval: 60_000 });
  const mutation = useComplaintTransition(LIST_KEY);
  const [pending, setPending] = useState<PendingAction | null>(null);

  const setParam = (k: string, v: string | null) => {
    const next = new URLSearchParams(params);
    if (v === null) next.delete(k);
    else next.set(k, v);
    setParams(next, { replace: k === "view" });
  };

  const items = useMemo(
    () =>
      (list.data?.items ?? []).filter((c) =>
        `#${c.complaint_id} ${c.site_id} ${c.site?.site_name ?? ""} ${c.assignee?.name ?? ""}`.toLowerCase().includes(q.toLowerCase()),
      ),
    [list.data, q],
  );

  const requestAction = (complaint: Complaint, event: ComplaintEvent) => setPending({ complaint, event });

  return (
    <PageTransition>
      <PageHeader
        eyebrow="Admin"
        title="Complaints"
        description="Drag a card to an allowed column, or open it for details."
        actions={
          <div className="flex rounded-xl border border-border bg-surface-2 p-1" role="tablist" aria-label="View">
            {(
              [
                ["board", Columns3, "Board"],
                ["table", Table2, "Table"],
              ] as const
            ).map(([v, Icon, label]) => (
              <button
                key={v}
                role="tab"
                aria-selected={view === v}
                onClick={() => setParam("view", v === "board" ? null : v)}
                className={cn("relative flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium", view === v ? "text-text" : "text-muted")}
              >
                {view === v && <motion.span layoutId="complaint-view" className="absolute inset-0 rounded-lg bg-surface-solid shadow" />}
                <Icon className="relative size-4" />
                <span className="relative">{label}</span>
              </button>
            ))}
          </div>
        }
      />
      <div className="relative mb-4 max-w-md">
        <Search className="absolute left-3.5 top-3.5 size-5 text-subtle" />
        <Input className="pl-11" placeholder="Search #id, site or staff" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search complaints" />
      </div>

      {list.isPending ? (
        <div className="flex gap-3 overflow-hidden">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-96 w-72 shrink-0" />)}</div>
      ) : !list.data?.items.length ? (
        <Card>
          <EmptyState icon={<ClipboardList />} title="No complaints yet" description="Complaints appear automatically when a site is logged as Poor." />
        </Card>
      ) : view === "board" ? (
        <Board items={items} onOpen={(id) => setParam("c", String(id))} onDropRequest={requestAction} />
      ) : (
        <ComplaintTable items={items} onOpen={(id) => setParam("c", String(id))} />
      )}

      <ComplaintDrawer id={openId} onClose={() => setParam("c", null)} onAction={requestAction} />
      <ActionDialog
        action={pending}
        busy={mutation.isPending}
        onCancel={() => setPending(null)}
        onConfirm={(input) => {
          if (!pending) return;
          mutation.mutate({ id: pending.complaint.complaint_id, event: pending.event, ...input });
          setPending(null);
        }}
      />
    </PageTransition>
  );
}

/* ------------------------------------------------------------------ board */
const COLUMN_STYLE: Record<ComplaintStatus, string> = {
  Open: "from-sky-400/70",
  Assigned: "from-violet-400/70",
  "In Progress": "from-cyan-400/70",
  Escalated: "from-amber-400/80",
  Resolved: "from-emerald-400/70",
  Reopened: "from-rose-400/80",
  Closed: "from-slate-400/60",
};

function validTargets(status: ComplaintStatus): ComplaintStatus[] {
  return TRANSITIONS.filter((t) => t.actor === "Admin" && t.from.includes(status)).map((t) => t.to);
}

function Board({ items, onOpen, onDropRequest }: { items: Complaint[]; onOpen: (id: number) => void; onDropRequest: (c: Complaint, e: ComplaintEvent) => void }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );
  const [active, setActive] = useState<Complaint | null>(null);
  const targets = active ? validTargets(active.status) : [];
  const byStatus = useMemo(() => {
    const map = Object.fromEntries(COMPLAINT_STATUSES.map((s) => [s, [] as Complaint[]])) as Record<ComplaintStatus, Complaint[]>;
    for (const c of items) map[c.status].push(c);
    return map;
  }, [items]);

  const onDragStart = (e: DragStartEvent) => setActive(items.find((c) => c.complaint_id === e.active.id) ?? null);
  const onDragEnd = (e: DragEndEvent) => {
    const card = items.find((c) => c.complaint_id === e.active.id);
    setActive(null);
    if (!card || !e.over) return;
    const to = e.over.id as ComplaintStatus;
    const t = adminEventFor(card.status, to);
    if (t) onDropRequest(card, t.event);
  };

  return (
    <DndContext
      sensors={sensors}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActive(null)}
      accessibility={{
        announcements: {
          onDragStart: ({ active: a }) => `Picked up complaint ${a.id}. Allowed columns: ${validTargets(items.find((c) => c.complaint_id === a.id)?.status ?? "Closed").join(", ") || "none"}.`,
          onDragOver: ({ over }) => (over ? `Over ${over.id}.` : "Not over an allowed column."),
          onDragEnd: ({ over }) => (over ? `Dropped on ${over.id}.` : "Dropped. The card returned to its column."),
          onDragCancel: () => "Move cancelled.",
        },
        screenReaderInstructions: { draggable: "Press space to pick up a complaint, use arrow keys to move to a column, space to drop." },
      }}
    >
      <LayoutGroup>
        <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6">
          {COMPLAINT_STATUSES.map((status) => (
            <Column key={status} status={status} items={byStatus[status]} dragging={!!active} valid={targets.includes(status)} isSource={active?.status === status} onOpen={onOpen} />
          ))}
        </div>
      </LayoutGroup>
      <DragOverlay dropAnimation={{ duration: 260, easing: "cubic-bezier(0.34, 1.56, 0.64, 1)" }}>
        {active ? <CardBody c={active} overlay /> : null}
      </DragOverlay>
    </DndContext>
  );
}

function Column({ status, items, dragging, valid, isSource, onOpen }: { status: ComplaintStatus; items: Complaint[]; dragging: boolean; valid: boolean; isSource: boolean; onOpen: (id: number) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: status, disabled: !valid });
  return (
    <motion.section
      ref={setNodeRef}
      aria-label={`${status} column, ${items.length} complaints`}
      animate={{ opacity: dragging && !valid && !isSource ? 0.45 : 1, scale: isOver ? 1.015 : 1 }}
      className={cn(
        "glass flex w-[280px] shrink-0 snap-start flex-col rounded-2xl transition-shadow",
        dragging && valid && "ring-2 ring-primary/60",
        isOver && "ring-2 ring-primary shadow-[0_0_40px_-8px_var(--primary)]",
      )}
    >
      <header className="relative overflow-hidden rounded-t-2xl px-4 py-3">
        <span className={cn("absolute inset-x-0 top-0 h-1 bg-gradient-to-r to-transparent", COLUMN_STYLE[status])} />
        <div className="flex items-center justify-between">
          <h2 className="font-display font-semibold">{status}</h2>
          <motion.span key={items.length} initial={{ scale: 1.4 }} animate={{ scale: 1 }} className="rounded-full bg-surface-2 px-2 text-sm font-semibold tabular-nums text-muted">
            {items.length}
          </motion.span>
        </div>
        {dragging && valid && <p className="mt-0.5 text-xs font-medium text-primary">Drop here</p>}
      </header>
      <div className="flex min-h-32 flex-1 flex-col gap-2 p-2.5">
        <AnimatePresence initial={false}>
          {items.map((c) => (
            <DraggableCard key={c.complaint_id} c={c} onOpen={onOpen} />
          ))}
        </AnimatePresence>
        {!items.length && <p className="py-6 text-center text-xs text-subtle">Nothing here</p>}
      </div>
    </motion.section>
  );
}

function DraggableCard({ c, onOpen }: { c: Complaint; onOpen: (id: number) => void }) {
  const canDrag = validTargets(c.status).length > 0;
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: c.complaint_id, disabled: !canDrag });
  return (
    <motion.div
      layout
      layoutId={`complaint-${c.complaint_id}`}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: isDragging ? 0.35 : 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ type: "spring", stiffness: 380, damping: 32 }}
    >
      <div ref={setNodeRef} className="relative">
        <button onClick={() => onOpen(c.complaint_id)} className="block w-full text-left" aria-label={`Open complaint ${c.complaint_id}`}>
          <CardBody c={c} />
        </button>
        {canDrag && (
          <button
            {...listeners}
            {...attributes}
            className="absolute right-2 top-2 grid size-8 cursor-grab touch-none place-items-center rounded-lg text-subtle hover:bg-surface-2 hover:text-text active:cursor-grabbing"
            aria-label={`Drag complaint ${c.complaint_id}`}
          >
            <GripVertical className="size-4" />
          </button>
        )}
      </div>
    </motion.div>
  );
}

function CardBody({ c, overlay }: { c: Complaint; overlay?: boolean }) {
  const live = !["Resolved", "Closed"].includes(c.status);
  return (
    <div className={cn("rounded-xl border border-border bg-surface-solid/90 p-3 pr-10", overlay && "rotate-2 shadow-2xl ring-2 ring-primary")}>
      <div className="flex items-center gap-2">
        <span className="font-display font-bold">#{c.complaint_id}</span>
        <span className="font-mono text-xs text-primary">{c.site_id}</span>
      </div>
      <p className="mt-0.5 line-clamp-1 text-sm font-medium">{c.site?.site_name}</p>
      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="min-w-0 text-xs text-muted">
          <p className="truncate">{c.assignee?.name ?? "Unassigned"}</p>
          <p>{timeAgo(c.created_at)}</p>
        </div>
        {live ? <CountdownRing createdAt={c.created_at} dueAt={c.due_at} size={44} /> : <StatusBadge status={c.site?.current_status} size="sm" />}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ table */
type SortKey = "complaint_id" | "created_at" | "due_at" | "status";

function ComplaintTable({ items, onOpen }: { items: Complaint[]; onOpen: (id: number) => void }) {
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "created_at", dir: -1 });
  const rows = useMemo(() => {
    const filtered = items.filter((c) => !status || c.status === status);
    return [...filtered].sort((a, b) => {
      const av = a[sort.key];
      const bv = b[sort.key];
      return (av < bv ? -1 : av > bv ? 1 : 0) * sort.dir;
    });
  }, [items, status, sort]);
  const header = (key: SortKey, label: string) => (
    <th scope="col" className="px-3 py-3 text-left font-semibold" aria-sort={sort.key === key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button className="flex items-center gap-1 hover:text-text" onClick={() => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : -1 }))}>
        {label} <ArrowDownUp className={cn("size-3.5", sort.key === key ? "text-primary" : "text-subtle")} />
      </button>
    </th>
  );
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-2 border-b border-border p-3">
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="max-w-56" aria-label="Filter by status">
          <option value="">All statuses</option>
          {COMPLAINT_STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
        <span className="text-sm text-muted">{rows.length} shown</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="text-muted">
            <tr className="border-b border-border">
              {header("complaint_id", "#")}
              <th scope="col" className="px-3 py-3 text-left font-semibold">Site</th>
              {header("status", "Status")}
              <th scope="col" className="px-3 py-3 text-left font-semibold">Assigned</th>
              {header("created_at", "Raised")}
              {header("due_at", "Due")}
            </tr>
          </thead>
          <motion.tbody layout>
            <AnimatePresence initial={false}>
              {rows.map((c) => (
                <motion.tr
                  key={c.complaint_id}
                  layout
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => onOpen(c.complaint_id)}
                  className="cursor-pointer border-b border-border/60 hover:bg-surface-2"
                >
                  <td className="px-3 py-3 font-display font-bold">
                    <button onClick={() => onOpen(c.complaint_id)} className="hover:text-primary">
                      #{c.complaint_id}
                    </button>
                  </td>
                  <td className="px-3 py-3">
                    <span className="font-mono text-xs text-primary">{c.site_id}</span> {c.site?.site_name}
                  </td>
                  <td className="px-3 py-3">
                    <ComplaintPill status={c.status} />
                  </td>
                  <td className="px-3 py-3">{c.assignee?.name ?? <span className="text-muted">—</span>}</td>
                  <td className="px-3 py-3 text-muted">{formatDateTime(c.created_at)}</td>
                  <td className={cn("px-3 py-3", new Date(c.due_at) < new Date() && !["Resolved", "Closed"].includes(c.status) ? "font-semibold text-poor" : "text-muted")}>
                    {formatDateTime(c.due_at)}
                  </td>
                </motion.tr>
              ))}
            </AnimatePresence>
          </motion.tbody>
        </table>
      </div>
    </Card>
  );
}
