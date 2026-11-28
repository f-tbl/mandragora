import type { ObjectId } from "mongodb";
import { z } from "zod";
import {
  COLORS,
  DISTRIBUTIONS,
  ORGANS,
  SYMPTOM_TYPES,
  values,
  WEATHER,
} from "@/config/form-options";
import { cropSchema } from "./catalog";
import { verificationStatusSchema } from "./product";

// ---------- Input (Server Action) ----------

export const MAX_PHOTOS = 5;
// Photos arrive already resized (1568 px, JPEG 0.8), typically < 700 KB. Five of
// them must fit in serverActions.bodySizeLimit (next.config.ts).
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
export const PHOTO_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

const oneOf = (allowed: string[]) =>
  z.array(z.string().refine((v) => allowed.includes(v))).default([]);

export const diagnosisFormSchema = z.object({
  organs: oneOf(values(ORGANS)),
  colors: oneOf(values(COLORS)),
  symptomTypes: oneOf(values(SYMPTOM_TYPES)),
  distribution: z
    .string()
    .refine((v) => values(DISTRIBUTIONS).includes(v))
    .optional(),
  // Validated per crop in the controller, where the crop is known.
  phenology: z.string().max(40).optional(),
  weather: oneOf(values(WEATHER)),
});
export type DiagnosisForm = z.infer<typeof diagnosisFormSchema>;

export const photoSchema = z
  .instanceof(File)
  .refine(
    (f) => f.size > 0 && f.size <= MAX_PHOTO_BYTES,
    "Foto demasiado grande.",
  )
  .refine(
    (f) => (PHOTO_MIME_TYPES as readonly string[]).includes(f.type),
    "Formato de foto no admitido.",
  );

export const createDiagnosisInputSchema = z.object({
  crop: cropSchema,
  form: diagnosisFormSchema,
  freeText: z.string().trim().max(2000).optional(),
  location: z
    .object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
    })
    .optional(),
  photos: z.array(photoSchema).max(MAX_PHOTOS, `Máximo ${MAX_PHOTOS} fotos.`),
});
export type CreateDiagnosisInput = z.infer<typeof createDiagnosisInputSchema>;

const emptyToUndefined = (v: FormDataEntryValue | null) =>
  typeof v === "string" && v.trim() !== "" ? v : undefined;

const numberOrUndefined = (v: FormDataEntryValue | null) => {
  const s = emptyToUndefined(v);
  return s === undefined ? undefined : Number(s);
};

export function parseCreateDiagnosisFormData(fd: FormData) {
  const lat = numberOrUndefined(fd.get("lat"));
  const lng = numberOrUndefined(fd.get("lng"));
  return createDiagnosisInputSchema.safeParse({
    crop: fd.get("crop"),
    form: {
      organs: fd.getAll("organs"),
      colors: fd.getAll("colors"),
      symptomTypes: fd.getAll("symptomTypes"),
      distribution: emptyToUndefined(fd.get("distribution")),
      phenology: emptyToUndefined(fd.get("phenology")),
      weather: fd.getAll("weather"),
    },
    freeText: emptyToUndefined(fd.get("freeText")),
    location: lat !== undefined && lng !== undefined ? { lat, lng } : undefined,
    photos: fd.getAll("photos"),
  });
}

// ---------- Claude structured output ----------
// Limits (max 3 candidates, confidence 0-100) are enforced in the controller, not
// in the schema: structured outputs don't support numeric or array-size limits,
// and a client-side validation failure would throw away an otherwise good answer.

const candidateOutputSchema = z.object({
  catalogId: z.string().describe("id de una entrada del catálogo provisto"),
  confidence: z.number().describe("0 a 100"),
  matchReasons: z.array(z.string()),
  differentiators: z.string(),
  simple: z
    .string()
    .describe("explicación en lenguaje claro para el productor"),
  technical: z
    .string()
    .describe("explicación técnica: nombre científico, agente causal, signos"),
});

const finalOutputSchema = z.object({
  status: z.literal("final"),
  candidates: z
    .array(candidateOutputSchema)
    .describe("de 1 a 3, el más probable primero"),
  management: z.object({
    practices: z.array(z.string()),
    products: z.array(
      z.object({
        productId: z
          .string()
          .describe("id de un producto de la lista provista"),
        note: z.string().nullable(),
      }),
    ),
  }),
});

export const rejectionReasonSchema = z.enum([
  "no_es_planta",
  "cultivo_distinto",
  "no_identificado",
]);

const rejectedOutputSchema = z.object({
  status: z.literal("rejected"),
  reason: rejectionReasonSchema,
  message: z.string().describe("motivo explicado al usuario"),
});

const needsInfoOutputSchema = z.object({
  status: z.literal("needs_info"),
  questions: z.array(
    z.object({ question: z.string(), options: z.array(z.string()) }),
  ),
  photoRequests: z.array(z.string()),
});

// The last round's schema has no `needs_info`, so the server (not the prompt)
// guarantees that round 2 ends with a final answer or a rejection.
export const lastRoundOutputSchema = z.object({
  outcome: z.discriminatedUnion("status", [
    finalOutputSchema,
    rejectedOutputSchema,
  ]),
});
export const openRoundOutputSchema = z.object({
  outcome: z.discriminatedUnion("status", [
    finalOutputSchema,
    rejectedOutputSchema,
    needsInfoOutputSchema,
  ]),
});
export type DiagnosisOutput = z.infer<typeof openRoundOutputSchema>["outcome"];
export type FinalOutput = z.infer<typeof finalOutputSchema>;

// ---------- Stored result (what the UI renders) ----------

export const resultProductSchema = z.object({
  productId: z.string(),
  commercialName: z.string(),
  activeIngredients: z.array(z.string()),
  senasaRegistration: z.string().optional(),
  dose: z.string(),
  unit: z.string(),
  usageNotes: z.string().optional(),
  note: z.string().optional(),
  verificationStatus: verificationStatusSchema,
  sources: z.array(z.object({ url: z.string(), excerpt: z.string() })),
});
export type ResultProduct = z.infer<typeof resultProductSchema>;

export const resultCandidateSchema = z.object({
  catalogId: z.string(),
  name: z.string(),
  scientificName: z.string().optional(),
  causalAgent: z.string().optional(),
  type: z.string(),
  confidence: z.number(),
  matchReasons: z.array(z.string()),
  differentiators: z.string(),
  simple: z.string(),
  technical: z.string(),
});
export type ResultCandidate = z.infer<typeof resultCandidateSchema>;

export const diagnosisResultSchema = z.object({
  candidates: z.array(resultCandidateSchema),
  management: z.object({
    practices: z.array(z.string()),
    products: z.array(resultProductSchema),
  }),
});
export type DiagnosisResult = z.infer<typeof diagnosisResultSchema>;

export const rejectionSchema = z.object({
  reason: rejectionReasonSchema,
  message: z.string(),
});

export type UsageEntry = {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  costUsd: number;
};

export type DiagnosisDoc = {
  _id: ObjectId;
  role: "user" | "admin";
  crop: z.infer<typeof cropSchema>;
  photoIds: ObjectId[];
  form: DiagnosisForm;
  freeText?: string;
  location?: { type: "Point"; coordinates: [number, number] };
  rounds: { output: DiagnosisOutput; answers?: unknown }[];
  status: "pending" | "rejected" | "final";
  result?: DiagnosisResult;
  rejection?: z.infer<typeof rejectionSchema>;
  usage: UsageEntry[];
  createdAt: Date;
};

// ---------- What reaches the client ----------
// Parsing through this schema drops every key it doesn't list, so `location`
// can never leak to the browser (SPEC §6).

export const publicDiagnosisSchema = z.object({
  id: z.string(),
  crop: cropSchema,
  status: z.enum(["pending", "rejected", "final"]),
  photoIds: z.array(z.string()),
  form: diagnosisFormSchema,
  freeText: z.string().optional(),
  result: diagnosisResultSchema.optional(),
  rejection: rejectionSchema.optional(),
  createdAt: z.string(),
});
export type PublicDiagnosis = z.infer<typeof publicDiagnosisSchema>;

export function toPublicDiagnosis(doc: DiagnosisDoc): PublicDiagnosis {
  return publicDiagnosisSchema.parse({
    id: doc._id.toHexString(),
    crop: doc.crop,
    status: doc.status,
    photoIds: doc.photoIds.map((p) => p.toHexString()),
    form: doc.form,
    // Documents saved before ignoreUndefined was set store missing fields as null.
    freeText: doc.freeText ?? undefined,
    result: doc.result,
    rejection: doc.rejection,
    createdAt: doc.createdAt.toISOString(),
  });
}

// Events yielded by the createDiagnosis action's async generator.
export type DiagnosisEvent =
  | { type: "step"; step: string }
  | { type: "result"; diagnosis: PublicDiagnosis }
  | { type: "error"; error: string };
