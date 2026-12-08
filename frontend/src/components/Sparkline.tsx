/** Tiny animated SVG sparkline for health scores (0–10). */
import { motion } from "motion/react";
import { useId } from "react";

export function Sparkline({ values, width = 240, height = 56, className }: { values: number[]; width?: number; height?: number; className?: string }) {
  const id = useId();
  if (values.length < 2) {
    return <div className={className} style={{ height }} aria-hidden />;
  }
  const pad = 4;
  const step = (width - pad * 2) / (values.length - 1);
  const y = (v: number) => pad + (1 - v / 10) * (height - pad * 2);
  const pts = values.map((v, i) => [pad + i * step, y(v)] as const);
  const line = pts.map(([x, yy], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${yy.toFixed(1)}`).join(" ");
  const area = `${line} L${pts[pts.length - 1][0]} ${height} L${pts[0][0]} ${height} Z`;
  const last = pts[pts.length - 1];
  const lastV = values[values.length - 1];
  const colour = lastV >= 8 ? "var(--good)" : lastV >= 5 ? "var(--moderate)" : "var(--poor)";
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={className} role="img" aria-label={`Score trend: ${values.join(", ")}`}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--primary)" stopOpacity="0.35" />
          <stop offset="1" stopColor="var(--primary)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[8, 5].map((band) => (
        <line key={band} x1={0} x2={width} y1={y(band)} y2={y(band)} stroke="var(--border)" strokeDasharray="3 4" />
      ))}
      <motion.path d={area} fill={`url(#${id})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }} />
      <motion.path
        d={line}
        fill="none"
        stroke="var(--primary)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1, ease: "easeOut" }}
      />
      <motion.circle cx={last[0]} cy={last[1]} r="4.5" fill={colour} stroke="var(--surface-solid)" strokeWidth="2" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 1 }} />
    </svg>
  );
}
