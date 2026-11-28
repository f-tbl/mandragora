"use client";

import "leaflet/dist/leaflet.css";
import type * as L from "leaflet";
import { Expand, Layers, Minus, Plus, Scan, Shrink } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { areaHa, type LngLat } from "@/lib/geo/polygon";
import type { PublicField } from "@/models/field";
import { CROP_COLORS } from "./crop-colors";

// Leaflet touches `window` on import, so it's loaded in the effect, never on the server.
type Leaflet = typeof import("leaflet");

/** Pampa húmeda: where most fields will be. */
const DEFAULT_VIEW: { center: L.LatLngTuple; zoom: number } = {
  center: [-34.6, -61],
  zoom: 6,
};

/** Below this zoom the field names would pile up, so they're hidden. */
const LABEL_MIN_ZOOM = 12;

const toLatLng = ([lng, lat]: LngLat): L.LatLngTuple => [lat, lng];

const fieldStyle = (f: PublicField, state: "idle" | "hot" | "dim") => {
  const color = CROP_COLORS[f.crop ?? "none"];
  return {
    color: state === "hot" ? "#f2f5ef" : color,
    fillColor: color,
    weight: state === "hot" ? 3.5 : 2,
    opacity: state === "dim" ? 0.7 : 1,
    fillOpacity: state === "hot" ? 0.5 : state === "dim" ? 0.12 : 0.28,
  };
};

const DRAFT_STYLE: L.PathOptions = {
  color: "#f2f5ef",
  weight: 3,
  dashArray: "8 6",
  fillColor: "#f2f5ef",
  fillOpacity: 0.18,
  interactive: false,
};

const ha = (n: number) =>
  `${n.toLocaleString("es-AR", { maximumFractionDigits: 1 })} ha`;

/** Tooltip content built as DOM, never as HTML: field names are user input. */
function label(name: string, detail?: string) {
  const el = document.createElement("span");
  el.textContent = name;
  if (detail) {
    const small = document.createElement("small");
    small.textContent = detail;
    el.append(small);
  }
  return el;
}

export type MapFocus = {
  /** [south, west, north, east], as Nominatim returns it, or a single point. */
  bounds?: [number, number, number, number];
  point?: { lat: number; lng: number };
  key: number;
};

type Base = "satellite" | "streets";

const ctrl =
  "flex size-11 items-center justify-center bg-ink/85 text-ink-foreground backdrop-blur outline-none transition-colors hover:bg-ink focus-visible:ring-3 focus-visible:ring-pollen/70 disabled:opacity-40";

/**
 * Leaflet map with Esri satellite and OpenStreetMap tiles (free, no API key).
 * Shows the role's own fields colored by crop; with `onDraftChange`, each tap
 * adds a vertex of the field being drawn, vertices can be dragged and the
 * midpoint handles insert new ones.
 */
export function FieldMap({
  fields,
  draft,
  onDraftChange,
  onFieldClick,
  onFieldHover,
  highlightId,
  focus,
  topLeft,
  bottomLeft,
  expandable = false,
  className = "h-80",
}: {
  fields: PublicField[];
  draft?: LngLat[];
  onDraftChange?: (points: LngLat[]) => void;
  onFieldClick?: (id: string) => void;
  onFieldHover?: (id: string | null) => void;
  /** A field to emphasize, e.g. the one hovered in a list. */
  highlightId?: string | null;
  focus?: MapFocus;
  /** Overlays drawn over the map's corners, kept when it goes full screen. */
  topLeft?: ReactNode;
  bottomLeft?: ReactNode;
  expandable?: boolean;
  className?: string;
}) {
  const el = useRef<HTMLDivElement>(null);
  const lib = useRef<Leaflet | null>(null);
  const map = useRef<L.Map | null>(null);
  const tiles = useRef<Record<Base, L.Layer[]> | null>(null);
  const fieldLayer = useRef<L.LayerGroup | null>(null);
  const draftLayer = useRef<L.LayerGroup | null>(null);
  const polygons = useRef(new Map<string, L.Polygon>());
  const fitted = useRef(false);
  const [base, setBase] = useState<Base>("satellite");
  const [expanded, setExpanded] = useState(false);

  // Latest props for handlers that are attached once.
  const latest = useRef({
    draft,
    onDraftChange,
    onFieldClick,
    onFieldHover,
    highlightId,
    fields,
  });
  useEffect(() => {
    latest.current = {
      draft,
      onDraftChange,
      onFieldClick,
      onFieldHover,
      highlightId,
      fields,
    };
  });

  const ready = useRef<Promise<void> | null>(null);
  const drawing = Boolean(onDraftChange);

  useEffect(() => {
    let cancelled = false;
    ready.current = import("leaflet").then((leaflet) => {
      if (cancelled || !el.current || map.current) return;
      lib.current = leaflet;
      const m = leaflet.map(el.current, {
        zoomControl: false,
        attributionControl: true,
      });
      m.attributionControl.setPrefix(false);
      const esri = "https://server.arcgisonline.com/ArcGIS/rest/services";
      tiles.current = {
        satellite: [
          leaflet.tileLayer(
            `${esri}/World_Imagery/MapServer/tile/{z}/{y}/{x}`,
            {
              maxZoom: 19,
              attribution: "Imágenes &copy; Esri, Maxar, Earthstar Geographics",
            },
          ),
          // Town and road names over the imagery, to find your way to the field.
          leaflet.tileLayer(
            `${esri}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`,
            { maxZoom: 19, opacity: 0.9 },
          ),
        ],
        streets: [
          leaflet.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 19,
            attribution:
              '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          }),
        ],
      };
      for (const t of tiles.current.satellite) t.addTo(m);
      leaflet.control
        .scale({ imperial: false, position: "bottomright" })
        .addTo(m);
      m.setView(DEFAULT_VIEW.center, DEFAULT_VIEW.zoom);
      fieldLayer.current = leaflet.layerGroup().addTo(m);
      draftLayer.current = leaflet.layerGroup().addTo(m);

      const syncFar = () =>
        m
          .getContainer()
          .classList.toggle("mg-far", m.getZoom() < LABEL_MIN_ZOOM);
      m.on("zoomend", syncFar);
      syncFar();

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
      polygons.current.clear();
      fitted.current = false;
    };
  }, []);

  // Base layer.
  useEffect(() => {
    void ready.current?.then(() => {
      const m = map.current;
      const t = tiles.current;
      if (!m || !t) return;
      for (const [key, layers] of Object.entries(t))
        for (const layer of layers)
          if (key === base) layer.addTo(m);
          else layer.remove();
    });
  }, [base]);

  // Full screen: Leaflet must re-measure after the container resizes.
  useEffect(() => {
    if (!expandable) return;
    document.body.style.overflow = expanded ? "hidden" : "";
    const id = requestAnimationFrame(() => map.current?.invalidateSize());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpanded(false);
    };
    if (expanded) window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [expanded, expandable]);

  function fitAll() {
    const leaflet = lib.current;
    const m = map.current;
    if (!leaflet || !m) return;
    const pts = [
      ...latest.current.fields.flatMap((f) => f.boundary.map(toLatLng)),
      ...(latest.current.draft ?? []).map(toLatLng),
    ];
    if (pts.length)
      m.fitBounds(leaflet.latLngBounds(pts), {
        padding: [48, 48],
        maxZoom: 16,
      });
    else m.setView(DEFAULT_VIEW.center, DEFAULT_VIEW.zoom);
  }

  // Saved fields.
  useEffect(() => {
    void ready.current?.then(() => {
      const leaflet = lib.current;
      const m = map.current;
      const layer = fieldLayer.current;
      if (!leaflet || !m || !layer) return;
      layer.clearLayers();
      polygons.current.clear();
      const all: L.LatLngTuple[] = [];
      const editing = Boolean(latest.current.onDraftChange);
      for (const f of fields) {
        const latlngs = f.boundary.map(toLatLng);
        all.push(...latlngs);
        const idle = () =>
          f.id === latest.current.highlightId
            ? "hot"
            : editing
              ? "dim"
              : "idle";
        const poly = leaflet
          .polygon(latlngs, fieldStyle(f, idle()))
          .bindTooltip(label(f.name, ha(f.areaHa)), {
            permanent: true,
            direction: "center",
            className: "mg-label",
            interactive: false,
          });
        if (!editing) {
          poly.on("mouseover", () => {
            poly.setStyle(fieldStyle(f, "hot"));
            latest.current.onFieldHover?.(f.id);
          });
          poly.on("mouseout", () => {
            poly.setStyle(fieldStyle(f, idle()));
            latest.current.onFieldHover?.(null);
          });
          poly.on("click", (e) => {
            leaflet.DomEvent.stopPropagation(e);
            latest.current.onFieldClick?.(f.id);
          });
        }
        poly.addTo(layer);
        polygons.current.set(f.id, poly);
      }
      // Fit once, so later updates don't move the view while the user works.
      if (!fitted.current && all.length) {
        const extra = (latest.current.draft ?? []).map(toLatLng);
        m.fitBounds(leaflet.latLngBounds([...all, ...extra]), {
          padding: [48, 48],
          maxZoom: 16,
        });
        fitted.current = true;
      }
    });
  }, [fields]);

  // Emphasis coming from outside the map (a hovered list row).
  useEffect(() => {
    void ready.current?.then(() => {
      const editing = Boolean(latest.current.onDraftChange);
      for (const f of latest.current.fields) {
        const poly = polygons.current.get(f.id);
        if (!poly) continue;
        const hot = f.id === highlightId;
        poly.setStyle(fieldStyle(f, hot ? "hot" : editing ? "dim" : "idle"));
        if (hot) poly.bringToFront();
      }
    });
  }, [highlightId]);

  // The field being drawn.
  useEffect(() => {
    void ready.current?.then(() => {
      const leaflet = lib.current;
      const m = map.current;
      const layer = draftLayer.current;
      if (!leaflet || !m || !layer) return;
      layer.clearLayers();
      const points = draft ?? [];
      const latlngs = points.map(toLatLng);
      const change = (next: LngLat[]) => latest.current.onDraftChange?.(next);

      let shape: L.Polyline<GeoJSON.Geometry> | null = null;
      if (latlngs.length >= 3) {
        shape = leaflet
          .polygon(latlngs, DRAFT_STYLE)
          .bindTooltip(label(ha(areaHa(points))), {
            permanent: true,
            direction: "center",
            className: "mg-label mg-draft-label",
          });
      } else if (latlngs.length === 2) {
        shape = leaflet.polyline(latlngs, DRAFT_STYLE);
      }
      shape?.addTo(layer);

      // Handles between consecutive vertices: tap or drag one to insert a vertex.
      if (latlngs.length >= 2) {
        const pairs = latlngs.length >= 3 ? latlngs.length : 1;
        for (let i = 0; i < pairs; i++) {
          const a = points[i];
          const b = points[(i + 1) % points.length];
          const mid: LngLat = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          const insert = (p: LngLat) =>
            change([...points.slice(0, i + 1), p, ...points.slice(i + 1)]);
          leaflet
            .marker(toLatLng(mid), {
              draggable: true,
              keyboard: false,
              title: "Agregar un punto aquí",
              icon: leaflet.divIcon({
                className: "mg-midpoint",
                iconSize: [14, 14],
              }),
            })
            .on("click", () => insert(mid))
            .on("dragend", (e) => {
              const { lat, lng } = (e.target as L.Marker).getLatLng();
              insert([lng, lat]);
            })
            .addTo(layer);
        }
      }

      latlngs.forEach((p, i) => {
        const marker = leaflet.marker(p, {
          draggable: true,
          keyboard: false,
          title: `Punto ${i + 1}: arrástralo para moverlo`,
          icon: leaflet.divIcon({
            className: `mg-vertex${i === 0 ? " mg-first" : ""}`,
            iconSize: [20, 20],
          }),
        });
        marker.on("drag", () => {
          if (!shape) return;
          const live: L.LatLngExpression[] = [...latlngs];
          live[i] = marker.getLatLng();
          shape.setLatLngs(live);
        });
        marker.on("dragend", () => {
          const { lat, lng } = marker.getLatLng();
          change(points.map((q, j) => (j === i ? [lng, lat] : q)));
        });
        marker.addTo(layer);
      });

      if (!fitted.current && latlngs.length >= 3) {
        m.fitBounds(leaflet.latLngBounds(latlngs), {
          padding: [48, 48],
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
      className={`isolate overflow-hidden bg-ink shadow-[0_1px_0_rgb(20_38_26/0.08),0_12px_32px_-16px_rgb(20_38_26/0.45)] ${
        expanded
          ? "fixed inset-0 z-[60] rounded-none"
          : `relative w-full rounded-2xl ${className}`
      }`}
    >
      <div
        ref={el}
        role="application"
        aria-label={
          drawing
            ? "Mapa: toca para marcar el contorno del campo"
            : "Mapa de campos"
        }
        className={`absolute inset-0 z-0 ${drawing ? "cursor-crosshair" : ""}`}
      />

      {topLeft && (
        <div className="pointer-events-none absolute top-3 right-16 left-3 z-[1000] flex [&>*]:pointer-events-auto">
          {topLeft}
        </div>
      )}

      <div className="absolute top-3 right-3 z-[1000] flex flex-col overflow-hidden rounded-xl shadow-lg">
        <button
          type="button"
          className={ctrl}
          onClick={() =>
            setBase((b) => (b === "satellite" ? "streets" : "satellite"))
          }
          aria-label={
            base === "satellite" ? "Ver mapa de calles" : "Ver satélite"
          }
          title={base === "satellite" ? "Mapa de calles" : "Satélite"}
        >
          <Layers className="size-5" aria-hidden />
        </button>
        <button
          type="button"
          className={`${ctrl} border-t border-ink-foreground/15`}
          onClick={fitAll}
          aria-label="Ver todos los campos"
          title="Ver todo"
        >
          <Scan className="size-5" aria-hidden />
        </button>
        {expandable && (
          <button
            type="button"
            className={`${ctrl} border-t border-ink-foreground/15`}
            onClick={() => setExpanded((x) => !x)}
            aria-label={
              expanded ? "Salir de pantalla completa" : "Pantalla completa"
            }
            aria-pressed={expanded}
            title={
              expanded ? "Salir de pantalla completa" : "Pantalla completa"
            }
          >
            {expanded ? (
              <Shrink className="size-5" aria-hidden />
            ) : (
              <Expand className="size-5" aria-hidden />
            )}
          </button>
        )}
      </div>

      <div className="absolute right-3 bottom-12 z-[1000] flex flex-col overflow-hidden rounded-xl shadow-lg">
        <button
          type="button"
          className={ctrl}
          onClick={() => map.current?.zoomIn()}
          aria-label="Acercar"
        >
          <Plus className="size-5" aria-hidden />
        </button>
        <button
          type="button"
          className={`${ctrl} border-t border-ink-foreground/15`}
          onClick={() => map.current?.zoomOut()}
          aria-label="Alejar"
        >
          <Minus className="size-5" aria-hidden />
        </button>
      </div>

      {bottomLeft && (
        <div className="pointer-events-none absolute right-16 bottom-3 left-3 z-[1000] flex items-end [&>*]:pointer-events-auto">
          {bottomLeft}
        </div>
      )}
    </div>
  );
}
