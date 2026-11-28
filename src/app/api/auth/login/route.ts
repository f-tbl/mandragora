import { type NextRequest, NextResponse } from "next/server";
import {
  createSessionToken,
  roleForCredentials,
  SESSION_COOKIE,
  SESSION_MAX_AGE_S,
  safeNextPath,
} from "@/lib/auth/session";
import { env } from "@/lib/env";
import { loginSchema } from "@/lib/schemas/auth";

// Native form POST (works without JS): answers with 303 redirects, not JSON.
export async function POST(request: NextRequest) {
  const form = await request.formData();
  const next = safeNextPath(form.get("next"));
  const parsed = loginSchema.safeParse(Object.fromEntries(form));
  const role =
    parsed.success &&
    roleForCredentials(parsed.data.username, parsed.data.password, env());

  if (!role) {
    const url = new URL("/login", request.url);
    url.searchParams.set("error", "1");
    if (next !== "/") url.searchParams.set("next", next);
    return NextResponse.redirect(url, 303);
  }

  const response = NextResponse.redirect(new URL(next, request.url), 303);
  response.cookies.set(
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
  return response;
}
