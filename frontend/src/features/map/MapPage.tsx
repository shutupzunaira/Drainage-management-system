/** Live campus map: status markers (Poor pulses), clustering, glass filter panel, mobile bottom sheet. */
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { Crosshair, History, Layers, Minus, Plus, ScanLine, Search, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { MapContainer, Marker, useMap } from "react-leaflet";
import { Link } from "react-router";
import Supercluster from "supercluster";
import { usePublicConfig, useAuth } from "@/app/providers";
import { SiteTypeIcon, SiteTypeTile } from "@/components/SiteTypeIcon";
import { ComplaintPill, StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { qk } from "@/lib/queryClient";
import { SITE_TYPES, type Site, type Status } from "@/lib/types";
import { cn, timeAgo } from "@/lib/utils";
import { clusterIcon, OsmTiles, statusIcon } from "./leaflet";

type StatusFilter = Status | "Unlogged";
const ALL: StatusFilter[] = ["Good", "Moderate", "Poor", "Unlogged"];

export default function MapPage() {
  const config = usePublicConfig();
  const sites = useQuery({ queryKey: qk.sites(), queryFn: () => api<{ items: Site[] }>("/sites"), refetchInterval: 60_000 });
  const [statuses, setStatuses] = useState<StatusFilter[]>(ALL);
  const [type, setType] = useState("");
  const [q, setQ] = useState("");
  const [needsOnly, setNeedsOnly] = useState(false);
  const [selected, setSelected] = useState<Site | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const center = config.data?.map_center ?? { lat: 13.1335, lng: 77.568 };

  const filtered = useMemo(
    () =>
      (sites.data?.items ?? []).filter(
        (s) =>
          statuses.includes(s.current_status ?? "Unlogged") &&
          (!type || s.site_type === type) &&
          (!needsOnly || s.needs_log) &&
          `${s.site_id} ${s.site_name} ${s.location}`.toLowerCase().includes(q.toLowerCase()),
      ),
    [sites.data, statuses, type, needsOnly, q],
  );
  const counts = useMemo(() => {
    const c = { Good: 0, Moderate: 0, Poor: 0, Unlogged: 0 } as Record<StatusFilter, number>;
    for (const s of sites.data?.items ?? []) c[s.current_status ?? "Unlogged"] += 1;
    return c;
  }, [sites.data]);

  const filters = (
    <FilterPanel
      statuses={statuses}
      setStatuses={setStatuses}
      counts={counts}
      type={type}
      setType={setType}
      q={q}
      setQ={setQ}
      needsOnly={needsOnly}
      setNeedsOnly={setNeedsOnly}
      shown={filtered.length}
      list={filtered}
      onPick={(s) => {
        setSelected(s);
        setFiltersOpen(false);
      }}
    />
  );

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="relative -mx-4 -mt-4 h-[calc(100dvh-8rem-env(safe-area-inset-bottom))] sm:-mx-6 lg:-mt-6 lg:mx-0 lg:h-[calc(100dvh-7.5rem)] lg:overflow-hidden lg:rounded-3xl lg:border lg:border-border">
      <h1 className="sr-only">Live campus map</h1>
      <MapContainer center={[center.lat, center.lng]} zoom={17} className="size-full" zoomControl={false} preferCanvas>
        <OsmTiles />
        <ClusterLayer sites={filtered} selected={selected} onSelect={setSelected} />
        <FlyTo site={selected} />
        <RecenterButton center={center} />
      </MapContainer>

      {/* Desktop glass panel */}
      <aside className="glass-strong absolute left-4 top-4 z-[500] hidden max-h-[calc(100%-2rem)] w-80 flex-col overflow-hidden rounded-2xl lg:flex">{filters}</aside>

      {/* Mobile controls */}
      <div className="absolute left-3 right-3 top-3 z-[500] flex gap-2 lg:hidden">
        <button onClick={() => setFiltersOpen(true)} className="glass-strong flex h-12 flex-1 items-center gap-2 rounded-2xl px-4 text-sm font-medium">
          <SlidersHorizontal className="size-4 text-primary" /> Filters · {filtered.length} sites
        </button>
      </div>
      <AnimatePresence>
        {filtersOpen && (
          <>
            <motion.div className="fixed inset-0 z-[600] bg-black/40 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setFiltersOpen(false)} />
            <motion.div
              className="glass-strong fixed inset-x-0 bottom-0 z-[601] flex max-h-[80dvh] flex-col rounded-t-3xl safe-bottom lg:hidden"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 340, damping: 34 }}
              drag="y"
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.5 }}
              onDragEnd={(_, i) => i.offset.y > 100 && setFiltersOpen(false)}
            >
              <div className="mx-auto mt-2.5 h-1.5 w-12 rounded-full bg-border-strong" />
              {filters}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <SiteSheet site={selected} onClose={() => setSelected(null)} />
    </motion.div>
  );
}

/* ------------------------------------------------------------------ clustering */
function ClusterLayer({ sites, selected, onSelect }: { sites: Site[]; selected: Site | null; onSelect: (s: Site) => void }) {
  const map = useMap();
  const [view, setView] = useState(() => ({ bounds: map.getBounds(), zoom: map.getZoom() }));
  useEffect(() => {
    const update = () => setView({ bounds: map.getBounds(), zoom: map.getZoom() });
    map.on("moveend", update);
    return () => {
      map.off("moveend", update);
    };
  }, [map]);

  const index = useMemo(() => {
    const sc = new Supercluster<{ site: Site }>({ radius: 56, maxZoom: 18 });
    sc.load(sites.map((s) => ({ type: "Feature", properties: { site: s }, geometry: { type: "Point", coordinates: [s.longitude, s.latitude] } })));
    return sc;
  }, [sites]);

  const b = view.bounds;
  const clusters = index.getClusters([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], Math.round(view.zoom));

  return (
    <>
      {clusters.map((f) => {
        const [lng, lat] = f.geometry.coordinates;
        if ("cluster" in f.properties && f.properties.cluster) {
          const id = f.properties.cluster_id as number;
          return (
            <Marker
              key={`c-${id}`}
              position={[lat, lng]}
              icon={clusterIcon(f.properties.point_count as number)}
              eventHandlers={{ click: () => map.flyTo([lat, lng], Math.min(index.getClusterExpansionZoom(id), 19), { duration: 0.6 }) }}
              keyboard
              title={`${f.properties.point_count} sites — click to zoom in`}
            />
          );
        }
        const site = (f.properties as { site: Site }).site;
        return (
          <Marker
            key={site.site_id}
            position={[lat, lng]}
            icon={statusIcon(site.current_status, selected?.site_id === site.site_id)}
            eventHandlers={{ click: () => onSelect(site) }}
            title={`${site.site_id} ${site.site_name} — ${site.current_status ?? "Not logged"}`}
            alt={`${site.site_id} ${site.current_status ?? "Not logged"}`}
            keyboard
          />
        );
      })}
    </>
  );
}

function FlyTo({ site }: { site: Site | null }) {
  const map = useMap();
  useEffect(() => {
    if (site) map.flyTo([site.latitude, site.longitude], Math.max(map.getZoom(), 18), { duration: 0.7 });
  }, [site, map]);
  return null;
}

function RecenterButton({ center }: { center: { lat: number; lng: number } }) {
  const map = useMap();
  return (
    <div className="absolute bottom-6 right-4 z-[500] flex flex-col gap-2 lg:bottom-4">
      <button
        className="glass-strong grid size-12 place-items-center rounded-2xl"
        onClick={() => map.flyTo([center.lat, center.lng], 17, { duration: 0.7 })}
        aria-label="Recenter on campus"
      >
        <Crosshair className="size-5" />
      </button>
      <button className="glass-strong grid size-12 place-items-center rounded-2xl" onClick={() => map.zoomIn()} aria-label="Zoom in">
        <Plus className="size-5" />
      </button>
      <button className="glass-strong grid size-12 place-items-center rounded-2xl" onClick={() => map.zoomOut()} aria-label="Zoom out">
        <Minus className="size-5" />
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ panels */
function FilterPanel(props: {
  statuses: StatusFilter[];
  setStatuses: (s: StatusFilter[]) => void;
  counts: Record<StatusFilter, number>;
  type: string;
  setType: (t: string) => void;
  q: string;
  setQ: (q: string) => void;
  needsOnly: boolean;
  setNeedsOnly: (b: boolean) => void;
  shown: number;
  list: Site[];
  onPick: (s: Site) => void;
}) {
  const toggle = (s: StatusFilter) =>
    props.setStatuses(props.statuses.includes(s) ? props.statuses.filter((x) => x !== s) : [...props.statuses, s]);
  return (
    <div className="flex min-h-0 flex-col">
      <div className="space-y-3 p-4">
        <div className="flex items-center gap-2">
          <Layers className="size-5 text-primary" />
          <p className="font-display font-semibold">Campus map</p>
          <span className="ml-auto text-xs text-muted">{props.shown} shown</span>
        </div>
        <div className="relative">
          <Search className="absolute left-3.5 top-3.5 size-5 text-subtle" />
          <Input className="pl-11" placeholder="Search sites" value={props.q} onChange={(e) => props.setQ(e.target.value)} aria-label="Search sites" />
        </div>
        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Status filter">
          {ALL.map((s) => {
            const on = props.statuses.includes(s);
            return (
              <button
                key={s}
                aria-pressed={on}
                onClick={() => toggle(s)}
                className={cn("flex items-center justify-between rounded-xl border px-2.5 py-2 text-sm transition-colors", on ? "border-border-strong bg-surface-2" : "border-transparent opacity-50")}
              >
                <StatusBadge status={s === "Unlogged" ? null : s} size="sm" />
                <span className="font-semibold tabular-nums">{props.counts[s]}</span>
              </button>
            );
          })}
        </div>
        <Select value={props.type} onChange={(e) => props.setType(e.target.value)} aria-label="Site type">
          <option value="">All site types</option>
          {SITE_TYPES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </Select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={props.needsOnly} onChange={(e) => props.setNeedsOnly(e.target.checked)} />
          Only sites that need a log
        </label>
      </div>
      <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto border-t border-border p-2">
        {props.list.map((s) => (
          <li key={s.site_id}>
            <button onClick={() => props.onPick(s)} className="flex w-full items-center gap-2.5 rounded-xl p-2 text-left text-sm hover:bg-surface-2">
              <SiteTypeIcon type={s.site_type} className="size-4 text-muted" />
              <span className="min-w-0 flex-1 truncate">
                <span className="font-mono text-xs text-primary">{s.site_id}</span> {s.site_name}
              </span>
              <StatusBadge status={s.current_status} size="sm" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SiteSheet({ site, onClose }: { site: Site | null; onClose: () => void }) {
  const { user } = useAuth();
  return (
    <AnimatePresence>
      {site && (
        <motion.div
          key={site.site_id}
          initial={{ y: "110%" }}
          animate={{ y: 0 }}
          exit={{ y: "110%" }}
          transition={{ type: "spring", stiffness: 340, damping: 32 }}
          drag="y"
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.6 }}
          onDragEnd={(_, i) => i.offset.y > 80 && onClose()}
          className="glass-strong absolute inset-x-2 bottom-2 z-[550] rounded-3xl p-4 lg:inset-x-auto lg:bottom-4 lg:right-20 lg:w-96"
          role="dialog"
          aria-label={`${site.site_id} details`}
        >
          <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-border-strong lg:hidden" />
          <div className="flex items-start gap-3">
            <SiteTypeTile type={site.site_type} />
            <div className="min-w-0 flex-1">
              <p className="font-mono text-xs font-semibold text-primary">{site.site_id}</p>
              <p className="truncate font-display text-lg font-bold">{site.site_name}</p>
              <p className="truncate text-sm text-muted">{site.location}</p>
            </div>
            <button onClick={onClose} className="grid size-9 place-items-center rounded-xl text-muted hover:bg-surface-2" aria-label="Close">
              <X className="size-5" />
            </button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <StatusBadge status={site.current_status} pulse />
            <span className="text-muted">Last log {timeAgo(site.last_log_at)}</span>
            {site.open_complaint && <ComplaintPill status={site.open_complaint.status} />}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button asChild>
              <Link to={`/log/${site.site_id}`}>
                <ScanLine /> Log site
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <Link to={user?.role === "Admin" && site.open_complaint ? `/complaints?c=${site.open_complaint.complaint_id}` : `/sites/${site.site_id}`}>
                <History /> {user?.role === "Admin" && site.open_complaint ? "Complaint" : "History"}
              </Link>
            </Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
