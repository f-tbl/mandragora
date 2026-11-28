"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  createSessionToken,
  roleForCredentials,
  SESSION_COOKIE,
  SESSION_MAX_AGE_S,
  safeNextPath,
} from "@/lib/auth/session";
import { env } from "@/lib/env";
import { loginSchema } from "@/lib/schemas/auth";

export async function login(formData: FormData) {
  const next = safeNextPath(formData.get("next"));
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  const role =
    parsed.success &&
    roleForCredentials(parsed.data.username, parsed.data.password, env());

  if (!role) {
    const params = new URLSearchParams({ error: "1" });
    if (next !== "/") params.set("next", next);
    redirect(`/login?${params}`);
  }

  (await cookies()).set(
    SESSION_COOKIE,
    createSessionToken(role, env().SESSION_SECRET),
    {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE_S,
    },
  );
  redirect(next);
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
