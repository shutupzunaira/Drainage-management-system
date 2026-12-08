/**
 * Rear-camera capture → preview → optional crop → in-browser compression.
 * The original must be ≤ 5 MB (server re-validates); the uploaded file is ~≤ 0.9 MB.
 */
import { AnimatePresence, motion } from "motion/react";
import { Camera, Crop, ImagePlus, RefreshCw, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { MAX_PHOTO_BYTES } from "@/lib/schemas";
import { cn } from "@/lib/utils";

export interface CapturedPhoto {
  blob: Blob;
  name: string;
  originalSize: number;
}

async function compress(file: Blob, name: string): Promise<Blob> {
  const { default: imageCompression } = await import("browser-image-compression");
  const asFile = file instanceof File ? file : new File([file], name, { type: file.type || "image/jpeg" });
  return imageCompression(asFile, {
    maxSizeMB: 0.9,
    maxWidthOrHeight: 1600,
    useWebWorker: true,
    fileType: "image/jpeg",
    initialQuality: 0.82,
  });
}

export function PhotoCapture({
  value,
  onChange,
  error,
}: {
  value: CapturedPhoto | null;
  onChange: (p: CapturedPhoto | null, err?: string) => void;
  error?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [cropping, setCropping] = useState(false);

  useEffect(() => {
    if (!value) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(value.blob);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [value]);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      onChange(null, "Choose an image file (JPEG, PNG or WebP).");
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      onChange(null, "The original photo must be at most 5 MB.");
      return;
    }
    setBusy(true);
    try {
      const blob = await compress(file, file.name);
      onChange({ blob, name: file.name.replace(/\.\w+$/, "") + ".jpg", originalSize: file.size });
    } catch {
      onChange(null, "Could not read that photo. Try taking it again.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        id="photo-input"
        aria-describedby={error ? "photo-error" : undefined}
        onChange={(e) => pick(e.target.files?.[0])}
      />
      <AnimatePresence mode="wait" initial={false}>
        {preview && value ? (
          <motion.div
            key="preview"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            className="overflow-hidden rounded-2xl border border-border"
          >
            <img src={preview} alt="Site photo preview" className="aspect-[4/3] w-full object-cover" />
            <div className="flex flex-wrap items-center gap-2 bg-surface-2 p-2.5">
              <span className="mr-auto px-1 text-xs text-muted">
                {(value.blob.size / 1024).toFixed(0)} KB after compression
              </span>
              <Button type="button" variant="ghost" size="sm" onClick={() => setCropping(true)}>
                <Crop /> Crop
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => input.current?.click()}>
                <RefreshCw /> Retake
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)} aria-label="Remove photo">
                <Trash2 />
              </Button>
            </div>
          </motion.div>
        ) : (
          <motion.label
            key="empty"
            htmlFor="photo-input"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            whileTap={{ scale: 0.98 }}
            className={cn(
              "flex aspect-[16/9] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed text-center transition-colors",
              error ? "border-poor/70 bg-poor-bg" : "border-border-strong bg-surface-2 hover:border-primary",
            )}
          >
            {busy ? (
              <>
                <motion.span animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }}>
                  <RefreshCw className="size-7 text-primary" />
                </motion.span>
                <span className="text-sm font-medium">Compressing…</span>
              </>
            ) : (
              <>
                <span className="grid size-14 place-items-center rounded-2xl bg-aqua-gradient text-[#03222b]">
                  <Camera className="size-7" />
                </span>
                <span className="font-semibold">Take a photo of the site</span>
                <span className="flex items-center gap-1 text-xs text-muted">
                  <ImagePlus className="size-3.5" /> or choose from gallery · max 5 MB · show the site, not people
                </span>
              </>
            )}
          </motion.label>
        )}
      </AnimatePresence>
      {value && preview && (
        <CropDialog
          open={cropping}
          onOpenChange={setCropping}
          src={preview}
          onCropped={async (blob) => {
            const out = await compress(blob, value.name);
            onChange({ ...value, blob: out });
          }}
        />
      )}
    </div>
  );
}

/** Drag a 4:3 crop frame over the image; size via slider. */
function CropDialog({ open, onOpenChange, src, onCropped }: { open: boolean; onOpenChange: (o: boolean) => void; src: string; onCropped: (b: Blob) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const [scale, setScale] = useState(0.8);
  const [pos, setPos] = useState({ x: 0.5, y: 0.5 });
  const [saving, setSaving] = useState(false);

  const frame = (() => {
    const el = img.current;
    if (!el) return { w: 0, h: 0 };
    const W = el.clientWidth;
    const H = el.clientHeight;
    let w = W * scale;
    let h = (w * 3) / 4;
    if (h > H * scale) {
      h = H * scale;
      w = (h * 4) / 3;
    }
    return { w, h };
  })();

  const apply = async () => {
    const el = img.current;
    if (!el) return;
    setSaving(true);
    const W = el.clientWidth;
    const H = el.clientHeight;
    const rx = el.naturalWidth / W;
    const ry = el.naturalHeight / H;
    const left = Math.min(W - frame.w, Math.max(0, pos.x * W - frame.w / 2));
    const top = Math.min(H - frame.h, Math.max(0, pos.y * H - frame.h / 2));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(frame.w * rx);
    canvas.height = Math.round(frame.h * ry);
    canvas.getContext("2d")?.drawImage(el, left * rx, top * ry, frame.w * rx, frame.h * ry, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (b) => {
        setSaving(false);
        if (b) {
          onCropped(b);
          onOpenChange(false);
        }
      },
      "image/jpeg",
      0.9,
    );
  };

  const drag = (clientX: number, clientY: number) => {
    const r = img.current?.getBoundingClientRect();
    if (!r) return;
    const hw = frame.w / 2 / r.width;
    const hh = frame.h / 2 / r.height;
    setPos({
      x: Math.min(1 - hw, Math.max(hw, (clientX - r.left) / r.width)),
      y: Math.min(1 - hh, Math.max(hh, (clientY - r.top) / r.height)),
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Crop photo"
      description="Drag the frame over the problem area."
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={apply} loading={saving}>
            <Crop /> Apply crop
          </Button>
        </>
      }
    >
      <div
        ref={box}
        className="relative touch-none select-none overflow-hidden rounded-xl"
        onPointerDown={(e) => {
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          drag(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => e.buttons === 1 && drag(e.clientX, e.clientY)}
      >
        <img ref={img} src={src} alt="Photo to crop" className="block w-full" onLoad={() => setPos({ x: 0.5, y: 0.5 })} draggable={false} />
        {frame.w > 0 && (
          <div
            className="pointer-events-none absolute rounded-md border-2 border-white shadow-[0_0_0_9999px_rgb(0_0_0/0.55)]"
            style={{
              width: frame.w,
              height: frame.h,
              left: `calc(${pos.x * 100}% - ${frame.w / 2}px)`,
              top: `calc(${pos.y * 100}% - ${frame.h / 2}px)`,
            }}
          />
        )}
      </div>
      <label className="mt-4 block text-sm font-medium">
        Frame size
        <input type="range" min={0.3} max={1} step={0.01} value={scale} onChange={(e) => setScale(Number(e.target.value))} className="mt-2 w-full accent-[var(--primary)]" />
      </label>
    </Dialog>
  );
}
