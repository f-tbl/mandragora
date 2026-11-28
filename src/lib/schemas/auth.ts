import { z } from "zod";

export const roleSchema = z.enum(["user", "admin"]);
export type Role = z.infer<typeof roleSchema>;

export const sessionSchema = z.object({ role: roleSchema, exp: z.number() });
export type Session = z.infer<typeof sessionSchema>;

export const loginSchema = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(1),
});
