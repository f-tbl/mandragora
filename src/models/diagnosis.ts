import type { ObjectId } from "mongodb";
import { z } from "zod";
import {
  COLORS,
  DISTRIBUTIONS,
  FORM_FIELDS,
  type Option,
  ORGANS,
  SYMPTOM_TYPES,
  values,
  WEATHER,
} from "@/config/form-options";
import { cropSchema } from "./catalog";
import { fieldChoiceSchema, fieldContextSchema } from "./field";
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
export const MAX_QUESTIONS = 3;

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
  // SPEC §6.1: "auto" picks the field the GPS falls in.
  field: fieldChoiceSchema,
  photos: z.array(photoSchema).max(MAX_PHOTOS, `Máximo ${MAX_PHOTOS} fotos.`),
});
export type CreateDiagnosisInput = z.infer<typeof createDiagnosisInputSchema>;

export const answerRoundInputSchema = z.object({
  id: z.string().regex(/^[0-9a-f]{24}$/),
  form: diagnosisFormSchema,
  // Index-aligned with the round's questions; null = not answered.
  answers: z.array(z.string().trim().max(200).nullable()).max(MAX_QUESTIONS),
  freeText: z.string().trim().max(2000).optional(),
  photos: z.array(photoSchema).max(MAX_PHOTOS, `Máximo ${MAX_PHOTOS} fotos.`),
});
export type AnswerRoundInput = z.infer<typeof answerRoundInputSchema>;

const emptyToUndefined = (v: FormDataEntryValue | null) =>
  typeof v === "string" && v.trim() !== "" ? v : undefined;

const numberOrUndefined = (v: FormDataEntryValue | null) => {
  const s = emptyToUndefined(v);
  return s === undefined ? undefined : Number(s);
};

const formFromFormData = (fd: FormData) => ({
  organs: fd.getAll("organs"),
  colors: fd.getAll("colors"),
  symptomTypes: fd.getAll("symptomTypes"),
  distribution: emptyToUndefined(fd.get("distribution")),
  phenology: emptyToUndefined(fd.get("phenology")),
  weather: fd.getAll("weather"),
});

export function parseCreateDiagnosisFormData(fd: FormData) {
  const lat = numberOrUndefined(fd.get("lat"));
  const lng = numberOrUndefined(fd.get("lng"));
  return createDiagnosisInputSchema.safeParse({
    crop: fd.get("crop"),
    form: formFromFormData(fd),
    freeText: emptyToUndefined(fd.get("freeText")),
    location: lat !== undefined && lng !== undefined ? { lat, lng } : undefined,
    field: emptyToUndefined(fd.get("field")),
    photos: fd.getAll("photos"),
  });
}

/** Question answers arrive as q0..q2 (radio groups in the chat). */
export function parseAnswerRoundFormData(id: string, fd: FormData) {
  return answerRoundInputSchema.safeParse({
    id,
    form: formFromFormData(fd),
    answers: Array.from(
      { length: MAX_QUESTIONS },
      (_, i) => emptyToUndefined(fd.get(`q${i}`)) ?? null,
    ),
    freeText: emptyToUndefined(fd.get("freeText")),
    photos: fd.getAll("photos"),
  });
}

// ---------- Claude structured output ----------
// Limits (max 3 candidates, confidence 0-100) are enforced in the controller, not
// in the schema: structured outputs don't support numeric or array-size limits,
// and a client-side validation failure would throw away an otherwise good answer.

// Suggested rounds (SPEC §3.4): past this, Claude is told to ask only if essential.
export const SUGGESTED_ROUNDS = 2;
// Hard cap: the last round's schema has no `needs_info`.
export const MAX_ROUNDS = 4;

const enumOf = (options: Option[]) =>
  z.enum(values(options) as [string, ...string[]]);

export const findingConfidenceSchema = z.enum(["alta", "media", "baja"]);

// Stage A (SPEC §3.3): what is seen, in the catalog's closed vocabulary.
export const extractionSchema = z.object({
  photoCheck: z.object({
    status: z.enum(["ok", "sin_fotos", "no_es_planta", "cultivo_distinto"]),
    detectedCrop: cropSchema
      .nullable()
      .describe("solo con cultivo_distinto; null en los demás casos"),
    message: z.string().describe("una frase para el usuario"),
  }),
  findings: z.array(
    z.object({
      organ: enumOf(ORGANS),
      symptomType: enumOf(SYMPTOM_TYPES),
      colors: z.array(enumOf(COLORS)),
      description: z
        .string()
        .describe("forma, tamaño, bordes, halo, textura, ubicación, patrón"),
      confidence: findingConfidenceSchema,
      source: z.enum(["foto", "usuario"]),
    }),
  ),
  organisms: z.array(z.string()),
  notVisible: z.array(z.string()),
  summary: z.string(),
});
export type Extraction = z.infer<typeof extractionSchema>;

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
  detectedCrop: cropSchema
    .nullable()
    .describe(
      "solo con cultivo_distinto: el cultivo que parece ser; null si no es ninguno de los cuatro o si el motivo es otro",
    ),
});

const needsInfoOutputSchema = z.object({
  status: z.literal("needs_info"),
  askFields: z
    .array(z.enum(FORM_FIELDS))
    .describe(
      "campos del formulario guiado que faltan y cambiarían el diagnóstico",
    ),
  questions: z
    .array(z.object({ question: z.string(), options: z.array(z.string()) }))
    .describe(`hasta ${MAX_QUESTIONS}, solo para lo que askFields no cubre`),
  photoRequests: z.array(z.string()),
});
export type NeedsInfoOutput = z.infer<typeof needsInfoOutputSchema>;

// Safety net: the shortlist missed it, so the server retries with the whole catalog.
const outOfListOutputSchema = z.object({
  status: z.literal("fuera_de_lista"),
  reason: z.string().describe("por qué ninguna entrada de la lista coincide"),
});

const ALL_OUTCOMES = [
  finalOutputSchema,
  rejectedOutputSchema,
  needsInfoOutputSchema,
  outOfListOutputSchema,
] as const;

/**
 * Stage C schema. The server, not the prompt, guarantees the round cap (no
 * `needs_info` on the last round) and that the safety net runs only once.
 */
export function diagnosisOutputSchema(opts: {
  canAsk: boolean;
  canEscape: boolean;
}) {
  const options = ALL_OUTCOMES.filter(
    (s) =>
      (s !== needsInfoOutputSchema || opts.canAsk) &&
      (s !== outOfListOutputSchema || opts.canEscape),
  );
  return z.object({
    outcome: z.discriminatedUnion(
      "status",
      options as unknown as typeof ALL_OUTCOMES,
    ),
  });
}
export type DiagnosisOutput = z.infer<
  ReturnType<typeof diagnosisOutputSchema>
>["outcome"];
export type FinalOutput = z.infer<typeof finalOutputSchema>;

// Stage D: only product ids from the list it was given; doses come from Mongo.
export const managementOutputSchema = z.object({
  practices: z.array(z.string()).describe("procedimiento ordenado, en pasos"),
  products: z.array(
    z.object({
      productId: z.string().describe("id de un producto de la lista provista"),
      note: z.string().nullable(),
    }),
  ),
});
export type ManagementOutput = z.infer<typeof managementOutputSchema>;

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
  // The field's history and its neighbors' problems, as Claude received them.
  fieldContext: fieldContextSchema.optional(),
});
export type DiagnosisResult = z.infer<typeof diagnosisResultSchema>;

export const rejectionSchema = z.object({
  reason: rejectionReasonSchema,
  message: z.string(),
  detectedCrop: cropSchema.optional(),
});

export const pendingRoundSchema = z.object({
  askFields: z.array(z.enum(FORM_FIELDS)),
  questions: z
    .array(z.object({ question: z.string(), options: z.array(z.string()) }))
    .max(MAX_QUESTIONS),
  photoRequests: z.array(z.string()),
});
export type PendingRound = z.infer<typeof pendingRoundSchema>;

export type UsageStep =
  | "extraction"
  | "diagnosis"
  | "diagnosis_full"
  | "management";

export type UsageEntry = {
  step?: UsageStep;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  costUsd: number;
};

export type RoundAnswers = {
  form: DiagnosisForm;
  questions: { question: string; answer: string }[];
  freeText?: string;
  photoIds: ObjectId[];
};

// Rounds stored before the pipeline (SPEC §3.3) have only `output` and `answers`.
export type DiagnosisRound = {
  extraction?: Extraction;
  shortlist?: string[];
  catalogScope?: "shortlist" | "full";
  output: DiagnosisOutput;
  answers?: RoundAnswers;
};

export type DiagnosisDoc = {
  _id: ObjectId;
  role: "user" | "admin";
  crop: z.infer<typeof cropSchema>;
  photoIds: ObjectId[];
  form: DiagnosisForm;
  freeText?: string;
  location?: { type: "Point"; coordinates: [number, number] };
  fieldId?: ObjectId;
  rounds: DiagnosisRound[];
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
  pendingRound: pendingRoundSchema.optional(),
  createdAt: z.string(),
});
export type PublicDiagnosis = z.infer<typeof publicDiagnosisSchema>;

/** The last round, if it asked for info, nobody answered it yet and the cap allows another round. */
export function pendingRoundOf(doc: DiagnosisDoc): PendingRound | null {
  const last = doc.rounds.at(-1);
  if (doc.status !== "pending" || !last || last.answers) return null;
  if (last.output.status !== "needs_info" || doc.rounds.length >= MAX_ROUNDS)
    return null;
  return {
    askFields: last.output.askFields,
    questions: last.output.questions.slice(0, MAX_QUESTIONS),
    photoRequests: last.output.photoRequests,
  };
}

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
    pendingRound: pendingRoundOf(doc) ?? undefined,
    createdAt: doc.createdAt.toISOString(),
  });
}

// Events yielded by the createDiagnosis and answerRound actions' async generators.
export type DiagnosisEvent =
  | { type: "step"; step: string }
  | { type: "result"; diagnosis: PublicDiagnosis }
  | { type: "error"; error: string };
