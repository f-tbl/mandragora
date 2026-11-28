import { z } from "zod";

// Grouped by feature so a missing secret only breaks the feature that needs it
// (e.g. the login keeps working without ANTHROPIC_API_KEY).
const schemas = {
  auth: z.object({
    SESSION_SECRET: z.string().min(32),
    APP_USER: z.string().min(1),
    APP_PASSWORD: z.string().min(1),
    ADMIN_USER: z.string().min(1),
    ADMIN_PASSWORD: z.string().min(1),
  }),
  db: z.object({ MONGODB_URI: z.string().min(1) }),
  ai: z.object({ ANTHROPIC_API_KEY: z.string().min(1) }),
  limits: z.object({
    MAX_DIAGNOSES_PER_DAY: z.coerce.number().int().positive().default(100),
    PRODUCT_VERIFICATION_TTL_DAYS: z.coerce
      .number()
      .int()
      .positive()
      .default(90),
    // Neighboring fields (SPEC §6.1): distance between boundaries and how far back to look.
    FIELD_NEIGHBOR_KM: z.coerce.number().positive().default(3),
    FIELD_NEIGHBOR_DAYS: z.coerce.number().int().positive().default(365),
  }),
};

type Schemas = typeof schemas;
const cache: { [K in keyof Schemas]?: z.infer<Schemas[K]> } = {};

// Lazy so `next build` doesn't need secrets.
function load<K extends keyof Schemas>(key: K): z.infer<Schemas[K]> {
  cache[key] ??= schemas[key].parse(process.env) as never;
  return cache[key] as z.infer<Schemas[K]>;
}

export const env = () => load("auth");
export const dbEnv = () => load("db");
export const aiEnv = () => load("ai");
export const limitsEnv = () => load("limits");
