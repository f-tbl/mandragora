import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { type Role, type Session, sessionSchema } from "@/lib/schemas/auth";

export const SESSION_COOKIE = "session";
export const SESSION_MAX_AGE_S = 60 * 60 * 24 * 30;

const sign = (data: string, secret: string) =>
  createHmac("sha256", secret).update(data).digest("base64url");

// Hashing first makes lengths equal, so timingSafeEqual never throws.
const safeEqual = (a: string, b: string) =>
  timingSafeEqual(
    createHash("sha256").update(a).digest(),
    createHash("sha256").update(b).digest(),
  );

export function createSessionToken(
  role: Role,
  secret: string,
  now = Date.now(),
): string {
  const session: Session = { role, exp: now + SESSION_MAX_AGE_S * 1000 };
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

export function verifySessionToken(
  token: string | undefined,
  secret: string,
  now = Date.now(),
): Session | null {
  const [payload, sig] = token?.split(".") ?? [];
  if (!payload || !sig || !safeEqual(sig, sign(payload, secret))) return null;
  try {
    const parsed = sessionSchema.safeParse(
      JSON.parse(Buffer.from(payload, "base64url").toString()),
    );
    return parsed.success && parsed.data.exp > now ? parsed.data : null;
  } catch {
    return null;
  }
}

type Credentials = {
  APP_USER: string;
  APP_PASSWORD: string;
  ADMIN_USER: string;
  ADMIN_PASSWORD: string;
};

export function roleForCredentials(
  username: string,
  password: string,
  c: Credentials,
): Role | null {
  // Compare all four up front so timing doesn't reveal which username exists.
  const checks = [
    safeEqual(username, c.ADMIN_USER),
    safeEqual(password, c.ADMIN_PASSWORD),
    safeEqual(username, c.APP_USER),
    safeEqual(password, c.APP_PASSWORD),
  ];
  const admin = checks[0] && checks[1];
  const user = checks[2] && checks[3];
  if (admin) return "admin";
  if (user) return "user";
  return null;
}

// Only same-origin relative paths, to avoid open redirects after login.
export const safeNextPath = (next: unknown) =>
  typeof next === "string" && /^\/(?![/\\])/.test(next) ? next : "/";
