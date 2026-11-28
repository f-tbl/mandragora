import type { ObjectId } from "mongodb";
import { z } from "zod";
import {
  areaHa,
  type LngLat,
  MAX_FIELD_HA,
  MAX_VERTICES,
  openRing,
  selfIntersects,
} from "@/lib/geo/polygon";
import { cropSchema } from "./catalog";

export const objectIdSchema = z.string().regex(/^[0-9a-f]{24}$/);

// ---------- Input (Server Action) ----------

const lngLatSchema = z.tuple([
  z.number().min(-180).max(180),
  z.number().min(-90).max(90),
]);

export const boundarySchema = z
  .array(lngLatSchema)
  .max(MAX_VERTICES + 1, `Máximo ${MAX_VERTICES} puntos.`)
  .transform((points) => openRing(points as LngLat[]))
  .refine((ring) => ring.length >= 3, "Marca al menos 3 puntos del contorno.")
  .refine(
    (ring) => !selfIntersects(ring),
    "El contorno no puede cruzarse consigo mismo.",
  )
  .refine((ring) => areaHa(ring) > 0.01, "El campo es demasiado chico.")
  .refine(
    (ring) => areaHa(ring) <= MAX_FIELD_HA,
    "El campo es demasiado grande: márcalo por lotes.",
  );

export const fieldInputSchema = z.object({
  id: objectIdSchema.optional(),
  name: z.string().trim().min(1, "Ponle un nombre al campo.").max(60),
  crop: cropSchema.optional(),
  notes: z.string().trim().max(500).optional(),
  boundary: boundarySchema,
});
export type FieldInput = z.infer<typeof fieldInputSchema>;

// ---------- Stored ----------

export type FieldDoc = {
  _id: ObjectId;
  role: "user" | "admin";
  name: string;
  crop?: z.infer<typeof cropSchema>;
  notes?: string;
  boundary: { type: "Polygon"; coordinates: LngLat[][] };
  centroid: { type: "Point"; coordinates: LngLat };
  areaHa: number;
  createdAt: Date;
  updatedAt: Date;
};

// ---------- Risk context (SPEC §6.1) ----------
// Aggregated: it names problems and counts, never coordinates or other fields' names.

export const fieldContextSchema = z.object({
  fieldName: z.string(),
  crop: cropSchema.optional(),
  notes: z.string().optional(),
  /** Past final diagnoses of this same field, newest first. */
  history: z.array(
    z.object({
      catalogId: z.string(),
      name: z.string(),
      type: z.string(),
      crop: cropSchema,
      date: z.string(),
    }),
  ),
  /** Problems diagnosed in neighboring fields (any owner), most cases first. */
  neighbors: z.array(
    z.object({
      catalogId: z.string(),
      name: z.string(),
      type: z.string(),
      crops: z.array(cropSchema),
      cases: z.number(),
      fields: z.number(),
      lastDate: z.string(),
      /** The problem's spread distance: neighbors farther away don't count. */
      radiusKm: z.number(),
    }),
  ),
  neighborDays: z.number(),
});
export type FieldContext = z.infer<typeof fieldContextSchema>;

// ---------- What reaches the client ----------
// The only coordinates that may reach the browser: the boundary of the role's own
// fields (AGENTS rule 3). Parsing drops every other key.

export const publicFieldSchema = z.object({
  id: z.string(),
  name: z.string(),
  crop: cropSchema.optional(),
  notes: z.string().optional(),
  areaHa: z.number(),
  boundary: z.array(lngLatSchema),
});
export type PublicField = z.infer<typeof publicFieldSchema>;

export function toPublicField(doc: FieldDoc): PublicField {
  return publicFieldSchema.parse({
    id: doc._id.toHexString(),
    name: doc.name,
    crop: doc.crop,
    notes: doc.notes,
    areaHa: Math.round(doc.areaHa * 10) / 10,
    boundary: openRing(doc.boundary.coordinates[0]),
  });
}

export const fieldHistoryItemSchema = z.object({
  diagnosisId: z.string(),
  name: z.string(),
  crop: cropSchema,
  date: z.string(),
});

export const fieldProfileSchema = z.object({
  field: publicFieldSchema,
  history: z.array(fieldHistoryItemSchema),
  neighbors: fieldContextSchema.shape.neighbors,
  neighborDays: z.number(),
});
export type FieldProfile = z.infer<typeof fieldProfileSchema>;

/** Diagnosis form value: detect from GPS, no field, or a field id. */
export const fieldChoiceSchema = z
  .union([z.literal("auto"), z.literal("none"), objectIdSchema])
  .default("auto");
