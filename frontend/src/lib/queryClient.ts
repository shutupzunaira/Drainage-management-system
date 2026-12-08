import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "./api";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 10 * 60_000,
      refetchOnWindowFocus: true,
      retry: (count, error) => {
        const status = (error as ApiError)?.status;
        if (status && status >= 400 && status < 500) return false;
        return count < 2;
      },
    },
    mutations: { retry: false },
  },
});

export const qk = {
  me: ["me"] as const,
  config: ["public-config"] as const,
  stats: ["public-stats"] as const,
  sites: (params?: Record<string, unknown>) => ["sites", params ?? {}] as const,
  site: (id: string) => ["site", id] as const,
  siteHistory: (id: string) => ["site-history", id] as const,
  myLogs: ["my-logs"] as const,
  complaints: (params?: Record<string, unknown>) => ["complaints", params ?? {}] as const,
  complaint: (id: number) => ["complaint", id] as const,
  staff: ["staff"] as const,
  users: ["users"] as const,
  notifications: ["notifications"] as const,
  dashboard: ["dashboard"] as const,
  report: (y: number, m: number) => ["report", y, m] as const,
};
