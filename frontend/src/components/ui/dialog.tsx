/** Radix Dialog styled as a centered modal or a side/bottom sheet, with motion. */
import { AnimatePresence, motion } from "motion/react";
import { Dialog as D } from "radix-ui";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  variant?: "modal" | "drawer" | "sheet";
  className?: string;
}

const panel = {
  modal: {
    className: "left-1/2 top-1/2 w-[calc(100vw-1.5rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-3xl max-h-[88dvh]",
    initial: { opacity: 0, scale: 0.94, y: 12 },
    animate: { opacity: 1, scale: 1, y: 0 },
    exit: { opacity: 0, scale: 0.96, y: 8 },
  },
  drawer: {
    className: "right-0 top-0 h-dvh w-full max-w-2xl rounded-l-3xl",
    initial: { x: "100%" },
    animate: { x: 0 },
    exit: { x: "100%" },
  },
  sheet: {
    className: "bottom-0 left-0 right-0 max-h-[85dvh] rounded-t-3xl safe-bottom",
    initial: { y: "100%" },
    animate: { y: 0 },
    exit: { y: "100%" },
  },
};

export function Dialog({ open, onOpenChange, title, description, children, footer, variant = "modal", className }: Props) {
  const p = panel[variant];
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <D.Portal forceMount>
            <D.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              />
            </D.Overlay>
            <D.Content asChild forceMount aria-describedby={description ? undefined : undefined}>
              <motion.div
                className={cn("glass-strong fixed z-50 flex flex-col overflow-hidden focus:outline-none", p.className, className)}
                initial={p.initial}
                animate={p.animate}
                exit={p.exit}
                transition={{ type: "spring", stiffness: 380, damping: 36 }}
              >
                {variant === "sheet" && <div className="mx-auto mt-2.5 h-1.5 w-12 rounded-full bg-border-strong" aria-hidden />}
                <div className="flex items-start justify-between gap-4 px-5 pb-3 pt-5 sm:px-6">
                  <div className="min-w-0">
                    <D.Title className="font-display text-xl font-bold">{title}</D.Title>
                    {description ? (
                      <D.Description className="mt-1 text-sm text-muted">{description}</D.Description>
                    ) : (
                      <D.Description className="sr-only">{typeof title === "string" ? title : "Dialog"}</D.Description>
                    )}
                  </div>
                  <D.Close className="grid size-10 shrink-0 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-text" aria-label="Close">
                    <X className="size-5" />
                  </D.Close>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 sm:px-6">{children}</div>
                {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-border px-5 py-4 sm:px-6">{footer}</div>}
              </motion.div>
            </D.Content>
          </D.Portal>
        )}
      </AnimatePresence>
    </D.Root>
  );
}
