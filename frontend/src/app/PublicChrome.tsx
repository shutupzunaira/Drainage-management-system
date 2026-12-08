/** Public header/footer — no motion import, so the landing page's first paint stays light. */
import { Link, NavLink } from "react-router";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAuth } from "./providers";

export function PublicHeader({ transparent }: { transparent?: boolean }) {
  const { user } = useAuth();
  return (
    <header className={cn("sticky top-0 z-40", transparent ? "bg-transparent" : "border-b border-border bg-bg/70 backdrop-blur-xl")}>
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
        <Logo />
        <nav className="ml-6 hidden items-center gap-1 text-sm font-medium text-muted md:flex" aria-label="Site">
          <a href="/#how" className="rounded-lg px-3 py-2 hover:text-text">
            How it works
          </a>
          <a href="/#scoring" className="rounded-lg px-3 py-2 hover:text-text">
            Scoring
          </a>
          <NavLink to="/about" className={({ isActive }) => cn("rounded-lg px-3 py-2 hover:text-text", isActive && "text-text")}>
            About
          </NavLink>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          {user ? (
            <Button asChild size="sm">
              <Link to="/app">Open app</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
                <Link to="/login">Log in</Link>
              </Button>
              <Button asChild size="sm">
                <Link to="/register">Get started</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-10 text-sm text-muted sm:px-6 md:grid-cols-3">
        <div>
          <Logo />
          <p className="mt-3 max-w-xs">
            Campus Water Body &amp; Drainage Health Log Portal — Dept. of CSE, BMS Institute of Technology and Management, Bengaluru.
            Software Engineering CCA 2026-27.
          </p>
        </div>
        <div>
          <p className="mb-2 font-semibold text-text">Built with</p>
          <p>
            Flask, React, html5-qrcode, Leaflet, map data ©{" "}
            <a className="underline hover:text-text" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
              OpenStreetMap contributors
            </a>
            , Recharts, Framer Motion.
          </p>
        </div>
        <div>
          <p className="mb-2 font-semibold text-text">Supports</p>
          <p>UN SDG 9 — Industry, Innovation &amp; Infrastructure · SDG 6 — Clean Water &amp; Sanitation.</p>
          <Link to="/about" className="mt-2 inline-block text-primary hover:underline">
            Meet the team →
          </Link>
        </div>
      </div>
    </footer>
  );
}
