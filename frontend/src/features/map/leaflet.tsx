/** Shared Leaflet bits (loaded only by map routes, so leaflet stays out of the initial bundle). */
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { TileLayer } from "react-leaflet";
import type { Status } from "@/lib/types";

export const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export function OsmTiles() {
  return <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution={OSM_ATTRIBUTION} maxZoom={19} />;
}

const COLOURS: Record<Status | "None", string> = {
  Good: "#10b981",
  Moderate: "#f59e0b",
  Poor: "#e11d48",
  None: "#64748b",
};
const GLYPH: Record<Status | "None", string> = { Good: "✓", Moderate: "!", Poor: "✕", None: "?" };

/** Status marker: colour + glyph; Poor sites get a ripple pulse. */
export function statusIcon(status: Status | null, selected = false) {
  const key = status ?? "None";
  const c = COLOURS[key];
  const size = selected ? 36 : 28;
  return L.divIcon({
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div class="site-marker" style="width:${size}px;height:${size}px">${
      key === "Poor" ? `<span class="pulse" style="background:${c}"></span>` : ""
    }<span class="dot" style="background:${c}">${GLYPH[key]}</span></div>`,
  });
}

export function pickerIcon() {
  return L.divIcon({
    className: "",
    iconSize: [30, 42],
    iconAnchor: [15, 40],
    html: `<svg width="30" height="42" viewBox="0 0 30 42"><path d="M15 1C7 1 1 7 1 15c0 10 14 26 14 26s14-16 14-26C29 7 23 1 15 1z" fill="#22d3ee" stroke="#04111f" stroke-width="2"/><circle cx="15" cy="15" r="5" fill="#04111f"/></svg>`,
  });
}

export function clusterIcon(count: number) {
  const size = count < 10 ? 38 : count < 50 ? 46 : 54;
  return L.divIcon({
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div class="cluster-marker" style="width:${size}px;height:${size}px">${count}</div>`,
  });
}
