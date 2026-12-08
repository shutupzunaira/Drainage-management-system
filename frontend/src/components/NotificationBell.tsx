/** Bell with unread badge; polls every 30 s via TanStack Query. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { Popover } from "radix-ui";
import { Bell, CheckCheck } from "lucide-react";
import { useNavigate } from "react-router";
import { api } from "@/lib/api";
import { qk } from "@/lib/queryClient";
import type { AppNotification } from "@/lib/types";
import { cn, timeAgo } from "@/lib/utils";

export function NotificationBell() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const { data } = useQuery({
    queryKey: qk.notifications,
    queryFn: () => api<{ items: AppNotification[]; unread: number }>("/notifications"),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });
  const readAll = useMutation({
    mutationFn: () => api("/notifications/read-all", { method: "POST" }),
    onMutate: () => {
      client.setQueryData(qk.notifications, (old: typeof data) =>
        old ? { unread: 0, items: old.items.map((n) => ({ ...n, is_read: true })) } : old,
      );
    },
  });
  const readOne = useMutation({
    mutationFn: (id: number) => api(`/notifications/${id}/read`, { method: "POST" }),
    onSettled: () => client.invalidateQueries({ queryKey: qk.notifications }),
  });
  const unread = data?.unread ?? 0;

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          className="relative grid size-10 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-text"
          aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        >
          <motion.span key={unread} animate={unread ? { rotate: [0, -14, 12, -8, 6, 0] } : {}} transition={{ duration: 0.6 }}>
            <Bell className="size-5" />
          </motion.span>
          <AnimatePresence>
            {unread > 0 && (
              <motion.span
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                exit={{ scale: 0 }}
                className="absolute right-1 top-1 grid min-w-[18px] place-items-center rounded-full bg-poor px-1 text-[10px] font-bold leading-[18px] text-white"
              >
                {unread > 9 ? "9+" : unread}
              </motion.span>
            )}
          </AnimatePresence>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={8} className="glass-strong z-50 w-[min(92vw,380px)] rounded-2xl p-2 data-[state=open]:animate-in">
          <div className="flex items-center justify-between px-3 py-2">
            <p className="font-display font-semibold">Notifications</p>
            {unread > 0 && (
              <button className="flex items-center gap-1 text-sm text-primary hover:underline" onClick={() => readAll.mutate()}>
                <CheckCheck className="size-4" /> Mark all read
              </button>
            )}
          </div>
          <div className="max-h-[60dvh] overflow-y-auto">
            {!data?.items.length && <p className="px-3 py-8 text-center text-sm text-muted">You're all caught up.</p>}
            {data?.items.map((n, i) => (
              <motion.button
                key={n.id}
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.03 }}
                onClick={() => {
                  if (!n.is_read) readOne.mutate(n.id);
                  if (n.link) navigate(n.link);
                }}
                className={cn(
                  "flex w-full gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-surface-2",
                  !n.is_read && "bg-info-bg/50",
                )}
              >
                <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.is_read ? "bg-transparent" : "bg-primary")} aria-hidden />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{n.title}</span>
                  {n.body && <span className="block text-sm text-muted">{n.body}</span>}
                  <span className="mt-0.5 block text-xs text-subtle">{timeAgo(n.created_at)}</span>
                </span>
              </motion.button>
            ))}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
