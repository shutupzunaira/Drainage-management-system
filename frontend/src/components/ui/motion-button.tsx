import type { VariantProps } from "class-variance-authority";
import { motion, type HTMLMotionProps } from "motion/react";
import { forwardRef } from "react";
import { cn } from "@/lib/utils";
import { buttonVariants, Spinner } from "./button";

type Variants = VariantProps<typeof buttonVariants>;

/** Motion button: spring press feedback + hover lift. */
export const MotionButton = forwardRef<HTMLButtonElement, HTMLMotionProps<"button"> & Variants & { loading?: boolean }>(
  ({ className, variant, size, loading, children, disabled, ...props }, ref) => (
    <motion.button
      ref={ref}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.96 }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && <Spinner />}
      {children as React.ReactNode}
    </motion.button>
  ),
);
MotionButton.displayName = "MotionButton";

