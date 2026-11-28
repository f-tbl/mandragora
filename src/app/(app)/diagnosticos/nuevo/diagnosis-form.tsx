"use client";

import { Camera, Check, Loader2, MapPin, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CROP_LABELS, CROPS, type Crop } from "@/config/crops";
import {
  COLORS,
  DISTRIBUTIONS,
  type Option,
  ORGANS,
  PHENOLOGY,
  SYMPTOM_TYPES,
  WEATHER,
} from "@/config/form-options";
import { compressPhoto } from "@/lib/image/compress";
import { MAX_PHOTOS } from "@/models/diagnosis";
import { createDiagnosis } from "./actions";

type Photo = { file: File; url: string };
type Geo =
  | { state: "off" }
  | { state: "asking" }
  | { state: "on"; lat: number; lng: number }
  | { state: "denied" };

const chip =
  "inline-flex min-h-11 cursor-pointer items-center rounded-full border-2 border-border bg-card px-4 text-base has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50";

function Chips({
  name,
  options,
  type = "checkbox",
}: {
  name: string;
  options: Option[];
  type?: "checkbox" | "radio";
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <label key={o.value} className={chip}>
          <input type={type} name={name} value={o.value} className="sr-only" />
          {o.label}
        </label>
      ))}
    </div>
  );
}

function Field({
  legend,
  children,
}: {
  legend: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-3 text-lg font-semibold">{legend}</legend>
      {children}
    </fieldset>
  );
}

export function DiagnosisForm() {
  const router = useRouter();
  const [crop, setCrop] = useState<Crop | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [geo, setGeo] = useState<Geo>({ state: "off" });
  const [steps, setSteps] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [compressing, setCompressing] = useState(false);

  const photosRef = useRef(photos);
  photosRef.current = photos;
  useEffect(
    () => () => {
      for (const p of photosRef.current) URL.revokeObjectURL(p.url);
    },
    [],
  );

  function removePhoto(p: Photo) {
    URL.revokeObjectURL(p.url);
    setPhotos((prev) => prev.filter((x) => x !== p));
  }

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    setCompressing(true);
    setError(null);
    try {
      const room = MAX_PHOTOS - photos.length;
      const compressed = await Promise.all(
        Array.from(files).slice(0, room).map(compressPhoto),
      );
      setPhotos((prev) => [
        ...prev,
        ...compressed.map((file) => ({ file, url: URL.createObjectURL(file) })),
      ]);
      if (files.length > room)
        setError(`Puedes subir hasta ${MAX_PHOTOS} fotos.`);
    } catch {
      setError("No pudimos procesar una de las fotos. Prueba con otra.");
    } finally {
      setCompressing(false);
    }
  }

  function askLocation() {
    if (!("geolocation" in navigator)) return setGeo({ state: "denied" });
    setGeo({ state: "asking" });
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        setGeo({
          state: "on",
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        }),
      () => setGeo({ state: "denied" }),
      { enableHighAccuracy: false, timeout: 15000 },
    );
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!crop) return setError("Selecciona el cultivo.");
    const fd = new FormData(e.currentTarget);
    fd.delete("photos");
    for (const p of photos) fd.append("photos", p.file);
    if (geo.state === "on") {
      fd.set("lat", String(geo.lat));
      fd.set("lng", String(geo.lng));
    }

    setBusy(true);
    setError(null);
    setSteps([]);
    try {
      for await (const ev of await createDiagnosis(fd)) {
        if (ev.type === "step") setSteps((s) => [...s, ev.step]);
        else if (ev.type === "error") setError(ev.error);
        else router.push(`/diagnosticos/${ev.diagnosis.id}`);
      }
    } catch {
      setError("Se perdió la conexión con el servidor. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  // The form stays mounted (only hidden) while analyzing, so an error doesn't wipe
  // what the user already selected.
  const showProgress = busy || (steps.length > 0 && !error);

  return (
    <>
      {showProgress && (
        <section aria-live="polite" className="flex flex-col gap-4 py-6">
          <h2 className="text-xl font-semibold">Analizando…</h2>
          <ol className="flex flex-col gap-3">
            {steps.map((s, i) => {
              const done = i < steps.length - 1 || !busy;
              return (
                <li key={s} className="flex items-center gap-3 text-lg">
                  {done ? (
                    <Check className="size-6 text-primary" aria-hidden />
                  ) : (
                    <Loader2 className="size-6 animate-spin" aria-hidden />
                  )}
                  {s}
                </li>
              );
            })}
          </ol>
          <p className="text-base">
            El diagnóstico puede tardar hasta un minuto.
          </p>
        </section>
      )}

      <form
        onSubmit={onSubmit}
        hidden={showProgress}
        className="flex flex-col gap-8 pb-28"
      >
        <Field legend="Cultivo *">
          <div className="grid grid-cols-2 gap-2">
            {CROPS.map((c) => (
              <label key={c} className={`${chip} justify-center text-lg`}>
                <input
                  type="radio"
                  name="crop"
                  value={c}
                  required
                  className="sr-only"
                  checked={crop === c}
                  onChange={() => setCrop(c)}
                />
                {CROP_LABELS[c]}
              </label>
            ))}
          </div>
        </Field>

        <Field legend={`Fotos (hasta ${MAX_PHOTOS})`}>
          {photos.length > 0 && (
            <ul className="grid grid-cols-3 gap-2">
              {photos.map((p, i) => (
                <li key={p.url} className="relative">
                  {/* biome-ignore lint/performance/noImgElement: local blob preview, next/image can't optimize it */}
                  <img
                    src={p.url}
                    alt={`Foto ${i + 1}`}
                    className="aspect-square w-full rounded-lg object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removePhoto(p)}
                    className="absolute top-1 right-1 flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground"
                    aria-label={`Quitar foto ${i + 1}`}
                  >
                    <X className="size-5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {photos.length < MAX_PHOTOS && (
            <label className="flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-primary text-lg font-medium has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
              {compressing ? (
                <Loader2 className="size-6 animate-spin" aria-hidden />
              ) : (
                <Camera className="size-6" aria-hidden />
              )}
              {compressing ? "Procesando…" : "Toma o elige una foto"}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                className="sr-only"
                disabled={compressing}
                onChange={(e) => {
                  void addPhotos(e.currentTarget.files);
                  e.currentTarget.value = "";
                }}
              />
            </label>
          )}
          {photos.length === 0 && (
            <p
              role="note"
              className="rounded-lg border-2 border-amber-600 bg-amber-50 p-3 text-base text-amber-950"
            >
              Sin fotos el diagnóstico es menos preciso.
            </p>
          )}
        </Field>

        <Field legend="Órgano afectado">
          <Chips name="organs" options={ORGANS} />
        </Field>
        <Field legend="Color de la lesión">
          <Chips name="colors" options={COLORS} />
        </Field>
        <Field legend="Tipo de síntoma">
          <Chips name="symptomTypes" options={SYMPTOM_TYPES} />
        </Field>
        <Field legend="Distribución en el lote">
          <Chips name="distribution" options={DISTRIBUTIONS} type="radio" />
        </Field>
        {crop && (
          <Field legend="Estado fenológico">
            <Chips
              key={crop}
              name="phenology"
              options={PHENOLOGY[crop]}
              type="radio"
            />
          </Field>
        )}
        <Field legend="Clima reciente">
          <Chips name="weather" options={WEATHER} />
        </Field>

        <div className="flex flex-col gap-2">
          <label htmlFor="freeText" className="text-lg font-semibold">
            ¿Algo más que quieras contar?
          </label>
          <textarea
            id="freeText"
            name="freeText"
            rows={4}
            maxLength={2000}
            placeholder="Por ejemplo: empezó hace una semana en las hojas de abajo."
            className="rounded-lg border-2 border-border bg-card p-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-lg font-semibold">Ubicación (opcional)</span>
          {geo.state === "on" ? (
            <p className="flex items-center gap-2 text-base">
              <Check className="size-5 text-primary" aria-hidden /> Ubicación
              agregada. Solo se usa para contar casos cercanos.
            </p>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="h-12 text-base"
              onClick={askLocation}
              disabled={geo.state === "asking"}
            >
              <MapPin className="size-5" aria-hidden />
              {geo.state === "asking"
                ? "Obteniendo ubicación…"
                : "Agregar mi ubicación"}
            </Button>
          )}
          {geo.state === "denied" && (
            <p className="text-base">
              No pudimos obtener la ubicación. Puedes seguir sin ella.
            </p>
          )}
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-lg border-2 border-destructive bg-destructive/10 p-3 text-base font-medium text-destructive"
          >
            {error}
          </p>
        )}

        <div className="fixed inset-x-0 bottom-0 border-t bg-background/95 p-4 backdrop-blur">
          <Button
            type="submit"
            className="mx-auto flex h-14 w-full max-w-md text-lg"
            disabled={compressing}
          >
            Diagnosticar
          </Button>
        </div>
      </form>
    </>
  );
}
