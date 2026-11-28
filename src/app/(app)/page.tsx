import type { Metadata } from "next";
import { Suspense } from "react";
import { DISCLAIMER } from "@/controllers/diagnoses";
import { listFieldNames } from "@/controllers/fields";
import { requireSession } from "@/lib/auth/require-session";
import { DiagnosisChat } from "./_components/chat/diagnosis-chat";
import { HowItWorks } from "./_components/how-it-works";

export const metadata: Metadata = { title: "Nuevo diagnóstico" };

async function Chat({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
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

/** The app opens straight into a new diagnosis. */
export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 px-4 pt-5 sm:px-6 lg:pt-8">
      <header className="flex flex-col gap-1">
        <p className="eyebrow">Diagnóstico</p>
        <h1 className="text-3xl font-semibold tracking-tight lg:text-4xl">
          ¿Qué ves en el cultivo?
        </h1>
      </header>
      <HowItWorks />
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
