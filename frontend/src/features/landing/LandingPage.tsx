/**
 * Public landing — immersive scroll story.
 * Performance: the hero and live stats use only CSS animation (no motion library), so
 * the first paint ships just React + router. Below-the-fold sections (which use motion)
 * are a separate chunk mounted as they approach the viewport, the WebGL hero loads on
 * idle on capable desktops, and Lenis smooth scroll loads after mount.
 */
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, ClipboardCheck, QrCode, ScanLine, Timer } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { Link } from "react-router";
import { PublicFooter, PublicHeader } from "@/app/PublicChrome";
import { useAuth } from "@/app/providers";
import { Backdrop } from "@/components/Backdrop";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { isLowEndDevice, prefersReducedMotion, supportsWebGL } from "@/lib/device";
import { qk } from "@/lib/queryClient";
import type { PublicStats } from "@/lib/types";
import { cn } from "@/lib/utils";

const HeroScene = lazy(() => import("./HeroScene"));
const sections = () => import("./LandingSections");
const section = (name: "HowItWorks" | "Scoring" | "Roles" | "Sdg" | "FinalCta") =>
  lazy(async () => {
    const m = await sections();
    const Inner = m[name] as ComponentType;
    const Provider = m.SectionProvider;
    return {
      default: () => (
        <Provider>
          <Inner />
        </Provider>
      ),
    };
  });
const HowItWorks = section("HowItWorks");
const Scoring = section("Scoring");
const Roles = section("Roles");
const Sdg = section("Sdg");
const FinalCta = section("FinalCta");

function useHero3D() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    if (prefersReducedMotion() || isLowEndDevice() || !supportsWebGL()) return;
    // Load after the page is idle so it never competes with LCP.
    const start = () => setEnabled(true);
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(start, { timeout: 2500 });
      return () => window.cancelIdleCallback(id);
    }
    const t = setTimeout(start, 1200);
    return () => clearTimeout(t);
  }, []);
  return enabled;
}

function useLenis() {
  useEffect(() => {
    if (prefersReducedMotion() || window.matchMedia("(pointer: coarse)").matches) return;
    let raf = 0;
    let lenis: { raf: (t: number) => void; destroy: () => void } | null = null;
    let cancelled = false;
    import("lenis").then(({ default: Lenis }) => {
      if (cancelled) return;
      lenis = new Lenis({ lerp: 0.1, smoothWheel: true, anchors: true });
      const loop = (t: number) => {
        lenis?.raf(t);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      lenis?.destroy();
    };
  }, []);
}

export default function LandingPage() {
  useLenis();
  return (
    <div className="min-h-dvh overflow-x-clip">
      <Backdrop />
      <PublicHeader transparent />
      <main id="main">
        <Hero />
        <Stats />
        <WhenNear id="how" minHeight={760}>
          <HowItWorks />
        </WhenNear>
        <WhenNear id="scoring" minHeight={640}>
          <Scoring />
        </WhenNear>
        <WhenNear minHeight={520}>
          <Roles />
        </WhenNear>
        <WhenNear minHeight={420}>
          <Sdg />
        </WhenNear>
        <WhenNear minHeight={300}>
          <FinalCta />
        </WhenNear>
      </main>
      <PublicFooter />
    </div>
  );
}

/**
 * Mounts a below-the-fold section only when it approaches the viewport. The wrapper
 * keeps the anchor id and reserves height so links like /#how still land correctly.
 */
function WhenNear({ id, minHeight, children }: { id?: string; minHeight: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(() => !!id && window.location.hash === `#${id}`);
  useEffect(() => {
    if (show || !ref.current) return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setShow(true), { rootMargin: "120px 0px" });
    io.observe(ref.current);
    const onHash = () => id && window.location.hash === `#${id}` && setShow(true);
    window.addEventListener("hashchange", onHash);
    return () => {
      io.disconnect();
      window.removeEventListener("hashchange", onHash);
    };
  }, [show, id]);
  return (
    <div ref={ref} id={id} className="scroll-mt-20" style={show ? undefined : { minHeight }}>
      {show && <Suspense fallback={<div style={{ minHeight }} />}>{children}</Suspense>}
    </div>
  );
}

/* ------------------------------------------------------------------ hero */
function StaticWater() {
  return (
    <svg className="absolute inset-x-0 bottom-0 h-[55%] w-full" viewBox="0 0 1440 500" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id="sw" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#22d3ee" stopOpacity="0.28" />
          <stop offset="1" stopColor="#04111f" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M0 120 C 240 60 480 180 720 120 S 1200 60 1440 120 V500 H0Z" fill="url(#sw)" />
      <path d="M0 190 C 260 140 520 240 760 190 S 1220 140 1440 190 V500 H0Z" fill="url(#sw)" opacity="0.7" />
      {[0, 1, 2].map((i) => (
        <ellipse
          key={i}
          className="hero-ripple"
          style={{ animationDelay: `${i * 1.2}s` }}
          cx="1060"
          cy="140"
          rx={90 + i * 70}
          ry={18 + i * 14}
          fill="none"
          stroke="#67e8f9"
          strokeOpacity={0.35 - i * 0.1}
        />
      ))}
    </svg>
  );
}

function Hero() {
  const { user } = useAuth();
  const enabled3D = useHero3D();
  const [ready, setReady] = useState(false);
  const words = ["Every", "drain", "on", "campus,"];

  return (
    <section className="relative -mt-16 flex min-h-[92dvh] items-center overflow-hidden pt-16">
      <div className="absolute inset-0" aria-hidden>
        <StaticWater />
        {enabled3D && (
          <Suspense fallback={null}>
            <div className={cn("absolute inset-0 transition-opacity duration-1000", ready ? "opacity-100" : "opacity-0")}>
              <HeroScene onReady={() => setReady(true)} />
            </div>
          </Suspense>
        )}
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[var(--bg)] to-transparent" />
      </div>

      {/* Scroll-linked parallax via CSS scroll-driven animations (.hero-parallax). */}
      <div className="hero-parallax relative mx-auto w-full max-w-7xl px-4 sm:px-6">
        <p className="hero-rise glass inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-primary">
          <span className="relative size-2 rounded-full bg-primary">
            <span className="absolute inset-0 rounded-full bg-primary animate-pulse-ring" />
          </span>
          BMSIT&amp;M · Campus Water Health
        </p>
        <h1 className="mt-5 max-w-4xl text-5xl font-bold leading-[1.02] sm:text-6xl lg:text-7xl">
          {words.map((w, i) => (
            <span key={i} className="hero-word mr-[0.25em] inline-block" style={{ animationDelay: `${i * 55}ms` }}>
              {w}
            </span>
          ))}
          <br />
          <span className="hero-word text-gradient inline-block" style={{ animationDelay: "240ms" }}>
            logged &amp; fixed in 48 hours.
          </span>
        </h1>
        <p className="hero-rise mt-5 max-w-xl text-lg text-muted sm:text-xl" style={{ animationDelay: "300ms" }}>
          Scan the QR at any drain, manhole, sump, rainwater pit or pond. Tick a 6-item checklist, snap a photo — AquaTrace scores the
          site and gets maintenance moving.
        </p>
        <div className="hero-rise mt-8 flex flex-wrap items-center gap-3" style={{ animationDelay: "380ms" }}>
          <Button asChild size="lg" className="transition-[transform,box-shadow] hover:-translate-y-0.5">
            <Link to={user ? "/scan" : "/register"}>
              <ScanLine /> {user ? "Scan a site" : "Start logging"}
            </Link>
          </Button>
          <Button asChild size="lg" variant="secondary" className="transition-transform hover:-translate-y-0.5">
            <Link to={user ? "/app" : "/login"}>
              {user ? "Open dashboard" : "Log in"} <ArrowRight />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ stats */
/** Lightweight count-up (rAF + IntersectionObserver, writes to the DOM directly). */
function Counter({ value, suffix = "" }: { value: number | null; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || value === null) return;
    if (prefersReducedMotion()) {
      el.textContent = `${value}${suffix}`;
      return;
    }
    let raf = 0;
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / 1100);
        const eased = 1 - Math.pow(1 - t, 4);
        el.textContent = `${Math.round(value * eased)}${suffix}`;
        if (t < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [value, suffix]);
  return (
    <span ref={ref} className="tabular-nums">
      {value === null ? "—" : `0${suffix}`}
    </span>
  );
}

function Stats() {
  const stats = useQuery({ queryKey: qk.stats, queryFn: () => api<PublicStats>("/public/stats"), staleTime: 60_000 });
  const s = stats.data;
  const items = [
    { label: "Sites monitored", value: s?.sites_monitored, icon: QrCode },
    { label: "Logs this month", value: s?.logs_this_month, icon: ClipboardCheck },
    { label: "Issues resolved", value: s?.issues_resolved, icon: CheckCircle2 },
    { label: "Fix-by deadline", value: 48, icon: Timer, suffix: " h" },
  ];
  return (
    <section className="relative mx-auto -mt-10 max-w-7xl px-4 sm:px-6" aria-label="Live statistics">
      <div className="glass grid grid-cols-2 gap-px overflow-hidden rounded-3xl md:grid-cols-4">
        {items.map((it, i) => (
          <div key={it.label} className="hero-rise p-5 sm:p-7" style={{ animationDelay: `${450 + i * 60}ms` }}>
            <it.icon className="size-5 text-primary" />
            <p className="mt-3 font-display text-4xl font-bold sm:text-5xl">
              <Counter value={it.value ?? (stats.isPending ? null : 0)} suffix={it.suffix} />
            </p>
            <p className="mt-1 text-sm text-muted">{it.label}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
