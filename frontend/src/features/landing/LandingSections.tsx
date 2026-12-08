/** Below-the-fold landing sections — a separate chunk so motion stays off the first paint. */
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import {
  BellRing,
  Building2,
  Camera,
  CheckCircle2,
  Gauge,
  HardHat,
  LineChart,
  QrCode,
  ScanLine,
  ShieldCheck,
  Users,
  Wrench,
} from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "@/app/providers";
import { LiquidGauge } from "@/components/LiquidGauge";
import { Magnetic, MotionProvider, Reveal } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { computeHealthScore, DEDUCTIONS } from "@/lib/score";
import { cn } from "@/lib/utils";

export function SectionProvider({ children }: { children: React.ReactNode }) {
  return <MotionProvider>{children}</MotionProvider>;
}

/* ------------------------------------------------------------------ how it works */
const STEPS = [
  { n: "01", title: "Scan", icon: QrCode, text: "Every site has a QR plate. Open your phone camera or the app scanner — no typing site names.", points: ["Works on any phone browser", "Site picker if the QR is damaged"] },
  { n: "02", title: "Log", icon: Camera, text: "Six tap-to-flip checks, pH and turbidity, one photo. Under a minute, even offline near the site.", points: ["Live score while you tap", "Saved on your phone when there's no signal"] },
  { n: "03", title: "Fix", icon: Wrench, text: "Poor sites raise a complaint automatically, maintenance is notified, and it escalates if not fixed in 48 h.", points: ["No duplicate complaints", "Before / after photo proof"] },
];

export function HowItWorks() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const lineScale = useTransform(scrollYProgress, [0.15, 0.6], [0, 1]);
  return (
    <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6" ref={ref}>
      <Reveal>
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">How it works</p>
        <h2 className="mt-2 max-w-2xl text-4xl font-bold sm:text-5xl">Scan → Log → Fix</h2>
        <p className="mt-3 max-w-2xl text-lg text-muted">Verbal reports and WhatsApp messages get lost. AquaTrace keeps a record for every site, every time.</p>
      </Reveal>
      <div className="relative mt-12">
        <motion.div className="absolute left-0 right-0 top-[2.1rem] hidden h-0.5 origin-left bg-gradient-to-r from-primary via-primary-2 to-transparent md:block" style={{ scaleX: reduce ? 1 : lineScale }} aria-hidden />
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <Reveal key={s.n} delay={i * 0.12}>
              <motion.article whileHover={{ y: -6 }} className="glass relative h-full rounded-3xl p-6">
                <div className="flex items-center gap-3">
                  <span className="grid size-[4.2rem] place-items-center rounded-2xl bg-aqua-gradient text-[#03222b] shadow-lg shadow-cyan-500/30">
                    <s.icon className="size-8" />
                  </span>
                  <span className="font-display text-5xl font-bold text-border-strong">{s.n}</span>
                </div>
                <h3 className="mt-5 text-2xl font-bold">{s.title}</h3>
                <p className="mt-2 text-muted">{s.text}</p>
                <ul className="mt-4 space-y-1.5 text-sm">
                  {s.points.map((p) => (
                    <li key={p} className="flex items-center gap-2">
                      <CheckCircle2 className="size-4 text-good" /> {p}
                    </li>
                  ))}
                </ul>
              </motion.article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ scoring demo */
export function Scoring() {
  const [on, setOn] = useState<Record<string, boolean>>({ smell: true, floating_waste: true });
  const result = computeHealthScore({
    blockage: !!on.blockage,
    larvae: !!on.larvae,
    stagnation: !!on.stagnation,
    smell: !!on.smell,
    floating_waste: !!on.floating_waste,
    colour_abnormal: !!on.colour_abnormal,
    ph_value: on.ph ? 9.2 : 7.2,
    turbidity: on.turbidity ? "Very turbid" : "Clear",
  });
  return (
    <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
      <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-2">
        <Reveal>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">How scoring works</p>
          <h2 className="mt-2 text-4xl font-bold sm:text-5xl">Start at 10. Subtract what's wrong.</h2>
          <p className="mt-3 text-lg text-muted">
            <strong className="text-good">8–10 Good</strong> · <strong className="text-moderate">5–7 Moderate</strong> · <strong className="text-poor">0–4 Poor</strong>. A Poor site raises a complaint automatically. Try it — tap the problems:
          </p>
          <div className="mt-6 grid grid-cols-2 gap-2">
            {DEDUCTIONS.map((d) => (
              <motion.button
                key={d.key}
                whileTap={{ scale: 0.96 }}
                aria-pressed={!!on[d.key]}
                onClick={() => setOn((o) => ({ ...o, [d.key]: !o[d.key] }))}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left text-sm transition-colors",
                  on[d.key] ? "border-poor/50 bg-poor-bg text-text" : "border-border bg-surface-2 text-muted hover:text-text",
                )}
              >
                <span>{d.label}</span>
                <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-bold", on[d.key] ? "bg-poor text-white" : "bg-surface-solid")}>−{d.points}</span>
              </motion.button>
            ))}
          </div>
        </Reveal>
        <Reveal delay={0.1} className="flex flex-col items-center">
          <LiquidGauge score={result.score} status={result.status} size={260} />
          <AnimatePresence mode="wait">
            <motion.p key={result.status} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="mt-5 text-center text-muted">
              {result.status === "Poor" ? "Complaint raised · maintenance notified" : result.status === "Moderate" ? "Watch list — log again soon" : "Healthy site"}
            </motion.p>
          </AnimatePresence>
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ roles */
export function Roles() {
  const roles = [
    { icon: Users, title: "Students & volunteers", text: "Scan, log, build a streak. Eco Club and NSS volunteers get a contribution record." },
    { icon: HardHat, title: "Maintenance staff", text: "A mobile task list with live countdowns. Start work, upload an after-photo, done." },
    { icon: Building2, title: "Facility in-charge", text: "Live dashboard, campus map, Kanban board and monthly reports on sites and delays." },
  ];
  return (
    <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {roles.map((r, i) => (
          <Reveal key={r.title} delay={i * 0.08}>
            <div className="glass h-full rounded-3xl p-6">
              <r.icon className="size-7 text-primary" />
              <h3 className="mt-4 text-xl font-bold">{r.title}</h3>
              <p className="mt-2 text-muted">{r.text}</p>
            </div>
          </Reveal>
        ))}
      </div>
      <Reveal className="mt-5">
        <div className="glass grid grid-cols-1 gap-4 rounded-3xl p-6 text-sm sm:grid-cols-4">
          {[
            [BellRing, "Email + in-app alerts"],
            [Gauge, "Automatic health score"],
            [LineChart, "Repeat problem spots"],
            [ShieldCheck, "College-email sign-in"],
          ].map(([Icon, label]) => {
            const I = Icon as typeof BellRing;
            return (
              <p key={label as string} className="flex items-center gap-2 font-medium">
                <I className="size-5 text-primary" /> {label as string}
              </p>
            );
          })}
        </div>
      </Reveal>
    </section>
  );
}

/* ------------------------------------------------------------------ SDG */
export function Sdg() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
      <Reveal>
        <div className="relative overflow-hidden rounded-3xl bg-[#04111f] p-8 text-white sm:p-12">
          <div className="absolute -right-20 -top-20 size-80 rounded-full bg-[#fd6925]/30 blur-3xl" aria-hidden />
          <div className="absolute -bottom-24 left-10 size-72 rounded-full bg-cyan-500/30 blur-3xl" aria-hidden />
          <div className="relative grid grid-cols-1 items-center gap-8 md:grid-cols-[auto_1fr]">
            <div className="grid size-28 place-items-center rounded-2xl bg-[#fd6925] text-center font-display font-bold leading-tight text-white">
              <span>
                <span className="block text-4xl">9</span>
                <span className="text-[10px] uppercase tracking-wider">Industry, Innovation &amp; Infrastructure</span>
              </span>
            </div>
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-cyan-300">UN Sustainable Development Goal 9</p>
              <h2 className="mt-2 text-3xl font-bold sm:text-4xl">Resilient campus infrastructure, built on data.</h2>
              <p className="mt-3 max-w-2xl text-white/75">
                Healthy drainage prevents water-logging, mosquito breeding and damage to buildings. A shared log turns scattered complaints into maintenance you can plan — and supports SDG 6 (clean water &amp; sanitation) too.
              </p>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

export function FinalCta() {
  const { user } = useAuth();
  return (
    <section className="mx-auto max-w-3xl px-4 pb-24 pt-8 text-center sm:px-6">
      <Reveal>
        <h2 className="text-4xl font-bold sm:text-5xl">Seen a blocked drain today?</h2>
        <p className="mt-3 text-lg text-muted">It takes less than a minute to report — and it actually gets fixed.</p>
        <div className="mt-8 flex justify-center">
          <Magnetic>
            <Button asChild size="lg">
              <Link to={user ? "/scan" : "/register"}>
                <ScanLine /> {user ? "Scan a site now" : "Create your account"}
              </Link>
            </Button>
          </Magnetic>
        </div>
      </Reveal>
    </section>
  );
}
