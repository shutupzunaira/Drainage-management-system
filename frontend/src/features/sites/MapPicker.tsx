/** Click (or drag the pin) to choose latitude/longitude. */
import { MapContainer, Marker, useMapEvents } from "react-leaflet";
import { OsmTiles, pickerIcon } from "@/features/map/leaflet";

function ClickHandler({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onPick(e.latlng.lat, e.latlng.lng) });
  return null;
}

export default function MapPicker({
  lat,
  lng,
  center,
  onPick,
}: {
  lat: number | undefined;
  lng: number | undefined;
  center: { lat: number; lng: number };
  onPick: (lat: number, lng: number) => void;
}) {
  const has = lat !== undefined && lng !== undefined && !Number.isNaN(lat) && !Number.isNaN(lng);
  return (
    <div className="h-64 overflow-hidden rounded-2xl border border-border">
      <MapContainer center={has ? [lat, lng] : [center.lat, center.lng]} zoom={17} className="size-full" scrollWheelZoom>
        <OsmTiles />
        <ClickHandler onPick={(a, b) => onPick(Number(a.toFixed(6)), Number(b.toFixed(6)))} />
        {has && (
          <Marker
            position={[lat, lng]}
            icon={pickerIcon()}
            draggable
            eventHandlers={{
              dragend: (e) => {
                const p = (e.target as L.Marker).getLatLng();
                onPick(Number(p.lat.toFixed(6)), Number(p.lng.toFixed(6)));
              },
            }}
          />
        )}
      </MapContainer>
    </div>
  );
}
