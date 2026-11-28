"use client";

import { Loader2, LocateFixed, Search, Trash2, Undo2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CROP_LABELS, CROPS, type Crop } from "@/config/crops";
import { areaHa, type LngLat, MAX_VERTICES } from "@/lib/geo/polygon";
import type { PublicField } from "@/models/field";
import { saveField } from "../actions";
import { FieldMap, type MapFocus } from "./field-map";

const selectClass =
  "h-12 w-full rounded-lg border-2 border-input bg-background px-3 text-base";

/** Nominatim: free, max 1 request per second, so it runs only on submit. */
async function searchPlace(q: string) {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.search = new URLSearchParams({
    q,
    format: "json",
    limit: "1",
    countrycodes: "ar",
    "accept-language": "es",
  }).toString();
  const res = await fetch(url);
  if (!res.ok) return null;
  const [hit] = (await res.json()) as { boundingbox: string[] }[];
  if (!hit) return null;
  const [s, n, w, e] = hit.boundingbox.map(Number);
  return [s, w, n, e] as [number, number, number, number];
}

export function FieldEditor({
  field,
  others,
}: {
  /** The field being edited; absent when creating one. */
  field?: PublicField;
  /** The role's other fields, drawn for reference. */
  others: PublicField[];
}) {
  const [points, setPoints] = useState<LngLat[]>(field?.boundary ?? []);
  const [name, setName] = useState(field?.name ?? "");
  const [crop, setCrop] = useState<Crop | "">(field?.crop ?? "");
  const [notes, setNotes] = useState(field?.notes ?? "");
  const [query, setQuery] = useState("");
  const [focus, setFocus] = useState<MapFocus>();
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const ha = points.length >= 3 ? areaHa(points) : 0;

  async function onSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim() || searching) return;
    setSearching(true);
    try {
      const bounds = await searchPlace(query.trim());
      if (bounds) {
        setFocus({ bounds, key: Date.now() });
        setError(null);
      } else setError("No encontramos ese lugar.");
    } catch {
      setError("No pudimos buscar el lugar. Revisa la conexión.");
    } finally {
      setSearching(false);
    }
  }

  function goToMe() {
    navigator.geolocation?.getCurrentPosition(
      (pos) =>
        setFocus({
          point: { lat: pos.coords.latitude, lng: pos.coords.longitude },
          key: Date.now(),
        }),
      () => setError("No pudimos obtener tu ubicación."),
      { timeout: 15000 },
    );
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (points.length < 3)
      return setError("Marca en el mapa al menos 3 puntos del contorno.");
    setError(null);
    startTransition(async () => {
      const res = await saveField({
        id: field?.id,
        name,
        crop: crop || undefined,
        notes: notes.trim() || undefined,
        boundary: points,
      });
      if (res?.error) setError(res.error);
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={onSearch} className="flex gap-2">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar localidad (ej. Pergamino)"
          aria-label="Buscar localidad"
          className="h-12 text-base"
        />
        <Button
          type="submit"
          variant="outline"
          className="h-12 shrink-0"
          disabled={searching}
          aria-label="Buscar"
        >
          {searching ? (
            <Loader2 className="size-5 animate-spin" aria-hidden />
          ) : (
            <Search className="size-5" aria-hidden />
          )}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-12 shrink-0"
          onClick={goToMe}
          aria-label="Ir a mi ubicación"
        >
          <LocateFixed className="size-5" aria-hidden />
        </Button>
      </form>

      <FieldMap
        fields={others}
        draft={points}
        onDraftChange={(p) => setPoints(p.slice(0, MAX_VERTICES))}
        focus={focus}
        className="h-[55vh] min-h-80"
      />

      <div className="flex items-center gap-2 text-base">
        <span className="flex-1">
          {points.length < 3
            ? `Toca el mapa para marcar el contorno del campo (${points.length} de al menos 3 puntos).`
            : `${points.length} puntos · ${ha.toLocaleString("es-AR", { maximumFractionDigits: 1 })} ha`}
        </span>
        <Button
          type="button"
          variant="outline"
          className="h-11"
          disabled={!points.length}
          onClick={() => setPoints((p) => p.slice(0, -1))}
        >
          <Undo2 className="size-5" aria-hidden /> Deshacer
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11"
          disabled={!points.length}
          onClick={() => setPoints([])}
          aria-label="Borrar contorno"
        >
          <Trash2 className="size-5" aria-hidden />
        </Button>
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="field-name" className="text-base font-semibold">
            Nombre
          </Label>
          <Input
            id="field-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            required
            placeholder="Ej. Lote 4 – La Esperanza"
            className="h-12 text-base"
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="field-crop" className="text-base font-semibold">
            Cultivo actual (opcional)
          </Label>
          <select
            id="field-crop"
            value={crop}
            onChange={(e) => setCrop(e.target.value as Crop | "")}
            className={selectClass}
          >
            <option value="">Sin indicar</option>
            {CROPS.map((c) => (
              <option key={c} value={c}>
                {CROP_LABELS[c]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="field-notes" className="text-base font-semibold">
            Notas (opcional)
          </Label>
          <Textarea
            id="field-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={500}
            placeholder="Ej. antecesor maíz, siembra directa, bajo con anegamiento"
            className="min-h-24 text-base"
          />
        </div>
        {error && (
          <p
            role="alert"
            className="rounded-lg border-2 border-destructive bg-destructive/10 p-3 text-base"
          >
            {error}
          </p>
        )}
        <Button type="submit" className="h-14 text-lg" disabled={pending}>
          {pending && <Loader2 className="size-5 animate-spin" aria-hidden />}
          {field ? "Guardar cambios" : "Guardar campo"}
        </Button>
      </form>
    </div>
  );
}
