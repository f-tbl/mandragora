import { z } from "zod";

// Only the vars used so far; add the rest (SPEC §11) as features need them.
const envSchema = z.object({
  SESSION_SECRET: z.string().min(32),
  APP_USER: z.string().min(1),
  APP_PASSWORD: z.string().min(1),
  ADMIN_USER: z.string().min(1),
  ADMIN_PASSWORD: z.string().min(1),
});

let cached: z.infer<typeof envSchema> | undefined;

// Lazy so `next build` doesn't need secrets.
export function env() {
  cached ??= envSchema.parse(process.env);
  return cached;
}
