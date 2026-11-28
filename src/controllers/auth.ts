import { safeEqual } from "@/lib/auth/session";
import type { Role } from "@/models/auth";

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
