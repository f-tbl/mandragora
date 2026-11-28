import { ChevronRight, Stethoscope } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { CROP_LABELS } from "@/config/crops";
import { listHistory } from "@/controllers/diagnoses";
import { requireSession } from "@/lib/auth/require-session";

export const metadata: Metadata = { title: "Historial" };

const date = (iso: string) =>
  new Date(iso).toLocaleDateString("es-AR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "America/Argentina/Buenos_Aires",
  });

async function History() {
  const groups = await listHistory(await requireSession());
  if (!groups.length)
    return (
      <div className="flex flex-col items-start gap-4 rounded-xl border-2 border-border bg-card p-5">
        <p className="text-base">Todavía no hiciste ningún diagnóstico.</p>
        <Link href="/" className={buttonVariants({ className: "h-11" })}>
          <Stethoscope className="size-5" aria-hidden /> Diagnosticar
        </Link>
      </div>
    );

  return groups.map((g) => (
    <section
      key={g.fieldId ?? "none"}
      className="flex flex-col gap-3"
      aria-label={g.fieldName}
    >
      <h2 className="text-xl font-semibold">
        {g.fieldId ? (
          <Link
            href={`/campos/${g.fieldId}`}
            className="rounded hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {g.fieldName}
          </Link>
        ) : (
          g.fieldName
        )}
      </h2>
      <ol className="flex flex-col gap-2">
        {g.items.map((h) => (
          <li key={h.id}>
            <Link
              href={`/diagnosticos/${h.id}`}
              className="group flex min-h-14 items-center justify-between gap-3 rounded-xl border-2 border-border bg-card px-4 py-3 text-base outline-none hover:border-primary/60 focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span className="flex min-w-0 flex-col">
                <span
                  className={`font-semibold ${h.status === "final" ? "" : "text-muted-foreground"}`}
                >
                  {h.name}
                </span>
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
    </section>
  ));
}

export default function HistoryPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-5 sm:px-6 lg:py-8">
      <h1 className="text-3xl font-semibold tracking-tight lg:text-4xl">
        Historial
      </h1>
      <Suspense
        fallback={
          <div className="flex flex-col gap-2" aria-busy>
            <div className="h-14 animate-pulse rounded-xl bg-primary/10" />
            <div className="h-14 animate-pulse rounded-xl bg-primary/10" />
            <div className="h-14 animate-pulse rounded-xl bg-primary/10" />
          </div>
        }
      >
        <History />
      </Suspense>
    </main>
  );
}
