"use server";

import { createDiagnosis as runCreateDiagnosis } from "@/controllers/diagnoses";
import { AuthError, requireSession } from "@/lib/auth/require-session";
import {
  type DiagnosisEvent,
  parseCreateDiagnosisFormData,
} from "@/models/diagnosis";

export async function* createDiagnosis(
  formData: FormData,
): AsyncGenerator<DiagnosisEvent> {
  let session: Awaited<ReturnType<typeof requireSession>>;
  try {
    session = await requireSession();
  } catch (err) {
    if (!(err instanceof AuthError)) throw err;
    yield { type: "error", error: err.message };
    return;
  }

  const parsed = parseCreateDiagnosisFormData(formData);
  if (!parsed.success) {
    const custom = parsed.error.issues.find(
      (i) => i.code === "custom" || i.code === "too_big",
    );
    yield {
      type: "error",
      error: custom?.message ?? "Revisa los datos del formulario.",
    };
    return;
  }

  try {
    yield* runCreateDiagnosis(session, parsed.data);
  } catch (err) {
    console.error("createDiagnosis failed", err);
    yield {
      type: "error",
      error: "Ocurrió un error inesperado. Inténtalo de nuevo en unos minutos.",
    };
  }
}
