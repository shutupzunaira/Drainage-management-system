/** Thumbnail → lightbox with a shared-element (layoutId) transition, and a before/after compare slider. */
import { AnimatePresence, motion } from "motion/react";
import { ImageOff, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { mediaUrl } from "@/lib/api";
import { cn } from "@/lib/utils";

export function PhotoThumb({ src, alt, id, className }: { src: string | null; alt: string; id: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const url = mediaUrl(src);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!url) {
    return (
      <div className={cn("grid place-items-center rounded-xl bg-surface-2 text-subtle", className)} title="Photo removed">
        <ImageOff className="size-5" aria-label="Photo removed" />
      </div>
    );
  }
  return (
    <>
      <motion.button
        type="button"
        layoutId={`photo-${id}`}
        onClick={() => setOpen(true)}
        className={cn("overflow-hidden rounded-xl bg-surface-2", className)}
        aria-label={`Open photo: ${alt}`}
        whileHover={{ scale: 1.03 }}
      >
        <img src={url} alt={alt} loading="lazy" decoding="async" className="size-full object-cover" />
      </motion.button>
      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              className="fixed inset-0 z-[60] grid place-items-center bg-black/80 p-4 backdrop-blur-md"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
              role="dialog"
              aria-modal="true"
              aria-label={alt}
            >
              <motion.img
                layoutId={`photo-${id}`}
                src={url}
                alt={alt}
                className="max-h-[85dvh] max-w-full rounded-2xl object-contain shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              />
              <button
                className="absolute right-4 top-4 grid size-11 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25"
                onClick={() => setOpen(false)}
                aria-label="Close photo"
              >
                <X />
              </button>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}

export function CompareSlider({ before, after, className }: { before: string | null; after: string | null; className?: string }) {
  const [pos, setPos] = useState(50);
  const ref = useRef<HTMLDivElement>(null);
  const b = mediaUrl(before);
  const a = mediaUrl(after);
  if (!b || !a) {
    const only = a ?? b;
    return only ? (
      <img src={only} alt={a ? "After maintenance" : "Before"} className={cn("w-full rounded-2xl object-cover", className)} />
    ) : (
      <div className={cn("grid h-48 place-items-center rounded-2xl bg-surface-2 text-muted", className)}>No photos</div>
    );
  }
  const move = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    setPos(Math.min(100, Math.max(0, ((clientX - r.left) / r.width) * 100)));
  };
  return (
    <div
      ref={ref}
      className={cn("relative aspect-[4/3] w-full touch-none select-none overflow-hidden rounded-2xl bg-surface-2", className)}
      onPointerDown={(e) => {
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        move(e.clientX);
      }}
      onPointerMove={(e) => e.buttons === 1 && move(e.clientX)}
    >
      <img src={a} alt="After maintenance" className="absolute inset-0 size-full object-cover" draggable={false} />
      <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
        <img src={b} alt="Before (reported)" className="absolute inset-0 size-full object-cover" draggable={false} />
      </div>
      <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white">Before</span>
      <span className="absolute right-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white">After</span>
      <div className="absolute inset-y-0 w-0.5 bg-white shadow-[0_0_12px_rgb(0_0_0/0.5)]" style={{ left: `${pos}%` }}>
        <div className="absolute left-1/2 top-1/2 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-[#04111f] shadow-lg">
          ⇆
        </div>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        value={pos}
        onChange={(e) => setPos(Number(e.target.value))}
        className="absolute inset-x-0 bottom-0 h-8 w-full cursor-ew-resize opacity-0"
        aria-label="Compare before and after photos"
      />
    </div>
  );
}
