"use server";

import { redirect } from "next/navigation";
import {
  deleteField as runDeleteField,
  saveField as runSaveField,
} from "@/controllers/fields";
import { AuthError, requireSession } from "@/lib/auth/require-session";
import { fieldInputSchema } from "@/models/field";

export type SaveFieldState = { error: string } | null;

/** Creates or updates a field and goes to its profile (SPEC §6.1). */
export async function saveField(input: unknown): Promise<SaveFieldState> {
  let session: Awaited<ReturnType<typeof requireSession>>;
  try {
    session = await requireSession();
  } catch (err) {
    if (err instanceof AuthError) return { error: err.message };
    throw err;
  }
  const parsed = fieldInputSchema.safeParse(input);
  if (!parsed.success)
    return {
      error: parsed.error.issues[0]?.message ?? "Revisa los datos del campo.",
    };
  const id = await runSaveField(session, parsed.data);
  if (!id) return { error: "No encontramos ese campo." };
  redirect(`/campos/${id}`);
}

export async function deleteField(id: string) {
  const session = await requireSession();
  await runDeleteField(session, id);
  redirect("/campos");
}
