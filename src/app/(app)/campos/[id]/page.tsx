import {
  ArrowLeft,
  ChevronRight,
  History,
  Pencil,
  ShieldAlert,
  Stethoscope,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { CROP_LABELS } from "@/config/crops";
import { getFieldProfile } from "@/controllers/fields";
import { requireSession } from "@/lib/auth/require-session";
import { cn } from "@/lib/utils";
import { CROP_COLORS } from "../_components/crop-colors";
import { CropSwatch } from "../_components/crop-legend";
import { FieldsOverview } from "../_components/fields-overview";
import { DeleteFieldButton } from "./_components/delete-field-button";

export const metadata: Metadata = { title: "Campo" };

const date = (iso: string) =>
  new Date(iso).toLocaleDateString("es-AR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "America/Argentina/Buenos_Aires",
  });

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-xl border-2 border-border bg-card px-3 py-2.5">
      <dt className="eyebrow text-[10px]">{label}</dt>
      <dd className="flex items-center gap-1.5 text-lg font-semibold">
        {value}
      </dd>
    </div>
  );
}

async function Profile({ params }: Pick<PageProps<"/campos/[id]">, "params">) {
  const { id } = await params;
  const session = await requireSession();
  const profile = await getFieldProfile(session, id);
  if (!profile) notFound();
  const { field, history, neighbors } = profile;

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <Link
            href="/campos"
            className="eyebrow flex w-fit items-center gap-1 rounded hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <ArrowLeft className="size-3.5" aria-hidden /> Mis campos
          </Link>
          <h1 className="text-3xl font-semibold tracking-tight break-words lg:text-4xl">
            {field.name}
          </h1>
        </div>
        <Link
          href={`/campos/${field.id}/editar`}
          className={cn(
            buttonVariants({ variant: "outline" }),
            "h-11 border-2 border-primary/40 px-4 text-base",
          )}
        >
          <Pencil className="size-4" aria-hidden /> Editar
        </Link>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-8">
        <div className="flex flex-col gap-4 lg:sticky lg:top-6 lg:self-start">
          <FieldsOverview
            fields={[field]}
            className="h-72 sm:h-96 lg:h-[min(60vh,36rem)]"
          />
          <dl className="grid grid-cols-3 gap-2">
            <Stat
              label="Superficie"
              value={`${field.areaHa.toLocaleString("es-AR", { maximumFractionDigits: 1 })} ha`}
            />
            <Stat
              label="Cultivo"
              value={
                <>
                  <CropSwatch color={CROP_COLORS[field.crop ?? "none"]} />
                  <span className="truncate">
                    {field.crop ? CROP_LABELS[field.crop] : "—"}
                  </span>
                </>
              }
            />
            <Stat label="Diagnósticos" value={history.length} />
          </dl>
          {field.notes && (
            <div className="rounded-xl border-2 border-border bg-card p-4">
              <p className="eyebrow mb-1">Notas</p>
              <p className="text-base whitespace-pre-wrap">{field.notes}</p>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-8">
          <Link
            href={`/?campo=${field.id}`}
            className={buttonVariants({ className: "h-14 text-lg" })}
          >
            <Stethoscope className="size-5" aria-hidden /> Diagnosticar en este
            campo
          </Link>

          <section className="flex flex-col gap-3" aria-labelledby="riesgo">
            <div className="flex items-center gap-2">
              <ShieldAlert className="size-5 text-amber-700" aria-hidden />
              <h2 id="riesgo" className="text-xl font-semibold">
                Riesgo por campos vecinos
              </h2>
            </div>
            <p className="text-sm text-muted-foreground">
              Problemas diagnosticados en campos vecinos en los últimos{" "}
              {profile.neighborDays} días, sean tuyos o de otros productores.
              Cada problema cuenta hasta su distancia de dispersión: por
              ejemplo, una roya viaja con el viento decenas de km, y una
              carencia no pasa de un campo a otro. Se suman como factor de
              riesgo en tus diagnósticos.
            </p>
            {neighbors.length ? (
              <ul className="flex flex-col gap-2">
                {neighbors.map((n) => (
                  <li
                    key={n.catalogId}
                    className="flex flex-col gap-1 rounded-xl border-2 border-amber-500/60 bg-amber-500/10 p-3 text-base"
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="font-semibold">{n.name}</span>
                      <span className="shrink-0 font-mono text-sm">
                        {n.cases} {n.cases === 1 ? "caso" : "casos"}
                      </span>
                    </div>
                    <span className="text-sm">
                      En {n.fields}{" "}
                      {n.fields === 1 ? "campo vecino" : "campos vecinos"} (
                      {n.crops
                        .map((c) => CROP_LABELS[c].toLowerCase())
                        .join(", ")}
                      ) a menos de {n.radiusKm} km · último: {date(n.lastDate)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-xl border-2 border-border bg-card p-3 text-base">
                Sin problemas registrados en campos vecinos.
              </p>
            )}
          </section>

          <section className="flex flex-col gap-3" aria-labelledby="historial">
            <div className="flex items-center gap-2">
              <History className="size-5" aria-hidden />
              <h2 id="historial" className="text-xl font-semibold">
                Enfermedades y plagas pasadas
              </h2>
            </div>
            {history.length ? (
              <ol className="relative flex flex-col gap-2 border-l-2 border-primary/20 pl-4">
                {history.map((h) => (
                  <li key={h.diagnosisId} className="relative">
                    <span
                      aria-hidden
                      className="absolute top-1/2 -left-[1.4rem] size-2.5 -translate-y-1/2 rounded-full border-2 border-background bg-primary"
                    />
                    <Link
                      href={`/diagnosticos/${h.diagnosisId}`}
                      className="group flex min-h-14 items-center justify-between gap-3 rounded-xl border-2 border-border bg-card px-4 py-3 text-base outline-none hover:border-primary/60 focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      <span className="flex min-w-0 flex-col">
                        <span className="font-semibold">{h.name}</span>
                        <span className="text-sm text-muted-foreground">
                          {CROP_LABELS[h.crop]} · {date(h.date)}
                        </span>
                      </span>
                      <ChevronRight
                        className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                        aria-hidden
                      />
                    </Link>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="rounded-xl border-2 border-border bg-card p-3 text-base">
                Todavía no hay diagnósticos en este campo.
              </p>
            )}
          </section>

          <div className="border-t border-border pt-6">
            <DeleteFieldButton id={field.id} />
          </div>
        </div>
      </div>
    </>
  );
}

export default function FieldPage({ params }: PageProps<"/campos/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-5 sm:px-6 lg:px-10 lg:py-8">
      <Suspense
        fallback={
          <div className="flex flex-col gap-6">
            <div className="h-12 w-2/3 animate-pulse rounded-lg bg-primary/10" />
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="h-72 animate-pulse rounded-2xl bg-primary/10 lg:h-[min(60vh,36rem)]" />
              <div className="h-72 animate-pulse rounded-2xl bg-primary/10" />
            </div>
          </div>
        }
      >
        <Profile params={params} />
      </Suspense>
    </main>
  );
}
