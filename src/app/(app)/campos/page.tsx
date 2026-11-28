import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { CROP_LABELS } from "@/config/crops";
import { listFields } from "@/controllers/fields";
import { requireSession } from "@/lib/auth/require-session";
import { FieldsOverview } from "./_components/fields-overview";

export const metadata: Metadata = { title: "Mis campos" };

const ha = (n: number) =>
  `${n.toLocaleString("es-AR", { maximumFractionDigits: 1 })} ha`;

async function Fields() {
  const session = await requireSession();
  const fields = await listFields(session);
  if (!fields.length)
    return (
      <p className="rounded-lg border-2 border-border bg-card p-4 text-base">
        Todavía no marcaste ningún campo. Dibújalo en el mapa para guardar su
        historial y sumar como riesgo lo que aparezca en los campos vecinos.
      </p>
    );
  return (
    <>
      <FieldsOverview fields={fields} className="h-72" />
      <ul className="flex flex-col gap-2">
        {fields.map((f) => (
          <li key={f.id}>
            <Link
              href={`/campos/${f.id}`}
              className="flex min-h-14 items-center justify-between gap-3 rounded-lg border-2 border-border bg-card px-4 py-3 text-base hover:bg-accent"
            >
              <span className="font-semibold">{f.name}</span>
              <span className="text-muted-foreground">
                {[f.crop && CROP_LABELS[f.crop], ha(f.areaHa)]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function FieldsPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-semibold">Mis campos</h1>
      <Suspense
        fallback={
          <div className="h-72 animate-pulse rounded-2xl bg-primary/10" />
        }
      >
        <Fields />
      </Suspense>
      <Link
        href="/campos/nuevo"
        className={buttonVariants({ className: "h-14 text-lg" })}
      >
        <Plus className="size-5" aria-hidden /> Nuevo campo
      </Link>
      <Link
        href="/"
        className={buttonVariants({
          variant: "outline",
          className: "h-12 text-base",
        })}
      >
        Volver al inicio
      </Link>
    </main>
  );
}
