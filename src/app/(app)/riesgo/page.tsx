import {
  BellRing,
  CloudOff,
  Droplets,
  MapPinned,
  Plus,
  Stethoscope,
  Thermometer,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import type { HumidityLevel, TemperatureLevel } from "@/config/climate";
import { CROP_LABELS } from "@/config/crops";
import { SPREAD } from "@/config/spread";
import { getRiskOverview } from "@/controllers/risk";
import { requireSession } from "@/lib/auth/require-session";
import type { RiskAlert, RiskFavored, RiskOverview } from "@/models/risk";
import type { WeatherSummary } from "@/models/weather";
import { MarkRiskSeen } from "./_components/mark-risk-seen";

export const metadata: Metadata = { title: "Riesgo" };

const TYPE_LABELS: Record<string, string> = {
  enfermedad: "Enfermedad",
  plaga: "Plaga",
  carencia: "Carencia",
  fitotoxicidad: "Fitotoxicidad",
  maleza: "Maleza",
  abiotico: "Daño abiótico",
};

const date = (iso: string) =>
  new Date(iso).toLocaleDateString("es-AR", {
    day: "numeric",
    month: "short",
    timeZone: "America/Argentina/Buenos_Aires",
  });

const TEMPERATURE_SHORT: Record<TemperatureLevel, string> = {
  frio: "Frío",
  templado: "Templado",
  calido: "Cálido",
};

const TEMPERATURE_TONE: Record<TemperatureLevel, string> = {
  frio: "bg-sky-500/15 text-sky-950",
  templado: "bg-primary/15 text-primary",
  calido: "bg-orange-500/20 text-orange-950",
};

const SOURCE_LABEL: Record<WeatherSummary["source"], string> = {
  "open-meteo": "Open-Meteo",
  "nasa-power": "NASA POWER (publica con unos 2 días de atraso)",
};

const dayLabel = (ymd: string) => date(`${ymd}T12:00:00-03:00`);
const deg = (n: number) => `${Math.round(n)} °C`;

function spreadLabel(km: number) {
  const level = Object.values(SPREAD).find((s) => s.km === km);
  return level ? `${level.label}, hasta ${km} km` : `hasta ${km} km`;
}

function AlertCard({ alert }: { alert: RiskAlert }) {
  const first = alert.myFields[0];
  return (
    <li
      className={`flex flex-col gap-3 rounded-2xl border-2 p-4 sm:p-5 ${
        alert.active
          ? "border-amber-500/70 bg-amber-500/10"
          : "border-border bg-card"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="eyebrow">
            {TYPE_LABELS[alert.type] ?? alert.type} ·{" "}
            {alert.crops.map((c) => CROP_LABELS[c]).join(", ")}
          </p>
          <h3 className="text-xl font-semibold">{alert.name}</h3>
        </div>
        <p className="shrink-0 font-mono text-sm">
          último caso {date(alert.lastDate)}
        </p>
      </div>

      {alert.active && (
        <p className="text-base font-medium text-amber-950">
          Hay casos recientes cerca de tus campos: mantente alerta y revisa tus
          lotes.
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        Se tienen en cuenta los casos a la distancia a la que se dispersa:{" "}
        {spreadLabel(alert.radiusKm)}.
        {climateText(alert) && ` La favorece ${climateText(alert)}.`}
      </p>

      <ul className="flex flex-col gap-1.5">
        {alert.myFields.map((f) => (
          <li key={f.id}>
            <Link
              href={`/campos/${f.id}`}
              className="flex flex-wrap items-baseline justify-between gap-x-3 rounded-lg border border-primary/15 bg-background/70 px-3 py-2 text-base outline-none hover:border-primary/40 focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{f.name}</span>
                {f.weatherFavors && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/20 px-2 py-0.5 text-xs font-semibold text-orange-950">
                    <Thermometer className="size-3.5" aria-hidden />
                    El clima de la zona la favorece
                  </span>
                )}
              </span>
              <span className="text-sm text-muted-foreground">
                {f.cases} {f.cases === 1 ? "caso" : "casos"} en {f.fields}{" "}
                {f.fields === 1 ? "campo vecino" : "campos vecinos"}
              </span>
            </Link>
          </li>
        ))}
      </ul>

      {alert.active && first && (
        <Link
          href={`/?campo=${first.id}`}
          className={buttonVariants({
            className: "h-12 self-start px-4 text-base",
          })}
        >
          <Stethoscope className="size-5" aria-hidden /> Revisar un lote
        </Link>
      )}
    </li>
  );
}

const HUMIDITY_SHORT: Record<HumidityLevel, string> = {
  alta: "Humedad alta",
  baja: "Humedad baja",
};

const HUMIDITY_TONE: Record<HumidityLevel, string> = {
  alta: "bg-sky-500/15 text-sky-950",
  baja: "bg-amber-500/20 text-amber-950",
};

/** "el clima templado o cálido con humedad alta", or "" without data. */
function climateText({
  temperature,
  humidity,
}: {
  temperature: TemperatureLevel[];
  humidity: HumidityLevel[];
}) {
  const t = temperature
    .map((x) => TEMPERATURE_SHORT[x].toLowerCase())
    .join(" o ");
  const h = humidity.length ? `humedad ${humidity.join(" o ")}` : "";
  if (t && h) return `el clima ${t} con ${h}`;
  if (t) return `el clima ${t}`;
  if (h) return `la ${h}`;
  return "";
}

const FAVORED_SHOWN = 5;

function FavoredItem({ problem }: { problem: RiskFavored }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
      <span className="flex min-w-0 flex-col">
        <span className="font-semibold">{problem.name}</span>
        <span className="text-xs text-muted-foreground">
          {TYPE_LABELS[problem.type] ?? problem.type} ·{" "}
          {SPREAD[problem.spread].label}
        </span>
      </span>
      {problem.nearby && (
        <span className="shrink-0 rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-semibold text-amber-950">
          Hay casos cerca
        </span>
      )}
    </li>
  );
}

function FavoredList({ field }: { field: RiskOverview["fields"][number] }) {
  if (!field.crop)
    return (
      <p className="border-t border-border pt-3 text-sm text-muted-foreground">
        <Link
          href={`/campos/${field.id}/editar`}
          className="font-semibold text-primary underline underline-offset-2"
        >
          Indica el cultivo
        </Link>{" "}
        para ver qué enfermedades y plagas favorece este clima.
      </p>
    );
  const shown = field.favored.slice(0, FAVORED_SHOWN);
  const rest = field.favored.slice(FAVORED_SHOWN);
  return (
    <section
      aria-label={`Qué puede aparecer en ${field.name} con este clima`}
      className="flex flex-col gap-1 border-t border-border pt-3"
    >
      <h3 className="text-sm font-semibold">
        Qué puede aparecer con este clima
      </h3>
      {field.favored.length ? (
        <>
          <p className="text-xs text-muted-foreground">
            Enfermedades y plagas de {CROP_LABELS[field.crop].toLowerCase()}{" "}
            que, según el catálogo, se ven favorecidas por esta temperatura y
            humedad. Es un indicio para monitorear, no un diagnóstico.
          </p>
          <ul className="divide-y divide-border">
            {shown.map((p) => (
              <FavoredItem key={p.catalogId} problem={p} />
            ))}
          </ul>
          {rest.length > 0 && (
            <details>
              <summary className="cursor-pointer rounded-lg py-1 text-sm font-semibold text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                Ver {rest.length} más
              </summary>
              <ul className="divide-y divide-border">
                {rest.map((p) => (
                  <FavoredItem key={p.catalogId} problem={p} />
                ))}
              </ul>
            </details>
          )}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          El catálogo no marca enfermedades ni plagas de{" "}
          {CROP_LABELS[field.crop].toLowerCase()} favorecidas por este clima.
        </p>
      )}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="font-mono text-sm font-semibold">{value}</dd>
    </div>
  );
}

function FieldWeather({ weather }: { weather: WeatherSummary | null }) {
  if (!weather)
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <CloudOff className="size-4 shrink-0" aria-hidden />
        El clima de la zona no está disponible ahora. Vuelve a intentar más
        tarde.
      </p>
    );
  const { period, recent } = weather;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Thermometer className="size-5 text-primary" aria-hidden />
        <p className="text-3xl font-semibold tracking-tight">
          {deg(period.tempMean)}
          <span className="sr-only"> de media</span>
        </p>
        <span
          className={`rounded-full px-2.5 py-0.5 text-sm font-semibold ${TEMPERATURE_TONE[weather.temperature]}`}
        >
          {TEMPERATURE_SHORT[weather.temperature]}
        </span>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-semibold ${weather.humidity ? HUMIDITY_TONE[weather.humidity] : "bg-muted text-foreground"}`}
        >
          <Droplets className="size-3.5" aria-hidden />
          {weather.humidity
            ? HUMIDITY_SHORT[weather.humidity]
            : "Humedad intermedia"}
        </span>
      </div>
      <p className="text-xs text-muted-foreground">
        Media de {period.days} días, del {dayLabel(weather.from)} al{" "}
        {dayLabel(weather.to)} · {SOURCE_LABEL[weather.source]}
      </p>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
        <Stat
          label="Mínima / máxima"
          value={`${deg(period.tempMin)} / ${deg(period.tempMax)}`}
        />
        <Stat
          label="Lluvia"
          value={`${Math.round(period.rainMm)} mm · ${period.rainDays} ${period.rainDays === 1 ? "día" : "días"}`}
        />
        <Stat label="Humedad media" value={`${period.humidityMean} %`} />
        <Stat
          label={"Horas con humedad ≥\u00a090\u00a0%"}
          value={`${period.humidHours} h`}
        />
        {period.frostDays > 0 && (
          <Stat
            label="Heladas"
            value={`${period.frostDays} ${period.frostDays === 1 ? "día" : "días"}`}
          />
        )}
        {period.heatDays > 0 && (
          <Stat
            label="Calor (≥ 35 °C)"
            value={`${period.heatDays} ${period.heatDays === 1 ? "día" : "días"}`}
          />
        )}
      </dl>
      <p className="rounded-lg bg-background/70 px-3 py-2 text-sm">
        <span className="font-semibold">
          Últimos {recent.days} días
          {weather.source === "nasa-power" && " con datos"}:
        </span>{" "}
        media {deg(recent.tempMean)}, {Math.round(recent.rainMm)} mm de lluvia,{" "}
        {recent.humidHours} h con humedad ≥ 90 %.
      </p>
    </div>
  );
}

function FieldCard({ field }: { field: RiskOverview["fields"][number] }) {
  return (
    <li className="flex flex-col gap-4 rounded-2xl border-2 border-border bg-card p-4">
      <Link
        href={`/campos/${field.id}`}
        className="flex min-h-11 items-center justify-between gap-3 rounded-lg text-base outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-lg font-semibold">{field.name}</span>
          {field.crop && (
            <span className="text-sm text-muted-foreground">
              {CROP_LABELS[field.crop]}
            </span>
          )}
        </span>
        {field.activeAlerts > 0 ? (
          <span className="shrink-0 rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-semibold text-amber-950">
            {field.activeAlerts}{" "}
            {field.activeAlerts === 1 ? "alerta" : "alertas"}
          </span>
        ) : (
          <span className="shrink-0 text-sm text-muted-foreground">
            Sin alertas
          </span>
        )}
      </Link>
      <FieldWeather weather={field.weather} />
      {field.weather && <FavoredList field={field} />}
    </li>
  );
}

async function Risk() {
  const session = await requireSession();
  const risk = await getRiskOverview(session);

  if (!risk.fields.length)
    return (
      <div className="flex flex-col items-center gap-4 rounded-2xl border-2 border-dashed border-primary/25 bg-card/60 px-6 py-14 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <MapPinned className="size-7" aria-hidden />
        </span>
        <p className="text-xl font-semibold">
          Marca tus campos para ver el riesgo
        </p>
        <p className="max-w-md text-base text-muted-foreground">
          Te avisamos cuando aparezca una enfermedad o plaga en campos cercanos.
        </p>
        <Link
          href="/campos/nuevo"
          className={buttonVariants({ className: "mt-2 h-12 px-5 text-base" })}
        >
          <Plus className="size-5" aria-hidden /> Marcar un campo
        </Link>
      </div>
    );

  const active = risk.alerts.filter((a) => a.active);
  const older = risk.alerts.filter((a) => !a.active);

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
      <section aria-labelledby="alertas" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2
            id="alertas"
            className="flex items-center gap-2 text-xl font-semibold"
          >
            <BellRing className="size-5" aria-hidden /> Alertas de campos
            cercanos
          </h2>
          <p className="text-sm text-muted-foreground">
            Problemas diagnosticados en campos vecinos, tuyos o de otros
            productores, de forma anónima: nunca mostramos de qué campo se trata
            ni dónde está. Cada problema cuenta solo hasta la distancia a la que
            se dispersa.
          </p>
        </div>
        {active.length ? (
          <ul className="flex flex-col gap-3">
            {active.map((a) => (
              <AlertCard key={a.catalogId} alert={a} />
            ))}
          </ul>
        ) : (
          <p className="rounded-2xl border-2 border-border bg-card p-4 text-base">
            Sin alertas en los últimos {risk.activeDays} días.
          </p>
        )}
        {older.length > 0 && (
          <details className="group flex flex-col gap-3">
            <summary className="cursor-pointer rounded-lg py-2 text-base font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
              Casos anteriores ({older.length}) · últimos {risk.neighborDays}{" "}
              días
            </summary>
            <ul className="mt-3 flex flex-col gap-3">
              {older.map((a) => (
                <AlertCard key={a.catalogId} alert={a} />
              ))}
            </ul>
          </details>
        )}
      </section>

      <section aria-labelledby="tus-campos" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="tus-campos" className="text-xl font-semibold">
            Tus campos y su clima
          </h2>
          <p className="text-sm text-muted-foreground">
            Clima de la zona de cada campo, aproximado a 1 km. Frío es una media
            menor a 15 °C, templado de 15 a 25 °C y cálido mayor a 25 °C. La
            humedad es alta con 42 h o más con humedad ≥ 90 % o lluvia en 4 de
            cada 14 días, y baja con menos de 7 mm de lluvia y 14 h húmedas.
          </p>
        </div>
        <ul className="flex flex-col gap-3">
          {risk.fields.map((f) => (
            <FieldCard key={f.id} field={f} />
          ))}
        </ul>
      </section>
    </div>
  );
}

export default function RiskPage() {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-5 sm:px-6 lg:px-10 lg:py-8">
      <MarkRiskSeen />
      <header className="flex flex-col gap-1">
        <p className="eyebrow">Campos cercanos y clima</p>
        <h1 className="text-3xl font-semibold tracking-tight lg:text-4xl">
          Riesgo
        </h1>
      </header>
      <Suspense
        fallback={
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="flex flex-col gap-3">
              {[0, 1].map((i) => (
                <div
                  key={i}
                  className="h-44 animate-pulse rounded-2xl bg-primary/10"
                />
              ))}
            </div>
            <div className="h-64 animate-pulse rounded-2xl bg-primary/10" />
          </div>
        }
      >
        <Risk />
      </Suspense>
    </main>
  );
}
