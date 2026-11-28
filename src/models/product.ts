import type { ObjectId } from "mongodb";
import { z } from "zod";
import type { cropSchema } from "./catalog";

export const verificationStatusSchema = z.enum([
  "verified",
  "mismatch",
  "not_found",
  "pending",
]);
export type VerificationStatus = z.infer<typeof verificationStatusSchema>;

export type ProductDoc = {
  _id: ObjectId;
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
