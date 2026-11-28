import { Loader2, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";

export type Geo =
  | { state: "off" }
  | { state: "asking" }
  | { state: "on"; lat: number; lng: number }
  | { state: "denied" };

export function requestLocation(setGeo: (g: Geo) => void) {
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

const STATUS: Record<Geo["state"], string> = {
  asking: "Obteniendo ubicación…",
  on: "Ubicación agregada. Solo se usa para contar casos cercanos.",
  off: "Sin ubicación.",
  denied: "No pudimos obtener la ubicación. Puedes seguir sin ella.",
};

export function LocationField({
  geo,
  setGeo,
  disabled,
}: {
  geo: Geo;
  setGeo: (g: Geo) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-base font-semibold">Ubicación</span>
      <div className="flex min-h-11 items-center gap-2 text-base">
        {geo.state === "asking" ? (
          <Loader2 className="size-5 shrink-0 animate-spin" aria-hidden />
        ) : (
          <MapPin className="size-5 shrink-0" aria-hidden />
        )}
        <span className="flex-1">{STATUS[geo.state]}</span>
        {geo.state !== "asking" && (
          <Button
            type="button"
            variant="outline"
            className="h-11 shrink-0 text-base"
            disabled={disabled}
            onClick={() =>
              geo.state === "on"
                ? setGeo({ state: "off" })
                : requestLocation(setGeo)
            }
          >
            {geo.state === "on"
              ? "Quitar"
              : geo.state === "denied"
                ? "Reintentar"
                : "Agregar"}
          </Button>
        )}
      </div>
    </div>
  );
}
