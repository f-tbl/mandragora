import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { DISCLAIMER, getDiagnosis } from "@/controllers/diagnoses";
import { requireSession } from "@/lib/auth/require-session";
import { ResultView } from "../../_components/result/result-view";

export const metadata: Metadata = { title: "Diagnóstico" };

async function Diagnosis({
  params,
}: Pick<PageProps<"/diagnosticos/[id]">, "params">) {
  const session = await requireSession();
  const diagnosis = await getDiagnosis(session, (await params).id);
  if (!diagnosis) notFound();
  return <ResultView diagnosis={diagnosis} disclaimer={DISCLAIMER} />;
}

function Loading() {
  return (
    <div className="flex flex-col gap-4" aria-busy>
      <div className="h-40 animate-pulse rounded-lg bg-primary/10" />
      <div className="h-24 animate-pulse rounded-lg bg-primary/10" />
      <div className="h-24 animate-pulse rounded-lg bg-primary/10" />
    </div>
  );
}

export default function DiagnosisPage({
  params,
}: PageProps<"/diagnosticos/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-5 sm:px-6 lg:py-8">
      <header className="flex flex-col gap-1">
        <p className="eyebrow">Resultado</p>
        <h1 className="text-3xl font-semibold tracking-tight lg:text-4xl">
          Diagnóstico
        </h1>
      </header>
      <Suspense fallback={<Loading />}>
        <Diagnosis params={params} />
      </Suspense>
      <Link
        href="/"
        className={buttonVariants({
          className: "h-14 text-lg sm:self-start sm:px-8",
        })}
      >
        Nuevo diagnóstico
      </Link>
    </main>
  );
}
