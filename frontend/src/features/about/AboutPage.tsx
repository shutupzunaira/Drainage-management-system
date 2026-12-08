import { motion } from "motion/react";
import { BookOpen, Code2, Database, Presentation } from "lucide-react";
import { Reveal } from "@/components/motion";

const TEAM = [
  { name: "G Lohit Ganesh Naidu", role: "Team Lead, Back End", icon: Code2 },
  { name: "Anjali Singh", role: "Requirements & Documentation", icon: BookOpen },
  { name: "Tejas H K", role: "Database & Testing", icon: Database },
  { name: "Syeda Zunaira", role: "Front End & Presentation", icon: Presentation },
];

const CREDITS: [string, string][] = [
  ["Flask", "https://flask.palletsprojects.com/"],
  ["React", "https://react.dev/"],
  ["html5-qrcode", "https://github.com/mebjas/html5-qrcode"],
  ["Leaflet", "https://leafletjs.com/"],
  ["OpenStreetMap contributors (map data, ODbL)", "https://www.openstreetmap.org/copyright"],
  ["Recharts", "https://recharts.org/"],
  ["Framer Motion", "https://motion.dev/"],
  ["React Three Fiber", "https://r3f.docs.pmnd.rs/"],
  ["Radix UI", "https://www.radix-ui.com/"],
  ["TanStack Query", "https://tanstack.com/query"],
  ["Lenis", "https://lenis.darkroom.engineering/"],
  ["lucide icons", "https://lucide.dev/"],
];

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6">
      <Reveal>
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">About</p>
        <h1 className="mt-2 text-4xl font-bold sm:text-5xl">Campus Water Body &amp; Drainage Health Log Portal</h1>
        <p className="mt-4 max-w-3xl text-lg text-muted">
          A Software Engineering course project (CCA 2026-27), Department of Computer Science &amp; Engineering, BMS Institute of
          Technology and Management, Bengaluru. AquaTrace replaces verbal and WhatsApp reports of blocked drains and stagnant water with a
          traceable log, an automatic health score, and a complaint workflow with a 48-hour deadline.
        </p>
      </Reveal>

      <h2 className="mt-12 text-2xl font-bold">The team</h2>
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {TEAM.map((m, i) => (
          <motion.div
            key={m.name}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.08 }}
            whileHover={{ y: -4 }}
            className="glass flex items-center gap-4 rounded-3xl p-5"
          >
            <span className="grid size-14 place-items-center rounded-2xl bg-aqua-gradient text-[#03222b]">
              <m.icon className="size-7" />
            </span>
            <div>
              <p className="text-lg font-semibold">{m.name}</p>
              <p className="text-muted">{m.role}</p>
            </div>
          </motion.div>
        ))}
      </div>

      <h2 className="mt-12 text-2xl font-bold">Credits &amp; attribution</h2>
      <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {CREDITS.map(([name, href]) => (
          <li key={name}>
            <a href={href} target="_blank" rel="noreferrer" className="glass block rounded-2xl px-4 py-3 hover:border-border-strong">
              {name}
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-sm text-muted">
        Privacy: the portal stores only your name, college email, role and optional department. Photos should show sites, not people; the
        facility in-charge can remove any photo.
      </p>
    </div>
  );
}
