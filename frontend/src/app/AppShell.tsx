/** Authenticated layout: collapsible sidebar (desktop), bottom tab bar (mobile), animated outlet. */
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { DropdownMenu } from "radix-ui";
import {
  ChevronsLeft,
  CloudUpload,
  Command as CommandIcon,
  LogOut,
  MoreHorizontal,
  RotateCcw,
  ScanLine,
} from "lucide-react";
import { cloneElement, useState, type ReactElement } from "react";
import { Link, NavLink, useLocation, useNavigate, useOutlet } from "react-router";
import { toast } from "sonner";
import { Backdrop } from "@/components/Backdrop";
import { MotionProvider } from "@/components/motion";
import { CommandPalette, OPEN_PALETTE_EVENT } from "@/components/CommandPalette";
import { Logo, LogoMark } from "@/components/Logo";
import { NotificationBell } from "@/components/NotificationBell";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { cn, initials } from "@/lib/utils";
import { navFor, type NavItem } from "./nav";
import { useAuth, usePendingUploads, usePublicConfig } from "./providers";

function AnimatedOutlet() {
  const location = useLocation();
  const outlet = useOutlet();
  // Group /complaints?c=1 etc. under the same key so drawers don't remount the page.
  return (
    <AnimatePresence mode="wait" initial={false}>
      {outlet && cloneElement(outlet as ReactElement, { key: location.pathname })}
    </AnimatePresence>
  );
}

export function AppShell() {
  const { user } = useAuth();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("aquatrace-sidebar") === "1");
  if (!user) return null;
  const items = navFor(user.role);

  return (
    <MotionProvider>
    <div className="min-h-dvh">
      <Backdrop />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[80] focus:rounded-lg focus:bg-surface-solid focus:px-3 focus:py-2">
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <motion.aside
        className="no-print fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-border bg-surface/80 backdrop-blur-xl lg:flex"
        animate={{ width: collapsed ? 84 : 256 }}
        transition={{ type: "spring", stiffness: 300, damping: 32 }}
        aria-label="Main navigation"
      >
        <div className="flex h-16 items-center px-5">{collapsed ? <LogoMark /> : <Logo to="/app" />}</div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
          <LayoutGroup id="sidebar">
            {items.map((item) => (
              <SideLink key={item.to + item.label} item={item} collapsed={collapsed} />
            ))}
          </LayoutGroup>
        </nav>
        <div className="space-y-2 p-3">
          <button
            onClick={() => {
              const next = !collapsed;
              setCollapsed(next);
              localStorage.setItem("aquatrace-sidebar", next ? "1" : "0");
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-muted hover:bg-surface-2 hover:text-text"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <motion.span animate={{ rotate: collapsed ? 180 : 0 }}>
              <ChevronsLeft className="size-5" />
            </motion.span>
            {!collapsed && "Collapse"}
          </button>
        </div>
      </motion.aside>

      <div className={cn("transition-[padding] duration-300", collapsed ? "lg:pl-[84px]" : "lg:pl-64")}>
        <TopBar />
        <main id="main" className="mx-auto w-full max-w-7xl px-4 pb-28 pt-4 sm:px-6 lg:pb-12 lg:pt-6">
          <AnimatedOutlet />
        </main>
      </div>

      <MobileTabBar items={items} />
      <CommandPalette />
    </div>
    </MotionProvider>
  );
}

function SideLink({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  return (
    <NavLink
      to={item.to}
      end={item.to === "/home"}
      title={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        cn(
          "relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition-colors",
          isActive ? "text-text" : "text-muted hover:bg-surface-2 hover:text-text",
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <motion.span
              layoutId="sidebar-active"
              className="absolute inset-0 rounded-xl bg-surface-2 ring-1 ring-border-strong"
              transition={{ type: "spring", stiffness: 420, damping: 34 }}
            />
          )}
          <item.icon className={cn("relative size-5 shrink-0", isActive && "text-primary")} />
          {!collapsed && <span className="relative truncate">{item.label}</span>}
        </>
      )}
    </NavLink>
  );
}

function TopBar() {
  const { user, logout } = useAuth();
  const { count, syncing, sync } = usePendingUploads();
  const navigate = useNavigate();
  const config = usePublicConfig();
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  if (!user) return null;

  const doReset = async () => {
    setResetting(true);
    try {
      await api("/admin/reset-demo", { method: "POST" });
      toast.success("Demo data reset. Log in again with Demo@123.");
      await logout();
      navigate("/login");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setResetting(false);
      setConfirmReset(false);
    }
  };

  return (
    <header className="no-print sticky top-0 z-30 border-b border-border bg-bg/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-4 sm:px-6">
        <div className="lg:hidden">
          <Logo to="/app" compact />
        </div>
        <button
          onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE_EVENT))}
          className="ml-1 hidden h-10 min-w-64 items-center gap-2 rounded-xl border border-border bg-surface-2 px-3 text-sm text-subtle hover:border-border-strong md:flex"
        >
          <CommandIcon className="size-4" /> Search sites, complaints…
          <kbd className="ml-auto rounded-md border border-border px-1.5 text-xs">⌘K</kbd>
        </button>
        <div className="ml-auto flex items-center gap-1">
          <AnimatePresence>
            {count > 0 && (
              <motion.button
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                onClick={sync}
                className="flex h-10 items-center gap-2 rounded-xl bg-moderate-bg px-3 text-sm font-semibold text-moderate"
                aria-label={`${count} log${count > 1 ? "s" : ""} waiting to upload. Tap to retry.`}
              >
                <motion.span animate={syncing ? { y: [0, -3, 0] } : {}} transition={{ repeat: Infinity, duration: 0.9 }}>
                  <CloudUpload className="size-4" />
                </motion.span>
                {count} pending
              </motion.button>
            )}
          </AnimatePresence>
          <button
            onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE_EVENT))}
            className="grid size-10 place-items-center rounded-xl text-muted hover:bg-surface-2 md:hidden"
            aria-label="Search"
          >
            <CommandIcon className="size-5" />
          </button>
          <ThemeToggle />
          <NotificationBell />
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button className="ml-1 flex items-center gap-2 rounded-xl p-1 pr-2 hover:bg-surface-2" aria-label="Account menu">
                <span className="grid size-8 place-items-center rounded-lg bg-aqua-gradient text-xs font-bold text-[#03222b]">
                  {initials(user.name)}
                </span>
                <span className="hidden text-left leading-tight sm:block">
                  <span className="block max-w-36 truncate text-sm font-semibold">{user.name}</span>
                  <span className="block text-xs text-muted">{user.role}</span>
                </span>
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content align="end" sideOffset={8} className="glass-strong z-50 min-w-56 rounded-2xl p-1.5">
                <div className="px-3 py-2">
                  <p className="text-sm font-semibold">{user.name}</p>
                  <p className="text-xs text-muted">{user.email_id}</p>
                </div>
                <DropdownMenu.Separator className="my-1 h-px bg-border" />
                {user.role === "Admin" && config.data?.demo_reset_enabled && (
                  <DropdownMenu.Item
                    onSelect={() => setConfirmReset(true)}
                    className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-sm outline-none data-[highlighted]:bg-surface-2"
                  >
                    <RotateCcw className="size-4" /> Reset demo data
                  </DropdownMenu.Item>
                )}
                <DropdownMenu.Item
                  onSelect={async () => {
                    await logout();
                    navigate("/");
                  }}
                  className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-sm text-poor outline-none data-[highlighted]:bg-poor-bg"
                >
                  <LogOut className="size-4" /> Log out
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </div>
      <Dialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="Reset demo data?"
        description="This deletes every user, site, log and complaint, then reloads the demo seed. Everyone is logged out."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmReset(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={resetting} onClick={doReset}>
              Reset everything
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">Use this before a review demo. It cannot be undone.</p>
      </Dialog>
    </header>
  );
}

function MobileTabBar({ items }: { items: NavItem[] }) {
  const [more, setMore] = useState(false);
  const mobile = items.filter((i) => i.mobile && i.to !== "/scan").slice(0, 4);
  const rest = items.filter((i) => !mobile.includes(i) && i.to !== "/scan");
  const left = mobile.slice(0, 2);
  const right = mobile.slice(2, 4);

  return (
    <>
      <nav
        className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-border bg-bg/85 backdrop-blur-xl safe-bottom lg:hidden"
        aria-label="Main navigation"
      >
        <LayoutGroup id="tabbar">
          <div
            className="mx-auto grid h-16 max-w-md items-center"
            style={{ gridTemplateColumns: `repeat(${left.length + right.length + 1 + (right.length < 2 ? 1 : 0)}, minmax(0, 1fr))` }}
          >
            {left.map((i) => (
              <Tab key={i.to} item={i} />
            ))}
            <div className="grid place-items-center">
              <Link
                to="/scan"
                className="-mt-8 grid size-16 place-items-center rounded-full bg-aqua-gradient text-[#03222b] animate-breathe active:scale-95"
                aria-label="Scan QR code"
              >
                <ScanLine className="size-7" />
              </Link>
            </div>
            {right.map((i) => (
              <Tab key={i.to} item={i} />
            ))}
            {right.length < 2 && (
              <button onClick={() => setMore(true)} className="flex flex-col items-center gap-1 text-[11px] font-medium text-muted" aria-label="More pages">
                <MoreHorizontal className="size-5" /> More
              </button>
            )}
          </div>
        </LayoutGroup>
      </nav>
      <Dialog open={more} onOpenChange={setMore} title="More" variant="sheet">
        <div className="grid grid-cols-2 gap-2 pb-2">
          {rest.map((i) => (
            <Link
              key={i.to + i.label}
              to={i.to}
              onClick={() => setMore(false)}
              className="glass flex items-center gap-3 rounded-2xl p-4 font-medium active:scale-[0.98]"
            >
              <i.icon className="size-5 text-primary" /> {i.label}
            </Link>
          ))}
        </div>
      </Dialog>
    </>
  );
}

function Tab({ item }: { item: NavItem }) {
  return (
    <NavLink to={item.to} className="relative flex flex-col items-center gap-1 py-2 text-[11px] font-medium">
      {({ isActive }) => (
        <>
          {isActive && <motion.span layoutId="tab-active" className="absolute -top-px h-0.5 w-8 rounded-full bg-primary" />}
          <motion.span animate={{ scale: isActive ? 1.12 : 1, y: isActive ? -1 : 0 }}>
            <item.icon className={cn("size-5", isActive ? "text-primary" : "text-muted")} />
          </motion.span>
          <span className={isActive ? "text-text" : "text-muted"}>{item.label.replace("Live map", "Map")}</span>
        </>
      )}
    </NavLink>
  );
}
