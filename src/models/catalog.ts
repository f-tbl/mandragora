import type { ObjectId } from "mongodb";
import { z } from "zod";
import { HUMIDITY_LEVELS, TEMPERATURE_LEVELS } from "@/config/climate";
import { CROPS } from "@/config/crops";
import { SPREAD_LEVELS } from "@/config/spread";

export const cropSchema = z.enum(CROPS);
export const problemTypeSchema = z.enum([
  "enfermedad",
  "plaga",
  "carencia",
  "fitotoxicidad",
  "maleza",
  // Weather, soil, physiological and mechanical damage: no causal organism.
  "abiotico",
]);

// Seed shape in data/catalog/. `reviewed` is not here: it lives only in Mongo.
export const catalogEntrySeedSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  crops: z.array(cropSchema).min(1),
  type: problemTypeSchema,
  name: z.string().min(1),
  scientificName: z.string().optional(),
  causalAgent: z.string().optional(),
  organs: z.array(z.string()),
  colors: z.array(z.string()),
  symptomTypes: z.array(z.string()),
  description: z.string().min(1),
  conditions: z.string(),
  // Weather that favors it, as categories (src/config/climate.ts). Empty when no
  // source says so; the degrees, if any, stay in `conditions`.
  temperature: z.array(z.enum(TEMPERATURE_LEVELS)).default([]),
  humidity: z.array(z.enum(HUMIDITY_LEVELS)).default([]),
  phenology: z.string(),
  // How far it travels between fields (src/config/spread.ts, SPEC §6.1).
  spread: z.enum(SPREAD_LEVELS),
  lookAlikes: z.array(z.string()),
  management: z.object({ practices: z.array(z.string()) }),
  sources: z.array(z.object({ title: z.string(), url: z.url() })).min(1),
});

export type CatalogEntrySeed = z.infer<typeof catalogEntrySeedSchema>;

export type CatalogEntryDoc = CatalogEntrySeed & {
  _id: ObjectId;
  reviewed: boolean;
  reviewedBy?: string;
  updatedAt: Date;
};
