import { cookies } from "next/headers";
import { connection } from "next/server";
import { env } from "@/lib/env";
import type { Role, Session } from "@/models/auth";
import { SESSION_COOKIE, verifySessionToken } from "./session";

export class AuthError extends Error {}

// The proxy doesn't cover Server Actions: they can be invoked from any page,
// so every action calls this first.
export async function requireSession(role?: Role): Promise<Session> {
  // Checking expiry reads the current time, which Cache Components forbids during
  // prerender: connection() defers this to request time.
  await connection();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = verifySessionToken(token, env().SESSION_SECRET);
  if (!session) throw new AuthError("Inicia sesión para continuar.");
  if (role === "admin" && session.role !== "admin") {
    throw new AuthError("No tienes permiso para esta acción.");
  }
  return session;
}
