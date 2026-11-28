"use client";

import {
  Loader2,
  LocateFixed,
  MousePointerClick,
  Search,
  Trash2,
  Undo2,
} from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CROP_LABELS, CROPS, type Crop } from "@/config/crops";
import { areaHa, type LngLat, MAX_VERTICES } from "@/lib/geo/polygon";
import type { PublicField } from "@/models/field";
import { saveField } from "../actions";
import { CROP_COLORS } from "./crop-colors";
import { CropSwatch } from "./crop-legend";
import { FieldMap, type MapFocus } from "./field-map";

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

const glass =
  "bg-ink/85 text-ink-foreground shadow-lg backdrop-blur outline-none";
const glassBtn = `${glass} flex size-11 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-ink focus-visible:ring-3 focus-visible:ring-pollen/70 disabled:opacity-40`;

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
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const ha = points.length >= 3 ? areaHa(points) : 0;
  const haText = ha.toLocaleString("es-AR", { maximumFractionDigits: 1 });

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
    if (!navigator.geolocation)
      return setError("Este dispositivo no permite obtener la ubicación.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setFocus({
          point: { lat: pos.coords.latitude, lng: pos.coords.longitude },
          key: Date.now(),
        });
      },
      () => {
        setLocating(false);
        setError("No pudimos obtener tu ubicación.");
      },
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

  const searchBar = (
    <form onSubmit={onSearch} className="flex w-full max-w-md gap-2">
      <div
        className={`${glass} flex h-11 min-w-0 flex-1 items-center rounded-xl pr-1 pl-3 focus-within:ring-3 focus-within:ring-pollen/70`}
      >
        <Search className="size-4 shrink-0 text-ink-muted" aria-hidden />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar localidad"
          aria-label="Buscar localidad"
          enterKeyHint="search"
          className="h-full min-w-0 flex-1 bg-transparent px-2 text-base text-ink-foreground outline-none placeholder:text-ink-muted"
        />
        {searching && (
          <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
        )}
      </div>
      <button
        type="button"
        className={glassBtn}
        onClick={goToMe}
        disabled={locating}
        aria-label="Ir a mi ubicación"
        title="Mi ubicación"
      >
        {locating ? (
          <Loader2 className="size-5 animate-spin" aria-hidden />
        ) : (
          <LocateFixed className="size-5" aria-hidden />
        )}
      </button>
    </form>
  );

  const drawBar = (
    <div className="flex max-w-full items-center gap-2">
      <p
        aria-live="polite"
        className={`${glass} flex h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium`}
      >
        {points.length < 3 ? (
          <>
            <MousePointerClick
              className="size-4 shrink-0 text-pollen"
              aria-hidden
            />
            <span>
              Toca el borde{" "}
              <span className="font-mono text-ink-muted">
                {points.length}/3
              </span>
            </span>
          </>
        ) : (
          <span className="font-mono whitespace-nowrap">
            {haText} ha
            <span className="text-ink-muted"> · {points.length} pts</span>
          </span>
        )}
      </p>
      <button
        type="button"
        className={glassBtn}
        disabled={!points.length}
        onClick={() => setPoints((p) => p.slice(0, -1))}
        aria-label="Deshacer el último punto"
        title="Deshacer"
      >
        <Undo2 className="size-5" aria-hidden />
      </button>
      <button
        type="button"
        className={glassBtn}
        disabled={!points.length}
        onClick={() => setPoints([])}
        aria-label="Borrar contorno"
        title="Borrar contorno"
      >
        <Trash2 className="size-5" aria-hidden />
      </button>
    </div>
  );

  return (
    <div className="grid flex-1 gap-6 lg:grid-cols-[minmax(0,1fr)_23rem] xl:grid-cols-[minmax(0,1fr)_26rem]">
      <div className="flex flex-col gap-2 lg:sticky lg:top-6 lg:h-[calc(100dvh-9.5rem)]">
        <FieldMap
          fields={others}
          draft={points}
          onDraftChange={(p) => setPoints(p.slice(0, MAX_VERTICES))}
          focus={focus}
          topLeft={searchBar}
          bottomLeft={drawBar}
          expandable
          className="h-[62vh] min-h-96 lg:h-auto lg:flex-1"
        />
        <p className="text-sm text-muted-foreground">
          Arrastra un punto para moverlo. Toca un punto intermedio para agregar
          uno nuevo entre dos.
        </p>
      </div>

      <form
        onSubmit={onSubmit}
        className="flex flex-col gap-5 self-start rounded-2xl border-2 border-border bg-card p-4 sm:p-5"
      >
        <div className="flex items-baseline justify-between gap-3">
          <p className="eyebrow">Datos del campo</p>
          <p className="font-mono text-sm">{ha ? `${haText} ha` : "— ha"}</p>
        </div>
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
            className="h-12 bg-background text-base"
          />
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-base font-semibold">
            Cultivo actual{" "}
            <span className="font-normal text-muted-foreground">
              (opcional)
            </span>
          </legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
            {[...CROPS, "" as const].map((c) => (
              <label
                key={c || "none"}
                className="flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border-2 border-border bg-background px-3 text-base font-medium transition-colors hover:border-primary/50 has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
              >
                <input
                  type="radio"
                  name="field-crop"
                  value={c}
                  checked={crop === c}
                  onChange={() => setCrop(c)}
                  className="sr-only"
                />
                <CropSwatch color={CROP_COLORS[c || "none"]} />
                {c ? CROP_LABELS[c] : "Sin indicar"}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-col gap-2">
          <Label htmlFor="field-notes" className="text-base font-semibold">
            Notas{" "}
            <span className="font-normal text-muted-foreground">
              (opcional)
            </span>
          </Label>
          <Textarea
            id="field-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={500}
            placeholder="Ej. antecesor maíz, siembra directa, bajo con anegamiento"
            className="min-h-24 bg-background text-base"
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
        <div className="flex flex-col gap-2">
          <Button type="submit" className="h-14 text-lg" disabled={pending}>
            {pending && <Loader2 className="size-5 animate-spin" aria-hidden />}
            {field ? "Guardar cambios" : "Guardar campo"}
          </Button>
          <Link
            href={field ? `/campos/${field.id}` : "/campos"}
            className={buttonVariants({
              variant: "ghost",
              className: "h-12 text-base",
            })}
          >
            Cancelar
          </Link>
        </div>
      </form>
    </div>
  );
}
