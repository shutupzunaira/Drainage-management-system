import { motion } from "motion/react";
import type { ReactNode } from "react";
import { LogoMark } from "@/components/Logo";

export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle: ReactNode; children: ReactNode; footer: ReactNode }) {
  return (
    <div className="mx-auto grid grid-cols-1 min-h-[calc(100dvh-4rem)] max-w-6xl items-center gap-10 px-4 py-10 md:grid-cols-[1.05fr_1fr] md:px-6">
      <motion.div
        className="hidden md:block"
        initial={{ opacity: 0, x: -24 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ type: "spring", stiffness: 200, damping: 26 }}
      >
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">BMSIT&amp;M · Campus Water Health</p>
        <h2 className="mt-3 text-5xl font-bold leading-[1.05]">
          Every drain, <span className="text-gradient">logged and fixed</span> within 48 hours.
        </h2>
        <p className="mt-4 max-w-md text-lg text-muted">
          Scan the QR at a site, tick a short checklist, add a photo. AquaTrace scores it and gets maintenance moving.
        </p>
        <div className="mt-8 flex gap-3">
          {["Scan", "Log", "Fix"].map((s, i) => (
            <motion.div
              key={s}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 + i * 0.1 }}
              className="glass rounded-2xl px-5 py-3 font-display text-lg font-semibold"
            >
              <span className="mr-2 text-primary">{i + 1}</span>
              {s}
            </motion.div>
          ))}
        </div>
      </motion.div>
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 240, damping: 26 }}
        className="glass-strong mx-auto w-full max-w-md rounded-3xl p-6 sm:p-8"
      >
        <LogoMark className="size-11" />
        <h1 className="mt-5 text-2xl font-bold">{title}</h1>
        <p className="mt-1 text-muted">{subtitle}</p>
        <div className="mt-6">{children}</div>
        <div className="mt-6 text-center text-sm text-muted">{footer}</div>
      </motion.div>
    </div>
  );
}
