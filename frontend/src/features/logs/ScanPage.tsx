/** Full-screen QR scanner with an animated frame, haptics, success ripple and a site-picker fallback. */
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { CameraOff, Keyboard, ListFilter, ScanLine, Search } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { PageTransition } from "@/components/motion";
import { SiteTypeIcon } from "@/components/SiteTypeIcon";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, Input, Skeleton } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { qk } from "@/lib/queryClient";
import type { Site } from "@/lib/types";
import { cn, vibrate } from "@/lib/utils";

const SITE_RE = /\b([A-Z]{2}-\d{2,3})\b/i;

/** Accepts our QR URL (…/log/DR-07) or a bare site ID. */
export function parseScanned(text: string): string | null {
  try {
    const url = new URL(text);
    const m = /\/log\/([A-Za-z]{2}-\d{2,3})\/?$/.exec(url.pathname);
    if (m) return m[1].toUpperCase();
  } catch {
    /* not a URL */
  }
  const m = SITE_RE.exec(text.trim());
  return m ? m[1].toUpperCase() : null;
}

type ScanState = "starting" | "scanning" | "success" | "denied" | "unsupported";

export default function ScanPage() {
  const navigate = useNavigate();
  const [state, setState] = useState<ScanState>("starting");
  const [mode, setMode] = useState<"camera" | "picker">("camera");
  const [found, setFound] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<string | null>(null);
  const scannerRef = useRef<{ stop: () => Promise<void>; isScanning: boolean } | null>(null);
  const handled = useRef(false);

  const onDecoded = useCallback(
    (text: string) => {
      if (handled.current) return;
      const id = parseScanned(text);
      if (!id) {
        setInvalid(text.slice(0, 60));
        vibrate(80);
        return;
      }
      handled.current = true;
      setFound(id);
      setState("success");
      vibrate([25, 40, 25]);
      scannerRef.current?.stop().catch(() => {});
      setTimeout(() => navigate(`/log/${id}`, { state: { fromScan: true } }), 650);
    },
    [navigate],
  );

  useEffect(() => {
    if (mode !== "camera") return;
    let cancelled = false;
    handled.current = false;
    setState("starting");
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setState("unsupported");
        return;
      }
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
      if (cancelled) return;
      const scanner = new Html5Qrcode("qr-reader", {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        verbose: false,
        useBarCodeDetectorIfSupported: true,
      });
      scannerRef.current = scanner;
      try {
        await scanner.start(
          { facingMode: "environment" },
          { fps: 12, aspectRatio: 1, disableFlip: true },
          onDecoded,
          () => {},
        );
        if (cancelled) await scanner.stop().catch(() => {});
        else setState("scanning");
      } catch (err) {
        const msg = String(err);
        setState(/NotAllowed|Permission|denied/i.test(msg) ? "denied" : "unsupported");
      }
    })();
    return () => {
      cancelled = true;
      const s = scannerRef.current;
      if (s?.isScanning) s.stop().catch(() => {});
      scannerRef.current = null;
    };
  }, [mode, onDecoded]);

  return (
    <PageTransition className="mx-auto max-w-xl">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Scan a site</h1>
          <p className="text-sm text-muted">Point your camera at the QR code on the site plate.</p>
        </div>
        <div className="flex rounded-xl border border-border bg-surface-2 p-1" role="tablist" aria-label="Scan mode">
          {(["camera", "picker"] as const).map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={cn("relative rounded-lg px-3 py-1.5 text-sm font-medium", mode === m ? "text-text" : "text-muted")}
            >
              {mode === m && <motion.span layoutId="scan-mode" className="absolute inset-0 rounded-lg bg-surface-solid shadow" />}
              <span className="relative flex items-center gap-1.5">
                {m === "camera" ? <ScanLine className="size-4" /> : <ListFilter className="size-4" />}
                {m === "camera" ? "Camera" : "Pick site"}
              </span>
            </button>
          ))}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {mode === "camera" ? (
          <motion.div key="camera" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }}>
            <div className="relative mx-auto aspect-square w-full overflow-hidden rounded-[2rem] bg-black shadow-2xl ring-1 ring-border">
              <div id="qr-reader" className="absolute inset-0 [&_video]:!h-full [&_video]:!w-full [&_video]:object-cover" />
              <ScannerOverlay state={state} />
              <AnimatePresence>
                {state === "success" && (
                  <motion.div
                    layoutId="scan-morph"
                    className="absolute left-1/2 top-1/2 size-24 -translate-x-1/2 -translate-y-1/2 rounded-full bg-aqua-gradient"
                    initial={{ scale: 0 }}
                    animate={{ scale: [0, 1, 9] }}
                    transition={{ duration: 0.65, times: [0, 0.35, 1], ease: "easeIn" }}
                  />
                )}
              </AnimatePresence>
              {state === "success" && (
                <motion.p
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="absolute inset-x-0 bottom-8 text-center font-display text-2xl font-bold text-[#03222b]"
                >
                  {found} ✓
                </motion.p>
              )}
              {(state === "denied" || state === "unsupported") && (
                <div className="absolute inset-0 grid place-items-center bg-surface-solid p-6 text-center">
                  <div>
                    <CameraOff className="mx-auto size-10 text-moderate" />
                    <p className="mt-3 font-semibold">{state === "denied" ? "Camera permission was blocked" : "Camera not available"}</p>
                    <p className="mt-1 text-sm text-muted">
                      {state === "denied"
                        ? "Allow camera access in your browser settings, or pick the site from the list."
                        : "This browser can't open the camera here (HTTPS is required). Pick the site from the list instead."}
                    </p>
                    <Button className="mt-4" onClick={() => setMode("picker")}>
                      <ListFilter /> Pick site from list
                    </Button>
                  </div>
                </div>
              )}
            </div>
            <AnimatePresence>
              {invalid && (
                <motion.p
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="mt-3 rounded-xl bg-poor-bg px-3 py-2 text-center text-sm font-medium text-poor"
                  role="alert"
                >
                  That QR isn't an AquaTrace site code.
                </motion.p>
              )}
            </AnimatePresence>
            <ManualEntry onSubmit={(id) => navigate(`/log/${id}`)} />
          </motion.div>
        ) : (
          <motion.div key="picker" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }}>
            <SitePicker />
          </motion.div>
        )}
      </AnimatePresence>
    </PageTransition>
  );
}

function ScannerOverlay({ state }: { state: ScanState }) {
  const active = state === "scanning";
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_38%,rgb(0_0_0/0.55)_70%)]" />
      <div className="absolute inset-[16%]">
        {(["left-0 top-0 border-l-4 border-t-4 rounded-tl-3xl", "right-0 top-0 border-r-4 border-t-4 rounded-tr-3xl", "left-0 bottom-0 border-l-4 border-b-4 rounded-bl-3xl", "right-0 bottom-0 border-r-4 border-b-4 rounded-br-3xl"] as const).map(
          (c, i) => (
            <motion.span
              key={c}
              className={cn("absolute size-12 border-[#67e8f9]", c)}
              animate={active ? { scale: [1, 1.08, 1], opacity: [0.85, 1, 0.85] } : { scale: 1 }}
              transition={{ repeat: Infinity, duration: 1.6, delay: i * 0.08, ease: "easeInOut" }}
            />
          ),
        )}
        {active && (
          <span className="absolute inset-0 overflow-hidden rounded-3xl">
            {/* full-height layer slides down; the glowing line sits on its bottom edge */}
            <span className="absolute inset-0 animate-scan bg-gradient-to-b from-transparent via-transparent to-[#67e8f9]/25">
              <span className="absolute inset-x-2 bottom-0 h-1 rounded-full bg-gradient-to-r from-transparent via-[#67e8f9] to-transparent shadow-[0_0_18px_4px_rgb(103_232_249/0.6)]" />
            </span>
          </span>
        )}
      </div>
      {state === "starting" && (
        <div className="absolute inset-0 grid place-items-center">
          <p className="rounded-full bg-black/60 px-4 py-2 text-sm text-white">Starting camera…</p>
        </div>
      )}
    </div>
  );
}

function ManualEntry({ onSubmit }: { onSubmit: (id: string) => void }) {
  const [value, setValue] = useState("");
  const [err, setErr] = useState(false);
  return (
    <form
      className="mt-4 flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const id = parseScanned(value);
        if (id) onSubmit(id);
        else setErr(true);
      }}
    >
      <label htmlFor="manual-id" className="sr-only">
        Type a site ID
      </label>
      <div className="relative flex-1">
        <Keyboard className="absolute left-3.5 top-3.5 size-5 text-subtle" />
        <Input
          id="manual-id"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setErr(false);
          }}
          placeholder="Or type the site ID, e.g. DR-07"
          className={cn("pl-11 uppercase", err && "animate-shake border-poor")}
          aria-invalid={err}
          autoCapitalize="characters"
        />
      </div>
      <Button type="submit" variant="secondary">
        Go
      </Button>
    </form>
  );
}

function SitePicker() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const sites = useQuery({ queryKey: qk.sites(), queryFn: () => api<{ items: Site[] }>("/sites") });
  const list = (sites.data?.items ?? []).filter((s) =>
    `${s.site_id} ${s.site_name} ${s.location} ${s.site_type}`.toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <Card className="p-3">
      <div className="relative">
        <Search className="absolute left-3.5 top-3.5 size-5 text-subtle" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search sites" className="pl-11" aria-label="Search sites" autoFocus />
      </div>
      <ul className="mt-3 max-h-[55dvh] space-y-1 overflow-y-auto">
        {sites.isPending && Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16" />)}
        {list.map((s, i) => (
          <motion.li key={s.site_id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 10) * 0.03 }}>
            <button
              onClick={() => navigate(`/log/${s.site_id}`)}
              className="flex w-full items-center gap-3 rounded-xl p-3 text-left hover:bg-surface-2 active:scale-[0.99]"
            >
              <span className="grid size-10 place-items-center rounded-xl bg-surface-2 text-primary">
                <SiteTypeIcon type={s.site_type} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{s.site_name}</span>
                <span className="block truncate text-xs text-muted">
                  {s.site_id} · {s.location}
                </span>
              </span>
              <StatusBadge status={s.current_status} size="sm" />
            </button>
          </motion.li>
        ))}
        {!sites.isPending && !list.length && <li className="py-8 text-center text-sm text-muted">No sites match “{q}”.</li>}
      </ul>
    </Card>
  );
}
