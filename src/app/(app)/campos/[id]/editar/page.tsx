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
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-4 py-5 sm:px-6 lg:gap-6 lg:px-10 lg:py-8">
      <header className="flex flex-col gap-1">
        <p className="eyebrow">Mis campos</p>
        <h1 className="text-3xl font-semibold tracking-tight lg:text-4xl">
          Editar campo
        </h1>
      </header>
      <Suspense
        fallback={
          <div className="h-[62vh] animate-pulse rounded-2xl bg-primary/10 lg:h-[calc(100dvh-12rem)]" />
        }
      >
        <Editor params={params} />
      </Suspense>
    </main>
  );
}
