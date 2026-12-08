/** Route table. Every page is code-split with route-level `lazy`. */
import { createBrowserRouter, Outlet, type RouteObject } from "react-router";
import { api } from "@/lib/api";
import { qk, queryClient } from "@/lib/queryClient";
import type { Site } from "@/lib/types";
import { RouteError } from "@/routes/RouteError";
import { FullScreenLoader, RequireAuth, RoleHome } from "./guards";

type Loader = () => Promise<{ default: React.ComponentType }>;
const page = (load: Loader): Pick<RouteObject, "lazy"> => ({
  lazy: async () => ({ Component: (await load()).default }),
});

const routes: RouteObject[] = [
  {
    errorElement: <RouteError />,
    hydrateFallbackElement: <FullScreenLoader />,
    children: [
      { index: true, ...page(() => import("@/features/landing/LandingPage")) },
      {
        lazy: async () => ({ Component: (await import("./PublicLayout")).PublicLayout }),
        children: [
          { path: "login", ...page(() => import("@/features/auth/LoginPage")) },
          { path: "register", ...page(() => import("@/features/auth/RegisterPage")) },
          { path: "about", ...page(() => import("@/features/about/AboutPage")) },
        ],
      },
      { path: "app", element: <RoleHome /> },
      {
        // The authenticated shell is its own chunk so the landing page stays light.
        lazy: async () => {
          const { AppShell } = await import("./AppShell");
          return {
            Component: () => (
              <RequireAuth>
                <AppShell />
              </RequireAuth>
            ),
          };
        },
        children: [
          { path: "home", ...page(() => import("@/features/logs/StudentHome")) },
          { path: "scan", ...page(() => import("@/features/logs/ScanPage")) },
          {
            path: "log/:siteId",
            ...page(() => import("@/features/logs/LogFormPage")),
            // Start fetching the site while the page code downloads (no waterfall).
            loader: ({ params }) => {
              const id = (params.siteId ?? "").toUpperCase();
              void queryClient.prefetchQuery({ queryKey: qk.site(id), queryFn: () => api<Site>(`/sites/${id}`), retry: false });
              return null;
            },
          },
          { path: "sites/:siteId", ...page(() => import("@/features/sites/SiteHistoryPage")) },
          { path: "map", ...page(() => import("@/features/map/MapPage")) },
          {
            element: (
              <RequireAuth roles={["Staff"]}>
                <Outlet />
              </RequireAuth>
            ),
            children: [{ path: "tasks", ...page(() => import("@/features/complaints/MyTasksPage")) }],
          },
          {
            element: (
              <RequireAuth roles={["Admin"]}>
                <Outlet />
              </RequireAuth>
            ),
            children: [
              { path: "dashboard", ...page(() => import("@/features/dashboard/DashboardPage")) },
              { path: "complaints", ...page(() => import("@/features/complaints/ComplaintsPage")) },
              { path: "reports", ...page(() => import("@/features/reports/ReportsPage")) },
              { path: "admin/sites", ...page(() => import("@/features/sites/SitesAdminPage")) },
              { path: "admin/sites/print", ...page(() => import("@/features/sites/QrPrintPage")) },
              { path: "admin/users", ...page(() => import("@/features/users/UsersPage")) },
            ],
          },
        ],
      },
      { path: "*", ...page(() => import("@/routes/NotFound")) },
    ],
  },
];

export const router = createBrowserRouter(routes);
