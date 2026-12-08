import { QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, AUTH_EXPIRED_EVENT, setCsrfToken } from "@/lib/api";
import { flushQueue, pendingLogs, QUEUE_EVENT } from "@/lib/offlineQueue";
import { qk, queryClient } from "@/lib/queryClient";
import type { PublicConfig, User } from "@/lib/types";

/* Sonner loads after first paint; toast() calls made earlier are simply queued by the import. */
const Toaster = lazy(() => import("sonner").then((m) => ({ default: m.Toaster })));
const toast = {
  info: (msg: string) => void import("sonner").then((m) => m.toast.info(msg)),
  message: (msg: string) => void import("sonner").then((m) => m.toast.message(msg)),
  success: (msg: string, opts?: { description?: string }) => void import("sonner").then((m) => m.toast.success(msg, opts)),
  error: (msg: string, opts?: { description?: string }) => void import("sonner").then((m) => m.toast.error(msg, opts)),
};

/* ------------------------------------------------------------------ theme */
type Theme = "dark" | "light";
const ThemeCtx = createContext<{ theme: Theme; toggle: () => void }>({ theme: "dark", toggle: () => {} });

function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(
    () => (document.documentElement.dataset.theme as Theme | undefined) ?? "dark",
  );
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#04111f" : "#eef7fa");
    try {
      localStorage.setItem("aquatrace-theme", theme);
    } catch {
      /* private mode */
    }
  }, [theme]);
  const toggle = useCallback(() => setTheme((t) => (t === "dark" ? "light" : "dark")), []);
  return <ThemeCtx.Provider value={{ theme, toggle }}>{children}</ThemeCtx.Provider>;
}
export const useTheme = () => useContext(ThemeCtx);

/* ------------------------------------------------------------------ auth */
interface AuthState {
  user: User | null;
  loading: boolean;
  login: (email_id: string, password: string) => Promise<User>;
  register: (values: Record<string, unknown>) => Promise<User>;
  logout: () => Promise<void>;
  refetch: () => void;
}
const AuthCtx = createContext<AuthState | null>(null);

interface AuthResponse {
  user: User;
  csrf?: { access?: string | null };
}

function AuthProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const me = useQuery({
    queryKey: qk.me,
    queryFn: async () => {
      // /auth/session is always 200: user, silently renewed user, or null.
      const res = await api<{ user: User | null; csrf?: { access?: string | null } | null }>("/auth/session");
      setCsrfToken(res.csrf?.access);
      return res.user;
    },
    staleTime: 5 * 60_000,
    retry: 1,
  });

  useEffect(() => {
    const onExpired = () => {
      if (client.getQueryData(qk.me)) {
        client.setQueryData(qk.me, null);
        toast.info("Your session ended. Please log in again.");
      }
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
  }, [client]);

  const value = useMemo<AuthState>(() => {
    // Forget the previous user's cached data, but keep the session query (its observer must survive).
    const dropUserData = () => client.removeQueries({ predicate: (q) => q.queryKey[0] !== qk.me[0] && q.queryKey[0] !== qk.config[0] });
    return {
      user: me.data ?? null,
      loading: me.isPending,
      refetch: () => void me.refetch(),
      login: async (email_id, password) => {
        const res = await api<AuthResponse>("/auth/login", { json: { email_id, password } });
        setCsrfToken(res.csrf?.access);
        dropUserData();
        client.setQueryData(qk.me, res.user);
        return res.user;
      },
      register: async (values) => {
        const res = await api<AuthResponse>("/auth/register", { json: values });
        setCsrfToken(res.csrf?.access);
        client.setQueryData(qk.me, res.user);
        return res.user;
      },
      logout: async () => {
        try {
          await api("/auth/logout", { method: "POST" });
        } finally {
          dropUserData();
          client.setQueryData(qk.me, null);
        }
      },
    };
  }, [me, client]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error("useAuth outside AuthProvider");
  return ctx;
}

/* ------------------------------------------------------------------ config */
export function usePublicConfig() {
  return useQuery({
    queryKey: qk.config,
    queryFn: () => api<PublicConfig>("/public/config"),
    staleTime: Infinity,
  });
}

/* ------------------------------------------------------------------ offline sync */
const PendingCtx = createContext<{ count: number; syncing: boolean; sync: () => void }>({
  count: 0,
  syncing: false,
  sync: () => {},
});

function OfflineSyncProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const [count, setCount] = useState(0);
  const [syncing, setSyncing] = useState(false);

  const refresh = useCallback(async () => setCount((await pendingLogs()).length), []);
  const sync = useCallback(async () => {
    if (!navigator.onLine) return;
    const items = await pendingLogs();
    if (!items.length) return;
    setSyncing(true);
    try {
      const uploaded = await flushQueue((res, item) => {
        toast.success(`Uploaded your saved log for ${item.site_id}`, {
          description: res.complaint_created ? `Complaint #${res.complaint?.complaint_id} raised.` : undefined,
        });
      });
      if (uploaded) {
        client.invalidateQueries({ queryKey: qk.myLogs });
        client.invalidateQueries({ queryKey: ["sites"] });
      }
    } finally {
      setSyncing(false);
      refresh();
    }
  }, [client, refresh]);

  useEffect(() => {
    refresh();
    const onChange = (e: Event) => {
      refresh();
      const detail = (e as CustomEvent).detail as { message?: string; failed?: { site_id: string } } | undefined;
      if (detail?.message) toast.error(`A saved log for ${detail.failed?.site_id} was rejected`, { description: detail.message });
    };
    const onOnline = () => {
      toast.message("Back online — uploading saved logs…");
      sync();
    };
    window.addEventListener(QUEUE_EVENT, onChange);
    window.addEventListener("online", onOnline);
    const timer = window.setInterval(sync, 60_000);
    const first = window.setTimeout(sync, 2500);
    return () => {
      window.removeEventListener(QUEUE_EVENT, onChange);
      window.removeEventListener("online", onOnline);
      clearInterval(timer);
      clearTimeout(first);
    };
  }, [refresh, sync]);

  return <PendingCtx.Provider value={{ count, syncing, sync }}>{children}</PendingCtx.Provider>;
}
export const usePendingUploads = () => useContext(PendingCtx);

/* ------------------------------------------------------------------ root */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <OfflineSyncProvider>
            {children}
            <ThemedToaster />
          </OfflineSyncProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

function ThemedToaster() {
  const { theme } = useTheme();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 1200);
    return () => clearTimeout(t);
  }, []);
  if (!ready) return null;
  return (
    <Suspense fallback={null}>
    <Toaster
      theme={theme}
      position="top-center"
      richColors
      closeButton
      toastOptions={{ className: "!font-sans", style: { borderRadius: "14px" } }}
    />
    </Suspense>
  );
}
