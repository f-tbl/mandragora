import type { Metadata } from "next";
import { Suspense } from "react";
import { listFields } from "@/controllers/fields";
import { requireSession } from "@/lib/auth/require-session";
import { FieldEditor } from "../_components/field-editor";

export const metadata: Metadata = { title: "Nuevo campo" };

async function Editor() {
  const session = await requireSession();
  return <FieldEditor others={await listFields(session)} />;
}

export default function NewFieldPage() {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-4 py-5 sm:px-6 lg:gap-6 lg:px-10 lg:py-8">
      <header className="flex flex-col gap-1">
        <p className="eyebrow">Mis campos</p>
        <h1 className="text-3xl font-semibold tracking-tight lg:text-4xl">
          Nuevo campo
        </h1>
      </header>
      <Suspense
        fallback={
          <div className="h-[62vh] animate-pulse rounded-2xl bg-primary/10 lg:h-[calc(100dvh-12rem)]" />
        }
      >
        <Editor />
      </Suspense>
    </main>
  );
}
