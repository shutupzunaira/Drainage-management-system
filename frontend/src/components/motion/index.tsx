/** Reusable motion primitives. All respect prefers-reduced-motion via <MotionConfig reducedMotion="user">. */
import {
  animate,
  MotionConfig,
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  useSpring,
  type HTMLMotionProps,
  type Variants,
} from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export const spring = { type: "spring", stiffness: 380, damping: 32 } as const;
export const softSpring = { type: "spring", stiffness: 220, damping: 28 } as const;

/** Page-level enter/exit used by the animated outlet. */
export function PageTransition({ children, className }: { children: ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 14, filter: "blur(4px)" }}
      animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8, filter: "blur(2px)" }}
      transition={{ type: "spring", stiffness: 260, damping: 30, mass: 0.9 }}
    >
      {children}
    </motion.div>
  );
}

export const staggerParent: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.055, delayChildren: 0.04 } },
};
export const staggerChild: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: softSpring },
};

export function Stagger({ children, className, as = "div" }: { children: ReactNode; className?: string; as?: "div" | "ul" | "ol" }) {
  const Comp = as === "ul" ? motion.ul : as === "ol" ? motion.ol : motion.div;
  return (
    <Comp className={className} variants={staggerParent} initial="hidden" animate="show">
      {children}
    </Comp>
  );
}

export function StaggerItem({ children, className, ...props }: HTMLMotionProps<"div">) {
  return (
    <motion.div className={className} variants={staggerChild} {...props}>
      {children}
    </motion.div>
  );
}

/** Reveal on scroll (landing page). */
export function Reveal({ children, className, delay = 0, y = 28 }: { children: ReactNode; className?: string; delay?: number; y?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y }}
      whileInView={reduce ? { opacity: 1 } : { opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ ...softSpring, delay }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Animated number (count-up on first view, smooth tween on change).
 * Writes straight to the DOM node — no React re-render per frame.
 */
export function CountUp({ value, decimals = 0, className, suffix = "" }: { value: number | null | undefined; decimals?: number; className?: string; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const prev = useRef(0);

  useEffect(() => {
    const el = ref.current;
    if (!el || value === null || value === undefined) return;
    const write = (v: number) => {
      el.textContent = v.toFixed(decimals) + suffix;
    };
    if (!inView || reduce) {
      write(inView ? value : prev.current);
      if (inView) prev.current = value;
      return;
    }
    const controls = animate(prev.current, value, { duration: 1.1, ease: [0.16, 1, 0.3, 1], onUpdate: write });
    prev.current = value;
    return () => controls.stop();
  }, [value, inView, reduce, decimals, suffix]);

  return (
    <span ref={ref} className={cn("tabular-nums", className)}>
      {value === null || value === undefined ? "—" : (0).toFixed(decimals) + suffix}
    </span>
  );
}

/** Desktop "magnetic" hover: the element drifts toward the cursor. */
export function Magnetic({ children, strength = 0.25, className }: { children: ReactNode; strength?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const x = useSpring(useMotionValue(0), { stiffness: 260, damping: 18 });
  const y = useSpring(useMotionValue(0), { stiffness: 260, damping: 18 });
  const reduce = useReducedMotion();
  return (
    <motion.div
      ref={ref}
      className={cn("inline-block", className)}
      style={{ x, y }}
      onPointerMove={(e) => {
        if (reduce || e.pointerType !== "mouse" || !ref.current) return;
        const r = ref.current.getBoundingClientRect();
        x.set((e.clientX - (r.left + r.width / 2)) * strength);
        y.set((e.clientY - (r.top + r.height / 2)) * strength);
      }}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
      }}
    >
      {children}
    </motion.div>
  );
}

/** Lift-on-hover card wrapper. */
export function HoverLift({ children, className, ...props }: HTMLMotionProps<"div">) {
  return (
    <motion.div className={className} whileHover={{ y: -3 }} whileTap={{ scale: 0.985 }} transition={spring} {...props}>
      {children}
    </motion.div>
  );
}

/** Spring defaults + respect prefers-reduced-motion. Mounted by each lazy layout (keeps motion out of the core bundle). */
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={{ type: "spring", stiffness: 380, damping: 32 }}>
      {children}
    </MotionConfig>
  );
}
