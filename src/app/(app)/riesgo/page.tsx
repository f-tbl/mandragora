import {
  BellRing,
  CloudRain,
  Droplets,
  MapPinned,
  Plus,
  Snowflake,
  Stethoscope,
  Sun,
  Thermometer,
  Wind,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { CROP_LABELS } from "@/config/crops";
import { SPREAD } from "@/config/spread";
import { getRiskOverview } from "@/controllers/risk";
import { requireSession } from "@/lib/auth/require-session";
import type { RiskAlert, RiskOverview } from "@/models/risk";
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
      </p>

      <ul className="flex flex-col gap-1.5">
        {alert.myFields.map((f) => (
          <li key={f.id}>
            <Link
              href={`/campos/${f.id}`}
              className="flex flex-wrap items-baseline justify-between gap-x-3 rounded-lg border border-primary/15 bg-background/70 px-3 py-2 text-base outline-none hover:border-primary/40 focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span className="font-semibold">{f.name}</span>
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

function FieldRow({ field }: { field: RiskOverview["fields"][number] }) {
  return (
    <li>
      <Link
        href={`/campos/${field.id}`}
        className="flex min-h-14 items-center justify-between gap-3 rounded-xl border-2 border-border bg-card px-4 py-3 text-base outline-none hover:border-primary/50 focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="truncate font-semibold">{field.name}</span>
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
        <h2 id="tus-campos" className="text-xl font-semibold">
          Tus campos
        </h2>
        <ul className="flex flex-col gap-2">
          {risk.fields.map((f) => (
            <FieldRow key={f.id} field={f} />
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
        <p className="eyebrow">Campos cercanos</p>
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
