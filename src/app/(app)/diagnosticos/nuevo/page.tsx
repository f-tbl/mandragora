import type { Metadata } from "next";
import { DISCLAIMER } from "@/controllers/diagnoses";
import { DiagnosisChat } from "./_components/diagnosis-chat";

export const metadata: Metadata = { title: "Nuevo diagnóstico" };

export default function NewDiagnosisPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pt-6">
      <h1 className="text-2xl font-semibold">Nuevo diagnóstico</h1>
      <DiagnosisChat disclaimer={DISCLAIMER} />
    </main>
  );
}
