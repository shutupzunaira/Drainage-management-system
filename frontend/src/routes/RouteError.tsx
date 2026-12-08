import { isRouteErrorResponse, Link, useRouteError } from "react-router";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Backdrop } from "@/components/Backdrop";
import { Button } from "@/components/ui/button";

export function RouteError() {
  const error = useRouteError();
  const chunkFailed = error instanceof Error && /dynamically imported module|Failed to fetch|Importing a module/i.test(error.message);
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : chunkFailed
      ? "A new version of AquaTrace is available, or you're offline."
      : "Something went wrong on this page.";
  return (
    <div className="grid min-h-dvh place-items-center px-6 text-center">
      <Backdrop />
      <div className="glass max-w-md rounded-3xl p-8">
        <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-moderate-bg text-moderate">
          <AlertTriangle className="size-7" />
        </div>
        <h1 className="mt-4 text-2xl font-bold">{message}</h1>
        <p className="mt-2 text-muted">Reload to try again. Logs you saved offline are safe on your phone.</p>
        <div className="mt-6 flex justify-center gap-2">
          <Button onClick={() => window.location.reload()}>
            <RefreshCw /> Reload
          </Button>
          <Button asChild variant="secondary">
            <Link to="/app">Go home</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
