import { MapPinned, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { listFields } from "@/controllers/fields";
import { requireSession } from "@/lib/auth/require-session";
import { FieldsBrowser } from "./_components/fields-browser";

export const metadata: Metadata = { title: "Mis campos" };

async function Fields() {
  const session = await requireSession();
  const fields = await listFields(session);
  if (!fields.length)
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed border-primary/25 bg-card/60 px-6 py-14 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <MapPinned className="size-7" aria-hidden />
        </span>
        <p className="text-xl font-semibold">
          Todavía no marcaste ningún campo
        </p>
        <p className="max-w-md text-base text-muted-foreground">
          Dibuja el contorno en el mapa para guardar su historial y sumar como
          riesgo lo que aparezca en los campos vecinos.
        </p>
        <Link
          href="/campos/nuevo"
          className={buttonVariants({ className: "mt-2 h-12 px-5 text-base" })}
        >
          <Plus className="size-5" aria-hidden /> Marcar mi primer campo
        </Link>
      </div>
    );
  return <FieldsBrowser fields={fields} />;
}

export default function FieldsPage() {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-4 py-5 sm:px-6 lg:gap-6 lg:px-10 lg:py-8">
      <header className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p className="eyebrow">Perfiles de campo</p>
          <h1 className="text-3xl font-semibold tracking-tight lg:text-4xl">
            Mis campos
          </h1>
        </div>
        <Link
          href="/campos/nuevo"
          className={buttonVariants({
            className: "h-12 shrink-0 px-4 text-base",
          })}
        >
          <Plus className="size-5" aria-hidden />
          Nuevo<span className="max-sm:sr-only"> campo</span>
        </Link>
      </header>
      <Suspense
        fallback={
          <div className="grid flex-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="h-[52vh] animate-pulse rounded-2xl bg-primary/10 lg:h-[calc(100dvh-12rem)]" />
            <div className="flex flex-col gap-2">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-16 animate-pulse rounded-xl bg-primary/10"
                />
              ))}
            </div>
          </div>
        }
      >
        <Fields />
      </Suspense>
    </main>
  );
}
