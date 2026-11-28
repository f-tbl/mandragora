import type { Metadata } from "next";
import { DiagnosisForm } from "./diagnosis-form";

export const metadata: Metadata = { title: "Nuevo diagnóstico" };

export default function NewDiagnosisPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-6">
      <h1 className="text-2xl font-semibold">Nuevo diagnóstico</h1>
      <DiagnosisForm />
    </main>
  );
}
