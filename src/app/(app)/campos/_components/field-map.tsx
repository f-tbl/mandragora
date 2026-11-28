"use client";

import "leaflet/dist/leaflet.css";
import type * as L from "leaflet";
import { useEffect, useRef } from "react";
import type { LngLat } from "@/lib/geo/polygon";
import type { PublicField } from "@/models/field";

// Leaflet touches `window` on import, so it's loaded in the effect, never on the server.
type Leaflet = typeof import("leaflet");

/** Pampa húmeda: where most fields will be. */
const DEFAULT_VIEW: { center: L.LatLngTuple; zoom: number } = {
  center: [-34.6, -61],
  zoom: 6,
};

const toLatLng = ([lng, lat]: LngLat): L.LatLngTuple => [lat, lng];

const FIELD_STYLE = { color: "#C9E3B5", weight: 2, fillOpacity: 0.25 };
const DRAFT_STYLE = { color: "#F5C451", weight: 3, fillOpacity: 0.2 };

export type MapFocus = {
  /** [south, west, north, east], as Nominatim returns it, or a single point. */
  bounds?: [number, number, number, number];
  point?: { lat: number; lng: number };
  key: number;
};

/**
 * Leaflet map with OpenStreetMap and Esri satellite tiles (free, no API key).
 * Shows the role's own fields; with `onDraftChange`, each click adds a vertex
 * of the field being drawn.
 */
export function FieldMap({
  fields,
  draft,
  onDraftChange,
  onFieldClick,
  focus,
  className = "h-80",
}: {
  fields: PublicField[];
  draft?: LngLat[];
  onDraftChange?: (points: LngLat[]) => void;
  onFieldClick?: (id: string) => void;
  focus?: MapFocus;
  className?: string;
}) {
  const el = useRef<HTMLDivElement>(null);
  const lib = useRef<Leaflet | null>(null);
  const map = useRef<L.Map | null>(null);
  const fieldLayer = useRef<L.LayerGroup | null>(null);
  const draftLayer = useRef<L.LayerGroup | null>(null);
  const fitted = useRef(false);
  // Latest props for the click handler, which is attached once.
  const latest = useRef({ draft, onDraftChange, onFieldClick });
  useEffect(() => {
    latest.current = { draft, onDraftChange, onFieldClick };
  });

  const ready = useRef<Promise<void> | null>(null);

  useEffect(() => {
    let cancelled = false;
    ready.current = import("leaflet").then((leaflet) => {
      if (cancelled || !el.current || map.current) return;
      lib.current = leaflet;
      const m = leaflet.map(el.current, { zoomControl: true });
      const satellite = leaflet.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        {
          maxZoom: 19,
          attribution:
            "Imágenes &copy; Esri, Maxar, Earthstar Geographics y la comunidad GIS",
        },
      );
      const streets = leaflet.tileLayer(
        "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        },
      );
      satellite.addTo(m);
      leaflet.control
        .layers({ Satélite: satellite, Mapa: streets }, undefined, {
          position: "topright",
        })
        .addTo(m);
      m.setView(DEFAULT_VIEW.center, DEFAULT_VIEW.zoom);
      fieldLayer.current = leaflet.layerGroup().addTo(m);
      draftLayer.current = leaflet.layerGroup().addTo(m);
      m.on("click", (e: L.LeafletMouseEvent) => {
        const { draft: points, onDraftChange: change } = latest.current;
        if (!change) return;
        change([...(points ?? []), [e.latlng.lng, e.latlng.lat]]);
      });
      map.current = m;
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
      fitted.current = false;
    };
  }, []);

  // Saved fields.
  useEffect(() => {
    void ready.current?.then(() => {
      const leaflet = lib.current;
      const m = map.current;
      const layer = fieldLayer.current;
      if (!leaflet || !m || !layer) return;
      layer.clearLayers();
      const all: L.LatLngTuple[] = [];
      for (const f of fields) {
        const latlngs = f.boundary.map(toLatLng);
        all.push(...latlngs);
        const poly = leaflet
          .polygon(latlngs, FIELD_STYLE)
          .bindTooltip(f.name, { sticky: true });
        poly.on("click", (e) => {
          if (latest.current.onDraftChange) return; // drawing: let the map add a vertex
          leaflet.DomEvent.stopPropagation(e);
          latest.current.onFieldClick?.(f.id);
        });
        poly.addTo(layer);
      }
      // Fit once, so later updates don't move the view while the user works.
      if (!fitted.current && all.length) {
        const extra = (latest.current.draft ?? []).map(toLatLng);
        m.fitBounds(leaflet.latLngBounds([...all, ...extra]), {
          padding: [24, 24],
          maxZoom: 16,
        });
        fitted.current = true;
      }
    });
  }, [fields]);

  // The field being drawn.
  useEffect(() => {
    void ready.current?.then(() => {
      const leaflet = lib.current;
      const m = map.current;
      const layer = draftLayer.current;
      if (!leaflet || !m || !layer) return;
      layer.clearLayers();
      const latlngs = (draft ?? []).map(toLatLng);
      if (latlngs.length >= 3)
        leaflet.polygon(latlngs, DRAFT_STYLE).addTo(layer);
      else if (latlngs.length === 2)
        leaflet.polyline(latlngs, DRAFT_STYLE).addTo(layer);
      for (const p of latlngs)
        leaflet
          .circleMarker(p, {
            radius: 6,
            color: "#14261A",
            weight: 2,
            fillColor: "#F5C451",
            fillOpacity: 1,
            interactive: false,
          })
          .addTo(layer);
      if (!fitted.current && latlngs.length >= 3) {
        m.fitBounds(leaflet.latLngBounds(latlngs), {
          padding: [24, 24],
          maxZoom: 16,
        });
        fitted.current = true;
      }
    });
  }, [draft]);

  // Search results and "my location".
  useEffect(() => {
    if (!focus) return;
    void ready.current?.then(() => {
      const m = map.current;
      if (!m) return;
      fitted.current = true;
      if (focus.bounds) {
        const [s, w, n, e] = focus.bounds;
        m.fitBounds(
          [
            [s, w],
            [n, e],
          ],
          { maxZoom: 15 },
        );
      } else if (focus.point) {
        m.setView([focus.point.lat, focus.point.lng], 15);
      }
    });
  }, [focus]);

  return (
    <div
      ref={el}
      role="application"
      aria-label="Mapa de campos"
      className={`${className} z-0 w-full overflow-hidden rounded-2xl border-2 border-border ${onDraftChange ? "cursor-crosshair" : ""}`}
    />
  );
}
