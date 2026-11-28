import type { Metadata } from "next";
import { Suspense } from "react";
import { DISCLAIMER } from "@/controllers/diagnoses";
import { listFieldNames } from "@/controllers/fields";
import { requireSession } from "@/lib/auth/require-session";
import { DiagnosisChat } from "./_components/diagnosis-chat";

export const metadata: Metadata = { title: "Nuevo diagnóstico" };

async function Chat({
  searchParams,
}: Pick<PageProps<"/diagnosticos/nuevo">, "searchParams">) {
  const session = await requireSession();
  const [fields, { campo }] = await Promise.all([
    listFieldNames(session),
    searchParams,
  ]);
  const initialField =
    typeof campo === "string" && fields.some((f) => f.id === campo)
      ? campo
      : undefined;
  return (
    <DiagnosisChat
      disclaimer={DISCLAIMER}
      fields={fields}
      initialField={initialField}
    />
  );
}

export default function NewDiagnosisPage({
  searchParams,
}: PageProps<"/diagnosticos/nuevo">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pt-6">
      <h1 className="text-2xl font-semibold">Nuevo diagnóstico</h1>
      <Suspense
        fallback={
          <div className="h-40 animate-pulse rounded-lg bg-primary/10" />
        }
      >
        <Chat searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
