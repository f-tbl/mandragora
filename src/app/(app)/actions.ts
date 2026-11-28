"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ZodSafeParseResult } from "zod";
import {
  answerRound as runAnswerRound,
  createDiagnosis as runCreateDiagnosis,
} from "@/controllers/diagnoses";
import { AuthError, requireSession } from "@/lib/auth/require-session";
import { SESSION_COOKIE } from "@/lib/auth/session";
import type { Session } from "@/models/auth";
import {
  type DiagnosisEvent,
  parseAnswerRoundFormData,
  parseCreateDiagnosisFormData,
} from "@/models/diagnosis";

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

/** auth → Zod → controller, with the same error events for both actions. */
async function* guarded<T>(
  parse: () => ZodSafeParseResult<T>,
  run: (session: Session, input: T) => AsyncGenerator<DiagnosisEvent>,
): AsyncGenerator<DiagnosisEvent> {
  let session: Session;
  try {
    session = await requireSession();
  } catch (err) {
    if (!(err instanceof AuthError)) throw err;
    yield { type: "error", error: err.message };
    return;
  }

  const parsed = parse();
  if (!parsed.success) {
    const custom = parsed.error.issues.find(
      (i) => i.code === "custom" || i.code === "too_big",
    );
    yield {
      type: "error",
      error: custom?.message ?? "Revisa los datos enviados.",
    };
    return;
  }

  try {
    yield* run(session, parsed.data);
  } catch (err) {
    console.error("diagnosis action failed", err);
    yield {
      type: "error",
      error: "Ocurrió un error inesperado. Inténtalo de nuevo en unos minutos.",
    };
  }
}

export async function* createDiagnosis(
  formData: FormData,
): AsyncGenerator<DiagnosisEvent> {
  yield* guarded(
    () => parseCreateDiagnosisFormData(formData),
    runCreateDiagnosis,
  );
}

export async function* answerRound(
  id: string,
  formData: FormData,
): AsyncGenerator<DiagnosisEvent> {
  yield* guarded(() => parseAnswerRoundFormData(id, formData), runAnswerRound);
}
