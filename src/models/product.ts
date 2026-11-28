import type { ObjectId } from "mongodb";
import { z } from "zod";
import { cropSchema } from "./catalog";

export const verificationStatusSchema = z.enum([
  "verified",
  "mismatch",
  "not_found",
  "pending",
]);
export type VerificationStatus = z.infer<typeof verificationStatusSchema>;

// Seed shape in data/products/. Uses point at catalog slugs, which the seed
// resolves to ids; expiresAt comes from PRODUCT_VERIFICATION_TTL_DAYS.
export const productSeedSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  origin: z.literal("internal"),
  commercialName: z.string().min(1),
  activeIngredients: z.array(z.string().min(1)).min(1),
  senasaRegistration: z.string().optional(),
  uses: z.array(
    z.object({
      crop: cropSchema,
      catalogSlug: z.string().min(1),
      dose: z.string().min(1),
      unit: z.string().min(1),
      notes: z.string().optional(),
    }),
  ),
  verification: z.object({
    status: verificationStatusSchema,
    sources: z
      .array(z.object({ url: z.url(), excerpt: z.string().min(1) }))
      .min(1),
    checkedAt: z.iso.date(),
  }),
});

export type ProductSeed = z.infer<typeof productSeedSchema>;

export type ProductDoc = {
  _id: ObjectId;
  /** Only internal products loaded from data/products/ have one. */
  slug?: string;
  origin: "internal" | "user";
  ownerRole?: "user" | "admin";
  commercialName: string;
  activeIngredients: string[];
  senasaRegistration?: string;
  uses: {
    crop: z.infer<typeof cropSchema>;
    catalogId: ObjectId;
    dose: string;
    unit: string;
    notes?: string;
  }[];
  verification: {
    status: VerificationStatus;
    sources: { url: string; excerpt: string }[];
    checkedAt?: Date;
    expiresAt?: Date;
  };
  createdAt: Date;
};
