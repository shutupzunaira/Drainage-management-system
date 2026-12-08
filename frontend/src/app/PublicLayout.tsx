import { Outlet } from "react-router";
import { Backdrop } from "@/components/Backdrop";
import { MotionProvider } from "@/components/motion";
import { PublicFooter, PublicHeader } from "./PublicChrome";

export function PublicLayout() {
  return (
    <MotionProvider>
      <div className="flex min-h-dvh flex-col">
        <Backdrop />
        <PublicHeader />
        <main id="main" className="flex-1">
          <Outlet />
        </main>
        <PublicFooter />
      </div>
    </MotionProvider>
  );
}
