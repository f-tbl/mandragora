import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { listFields } from "@/controllers/fields";
import { requireSession } from "@/lib/auth/require-session";
import { FieldEditor } from "../../_components/field-editor";

export const metadata: Metadata = { title: "Editar campo" };

async function Editor({
  params,
}: Pick<PageProps<"/campos/[id]/editar">, "params">) {
  const { id } = await params;
  const session = await requireSession();
  const all = await listFields(session);
  const field = all.find((f) => f.id === id);
  if (!field) notFound();
  return <FieldEditor field={field} others={all.filter((f) => f.id !== id)} />;
}

export default function EditFieldPage({
  params,
}: PageProps<"/campos/[id]/editar">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-semibold">Editar campo</h1>
      <Suspense
        fallback={
          <div className="h-[55vh] animate-pulse rounded-2xl bg-primary/10" />
        }
      >
        <Editor params={params} />
      </Suspense>
    </main>
  );
}
