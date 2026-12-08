import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { LogoMark } from "@/components/Logo";
import type { Role } from "@/lib/types";
import { homeFor } from "@/lib/utils";
import { useAuth } from "./providers";

export function FullScreenLoader() {
  return (
    <div className="grid min-h-dvh place-items-center" aria-busy="true" aria-label="Loading">
      <div className="relative">
        <span className="absolute inset-0 rounded-2xl bg-primary/40 animate-pulse-ring" />
        <LogoMark className="relative size-14" />
      </div>
    </div>
  );
}

/** Requires a session; optionally a role. The API is still the real guard (403). */
export function RequireAuth({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullScreenLoader />;
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  if (roles && !roles.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />;
  return <>{children}</>;
}

export function RoleHome() {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  return <Navigate to={user ? homeFor(user.role) : "/login"} replace />;
}
