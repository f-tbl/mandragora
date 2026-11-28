import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { DISCLAIMER, getDiagnosis } from "@/controllers/diagnoses";
import { requireSession } from "@/lib/auth/require-session";
import { ResultView } from "../_components/result-view";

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
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-6">
      <h1 className="text-2xl font-semibold">Diagnóstico</h1>
      <Suspense fallback={<Loading />}>
        <Diagnosis params={params} />
      </Suspense>
      <Link
        href="/diagnosticos/nuevo"
        className={buttonVariants({ className: "h-14 text-lg" })}
      >
        Nuevo diagnóstico
      </Link>
    </main>
  );
}
