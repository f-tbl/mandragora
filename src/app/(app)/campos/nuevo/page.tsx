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
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-semibold">Nuevo campo</h1>
      <Suspense
        fallback={
          <div className="h-[55vh] animate-pulse rounded-2xl bg-primary/10" />
        }
      >
        <Editor />
      </Suspense>
    </main>
  );
}
