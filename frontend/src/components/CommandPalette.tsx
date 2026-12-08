/** ⌘K / Ctrl+K palette to jump to any site, complaint or page (cmdk). */
import { useQuery } from "@tanstack/react-query";
import { Command } from "cmdk";
import { AnimatePresence, motion } from "motion/react";
import { ClipboardList, CornerDownLeft, MapPin, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { navFor } from "@/app/nav";
import { useAuth } from "@/app/providers";
import { api } from "@/lib/api";
import { qk } from "@/lib/queryClient";
import type { Complaint, Site } from "@/lib/types";
import { StatusBadge, ComplaintPill } from "./StatusBadge";

export const OPEN_PALETTE_EVENT = "aquatrace:open-palette";

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === "Admin";
  const isStaffish = user?.role === "Admin" || user?.role === "Staff";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_PALETTE_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_PALETTE_EVENT, onOpen);
    };
  }, []);

  const sites = useQuery({
    queryKey: qk.sites(),
    queryFn: () => api<{ items: Site[] }>("/sites"),
    enabled: open,
  });
  const complaints = useQuery({
    queryKey: qk.complaints(),
    queryFn: () => api<{ items: Complaint[] }>("/complaints"),
    enabled: open && isStaffish,
  });

  if (!user) return null;
  const go = (to: string) => {
    setOpen(false);
    navigate(to);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[70] flex items-start justify-center bg-black/50 px-3 pt-[12vh] backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setOpen(false)}
        >
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-strong w-full max-w-xl overflow-hidden rounded-2xl"
          >
            <Command label="Command palette" loop>
              <div className="flex items-center gap-3 border-b border-border px-4">
                <Search className="size-5 text-muted" />
                <Command.Input
                  autoFocus
                  placeholder="Jump to a site, complaint or page…"
                  className="h-14 w-full bg-transparent text-base outline-none placeholder:text-subtle"
                />
                <kbd className="hidden rounded-md border border-border px-1.5 py-0.5 text-xs text-muted sm:block">Esc</kbd>
              </div>
              <Command.List className="max-h-[55dvh] overflow-y-auto p-2 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-subtle">
                <Command.Empty className="px-3 py-8 text-center text-sm text-muted">No results.</Command.Empty>
                <Command.Group heading="Pages">
                  {navFor(user.role).map((n) => (
                    <Item key={n.to + n.label} value={`page ${n.label}`} onSelect={() => go(n.to)}>
                      <n.icon className="size-4 text-primary" /> {n.label}
                    </Item>
                  ))}
                </Command.Group>
                <Command.Group heading="Sites">
                  {sites.data?.items.map((s) => (
                    <Item
                      key={s.site_id}
                      value={`site ${s.site_id} ${s.site_name} ${s.location}`}
                      onSelect={() => go(isAdmin ? `/sites/${s.site_id}` : `/log/${s.site_id}`)}
                    >
                      <MapPin className="size-4 text-primary" />
                      <span className="font-mono text-xs text-muted">{s.site_id}</span>
                      <span className="truncate">{s.site_name}</span>
                      <StatusBadge status={s.current_status} size="sm" className="ml-auto" />
                    </Item>
                  ))}
                </Command.Group>
                {isStaffish && (
                  <Command.Group heading="Complaints">
                    {complaints.data?.items.slice(0, 60).map((c) => (
                      <Item
                        key={c.complaint_id}
                        value={`complaint #${c.complaint_id} ${c.site_id} ${c.status}`}
                        onSelect={() => go(isAdmin ? `/complaints?c=${c.complaint_id}` : "/tasks")}
                      >
                        <ClipboardList className="size-4 text-primary" />#{c.complaint_id}
                        <span className="text-muted">{c.site_id}</span>
                        <ComplaintPill status={c.status} className="ml-auto" />
                      </Item>
                    ))}
                  </Command.Group>
                )}
              </Command.List>
              <div className="flex items-center gap-2 border-t border-border px-4 py-2 text-xs text-muted">
                <CornerDownLeft className="size-3.5" /> to open · ↑↓ to move
              </div>
            </Command>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Item({ children, value, onSelect }: { children: React.ReactNode; value: string; onSelect: () => void }) {
  return (
    <Command.Item
      value={value}
      onSelect={onSelect}
      className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm data-[selected=true]:bg-surface-2 data-[selected=true]:text-text"
    >
      {children}
    </Command.Item>
  );
}
