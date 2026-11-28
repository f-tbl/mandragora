import { Pencil, Stethoscope } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { CROP_LABELS } from "@/config/crops";
import { getFieldProfile } from "@/controllers/fields";
import { requireSession } from "@/lib/auth/require-session";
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

async function Profile({ params }: Pick<PageProps<"/campos/[id]">, "params">) {
  const { id } = await params;
  const session = await requireSession();
  const profile = await getFieldProfile(session, id);
  if (!profile) notFound();
  const { field, history, neighbors } = profile;

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{field.name}</h1>
        <p className="text-base text-muted-foreground">
          {[
            field.crop && CROP_LABELS[field.crop],
            `${field.areaHa.toLocaleString("es-AR", { maximumFractionDigits: 1 })} ha`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </header>
      <FieldsOverview fields={[field]} className="h-64" />
      {field.notes && (
        <p className="rounded-lg border-2 border-border bg-card p-4 text-base">
          {field.notes}
        </p>
      )}

      <Link
        href={`/diagnosticos/nuevo?campo=${field.id}`}
        className={buttonVariants({ className: "h-14 text-lg" })}
      >
        <Stethoscope className="size-5" aria-hidden /> Diagnosticar en este
        campo
      </Link>

      <section className="flex flex-col gap-2" aria-labelledby="riesgo">
        <h2 id="riesgo" className="text-xl font-semibold">
          Riesgo por campos vecinos
        </h2>
        <p className="text-sm text-muted-foreground">
          Problemas diagnosticados en campos vecinos en los últimos{" "}
          {profile.neighborDays} días, sean tuyos o de otros productores. Cada
          problema cuenta hasta su distancia de dispersión: por ejemplo, una
          roya viaja con el viento decenas de km, y una carencia no pasa de un
          campo a otro. Se suman como factor de riesgo en tus diagnósticos.
        </p>
        {neighbors.length ? (
          <ul className="flex flex-col gap-2">
            {neighbors.map((n) => (
              <li
                key={n.catalogId}
                className="rounded-lg border-2 border-amber-500/60 bg-amber-500/10 p-3 text-base"
              >
                <span className="font-semibold">{n.name}</span>
                <span className="block text-sm">
                  {n.cases} {n.cases === 1 ? "caso" : "casos"} en {n.fields}{" "}
                  {n.fields === 1 ? "campo vecino" : "campos vecinos"} (
                  {n.crops.map((c) => CROP_LABELS[c].toLowerCase()).join(", ")})
                  a menos de {n.radiusKm} km · último: {date(n.lastDate)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-lg border-2 border-border bg-card p-3 text-base">
            Sin problemas registrados en campos vecinos.
          </p>
        )}
      </section>

      <section className="flex flex-col gap-2" aria-labelledby="historial">
        <h2 id="historial" className="text-xl font-semibold">
          Enfermedades y plagas pasadas
        </h2>
        {history.length ? (
          <ul className="flex flex-col gap-2">
            {history.map((h) => (
              <li key={h.diagnosisId}>
                <Link
                  href={`/diagnosticos/${h.diagnosisId}`}
                  className="flex min-h-14 items-center justify-between gap-3 rounded-lg border-2 border-border bg-card px-4 py-3 text-base hover:bg-accent"
                >
                  <span className="font-semibold">{h.name}</span>
                  <span className="shrink-0 text-sm text-muted-foreground">
                    {CROP_LABELS[h.crop]} · {date(h.date)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-lg border-2 border-border bg-card p-3 text-base">
            Todavía no hay diagnósticos en este campo.
          </p>
        )}
      </section>

      <div className="flex flex-col gap-2">
        <Link
          href={`/campos/${field.id}/editar`}
          className={buttonVariants({
            variant: "outline",
            className: "h-12 text-base",
          })}
        >
          <Pencil className="size-5" aria-hidden /> Editar campo
        </Link>
        <DeleteFieldButton id={field.id} />
      </div>
    </>
  );
}

export default function FieldPage({ params }: PageProps<"/campos/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 py-6">
      <Suspense
        fallback={
          <div className="h-64 animate-pulse rounded-2xl bg-primary/10" />
        }
      >
        <Profile params={params} />
      </Suspense>
      <Link
        href="/campos"
        className={buttonVariants({
          variant: "outline",
          className: "h-12 text-base",
        })}
      >
        Mis campos
      </Link>
    </main>
  );
}
