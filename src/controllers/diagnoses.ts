import { ObjectId } from "mongodb";
import type { Crop } from "@/config/crops";
import { PHENOLOGY, values } from "@/config/form-options";
import { DiagnosisModelError, runDiagnosisModel } from "@/lib/ai/diagnose";
import {
  buildAnswerMessages,
  buildDiagnosisPrompt,
  type PromptPhoto,
} from "@/lib/ai/prompt";
import { readPhoto, savePhoto } from "@/lib/db/gridfs";
import { limitsEnv } from "@/lib/env";
import type { Session } from "@/models/auth";
import type { CatalogEntryDoc } from "@/models/catalog";
import {
  catalogEntries,
  diagnoses,
  ensureIndexes,
  products,
} from "@/models/collections";
import {
  type AnswerRoundInput,
  type CreateDiagnosisInput,
  type DiagnosisDoc,
  type DiagnosisEvent,
  type DiagnosisForm,
  type DiagnosisOutput,
  type DiagnosisResult,
  type FinalOutput,
  pendingRoundOf,
  type ResultProduct,
  type RoundAnswers,
  toPublicDiagnosis,
} from "@/models/diagnosis";
import type { ProductDoc } from "@/models/product";

export const DISCLAIMER =
  "Herramienta de apoyo. Confirma el diagnóstico y la aplicación con un ingeniero agrónomo y respeta el marbete del producto.";

export const STEPS = {
  upload: "Subiendo fotos",
  validate: "Validando imagen",
  catalog: "Comparando con el catálogo",
  generate: "Generando diagnóstico",
} as const;

const MAX_CANDIDATES = 3;
// Argentina has no DST: the day starts at 03:00 UTC.
const AR_OFFSET_MS = 3 * 60 * 60 * 1000;

/** Start of the current day in Argentina, as a UTC instant. */
export function startOfDayAR(now: Date): Date {
  const local = new Date(now.getTime() - AR_OFFSET_MS);
  local.setUTCHours(0, 0, 0, 0);
  return new Date(local.getTime() + AR_OFFSET_MS);
}

export const isOverDailyLimit = (countToday: number, max: number) =>
  countToday >= max;

/**
 * shortcut: re-verification arrives on day 4 (SPEC §5.2). Until then, products whose
 * verification is pending or expired are left out instead of being used unverified.
 */
export function usableProducts(all: ProductDoc[], now: Date): ProductDoc[] {
  return all.filter(
    (p) =>
      p.verification.status !== "pending" &&
      p.verification.expiresAt !== undefined &&
      p.verification.expiresAt > now,
  );
}

/**
 * Turns Claude's answer into the stored result. Claude only returns ids: every id
 * it wasn't given is dropped, and names, doses and sources come from Mongo, so
 * nothing the model writes can become a product or a dose (AGENTS rule 1-2).
 * Returns null when no candidate survives, which means "No identificado".
 */
export function buildResult(args: {
  output: FinalOutput;
  crop: Crop;
  catalog: CatalogEntryDoc[];
  allowedCatalogIds: Set<string>;
  products: ProductDoc[];
  allowedProductIds: Set<string>;
}): DiagnosisResult | null {
  const entryById = new Map(args.catalog.map((e) => [e._id.toHexString(), e]));
  const seen = new Set<string>();

  const candidates = args.output.candidates
    .filter((c) => {
      const ok =
        args.allowedCatalogIds.has(c.catalogId) && !seen.has(c.catalogId);
      seen.add(c.catalogId);
      return ok;
    })
    .slice(0, MAX_CANDIDATES)
    .map((c) => {
      const e = entryById.get(c.catalogId) as CatalogEntryDoc;
      return {
        catalogId: c.catalogId,
        name: e.name,
        scientificName: e.scientificName,
        causalAgent: e.causalAgent,
        type: e.type,
        confidence: Math.round(Math.min(100, Math.max(0, c.confidence))),
        matchReasons: c.matchReasons,
        differentiators: c.differentiators,
        simple: c.simple,
        technical: c.technical,
      };
    });

  const top = candidates[0];
  if (!top) return null;

  const productById = new Map(
    args.products.map((p) => [p._id.toHexString(), p]),
  );
  const chosen = new Set<string>();
  const resultProducts: ResultProduct[] = [];
  for (const { productId, note } of args.output.management.products) {
    if (!args.allowedProductIds.has(productId) || chosen.has(productId))
      continue;
    const p = productById.get(productId);
    // The dose shown is the one registered for this crop and the top problem; if
    // the product isn't registered for it, it's not shown at all.
    const use = p?.uses.find(
      (u) =>
        u.crop === args.crop && u.catalogId.toHexString() === top.catalogId,
    );
    if (!p || !use) continue;
    chosen.add(productId);
    resultProducts.push({
      productId,
      commercialName: p.commercialName,
      activeIngredients: p.activeIngredients,
      senasaRegistration: p.senasaRegistration,
      dose: use.dose,
      unit: use.unit,
      usageNotes: use.notes,
      note: note ?? undefined,
      verificationStatus: p.verification.status,
      sources: p.verification.sources,
    });
  }

  return {
    candidates,
    management: {
      practices: args.output.management.practices,
      products: resultProducts,
    },
  };
}

const NOT_IDENTIFIED = {
  reason: "no_identificado" as const,
  message:
    "No encontramos un problema del catálogo que coincida con lo observado. Consulta a un ingeniero agrónomo.",
};

async function toPromptPhoto(file: File): Promise<PromptPhoto> {
  return {
    mediaType: file.type as PromptPhoto["mediaType"],
    base64: Buffer.from(await file.arrayBuffer()).toString("base64"),
  };
}

async function storedPromptPhoto(id: ObjectId): Promise<PromptPhoto> {
  const photo = await readPhoto(id);
  if (!photo) throw new Error(`photo ${id.toHexString()} not found`);
  return {
    mediaType: photo.contentType as PromptPhoto["mediaType"],
    base64: photo.data.toString("base64"),
  };
}

const savePhotos = (files: File[]) =>
  Promise.all(
    files.map(async (f) =>
      savePhoto(Buffer.from(await f.arrayBuffer()), f.type),
    ),
  );

const PHENOLOGY_ERROR: DiagnosisEvent = {
  type: "error",
  error: "El estado fenológico no corresponde al cultivo.",
};
const phenologyFits = (crop: Crop, form: DiagnosisForm) =>
  !form.phenology || values(PHENOLOGY[crop]).includes(form.phenology);

async function loadCatalog(crop: Crop, now: Date) {
  const [catalog, productList] = await Promise.all([
    (await catalogEntries()).find({ reviewed: true, crops: crop }).toArray(),
    (await products()).find({ "uses.crop": crop }).toArray(),
  ]);
  return { catalog, usable: usableProducts(productList, now) };
}

/** Maps Claude's answer to the fields stored on the diagnosis. */
export function outcomeUpdate(
  output: DiagnosisOutput,
  ctx: {
    crop: Crop;
    catalog: CatalogEntryDoc[];
    usable: ProductDoc[];
    catalogIds: Set<string>;
    productIds: Set<string>;
  },
): Partial<DiagnosisDoc> {
  if (output.status === "needs_info") return { status: "pending" };
  if (output.status === "rejected") {
    if (output.reason === "no_identificado")
      return { status: "rejected", rejection: NOT_IDENTIFIED };
    return {
      status: "rejected",
      rejection: {
        reason: output.reason,
        message: output.message,
        // Only meaningful for a crop mismatch, and never the crop already chosen.
        detectedCrop:
          output.reason === "cultivo_distinto" &&
          output.detectedCrop &&
          output.detectedCrop !== ctx.crop
            ? output.detectedCrop
            : undefined,
      },
    };
  }
  const result = buildResult({
    output,
    crop: ctx.crop,
    catalog: ctx.catalog,
    allowedCatalogIds: ctx.catalogIds,
    products: ctx.usable,
    allowedProductIds: ctx.productIds,
  });
  return result
    ? { status: "final", result }
    : { status: "rejected", rejection: NOT_IDENTIFIED };
}

const MODEL_ERROR: DiagnosisEvent = {
  type: "error",
  error:
    "No pudimos generar el diagnóstico. Inténtalo de nuevo en unos minutos.",
};

/** Calls Claude, stores the round and its usage, and yields the outcome. Returns false if Claude failed. */
async function* runRound(args: {
  doc: DiagnosisDoc;
  prompt: ReturnType<typeof buildDiagnosisPrompt>;
  ctx: Awaited<ReturnType<typeof loadCatalog>>;
  lastRound: boolean;
}): AsyncGenerator<DiagnosisEvent, boolean> {
  const col = await diagnoses();
  yield { type: "step", step: STEPS.generate };
  let run: Awaited<ReturnType<typeof runDiagnosisModel>>;
  try {
    run = await runDiagnosisModel({
      ...args.prompt,
      lastRound: args.lastRound,
    });
  } catch (err) {
    console.error(
      "diagnosis model call failed",
      args.doc._id.toHexString(),
      err,
    );
    if (err instanceof DiagnosisModelError && err.usage) {
      await col.updateOne(
        { _id: args.doc._id },
        { $push: { usage: err.usage } },
      );
    }
    yield MODEL_ERROR;
    return false;
  }

  const update = outcomeUpdate(run.output, {
    crop: args.doc.crop,
    ...args.ctx,
    catalogIds: args.prompt.catalogIds,
    productIds: args.prompt.productIds,
  });
  const round = { output: run.output };
  await col.updateOne(
    { _id: args.doc._id },
    {
      $set: update,
      $push: { rounds: round, usage: run.usage },
    },
  );
  yield {
    type: "result",
    diagnosis: toPublicDiagnosis({
      ...args.doc,
      ...update,
      rounds: [...args.doc.rounds, round],
    }),
  };
  return true;
}

/**
 * Starts a new diagnosis, yielding progress steps and then the result. Claude may
 * answer needs_info here (round 1); answerRound is the last round (SPEC §3.4).
 */
export async function* createDiagnosis(
  session: Session,
  input: CreateDiagnosisInput,
  now = new Date(),
): AsyncGenerator<DiagnosisEvent> {
  if (!phenologyFits(input.crop, input.form)) {
    yield PHENOLOGY_ERROR;
    return;
  }

  await ensureIndexes();
  const col = await diagnoses();

  const countToday = await col.countDocuments({
    createdAt: { $gte: startOfDayAR(now) },
  });
  if (isOverDailyLimit(countToday, limitsEnv().MAX_DIAGNOSES_PER_DAY)) {
    yield {
      type: "error",
      error:
        "Se alcanzó el límite de diagnósticos de hoy. Vuelve a intentarlo mañana.",
    };
    return;
  }

  yield { type: "step", step: STEPS.upload };
  const photoIds = await savePhotos(input.photos);

  const doc: DiagnosisDoc = {
    _id: new ObjectId(),
    role: session.role,
    crop: input.crop,
    photoIds,
    form: input.form,
    freeText: input.freeText,
    location: input.location && {
      type: "Point",
      coordinates: [input.location.lng, input.location.lat],
    },
    rounds: [],
    status: "pending",
    usage: [],
    createdAt: now,
  };
  // Inserted before calling Claude so concurrent requests count toward the daily limit.
  await col.insertOne(doc);

  yield { type: "step", step: STEPS.validate };
  const photos = await Promise.all(input.photos.map(toPromptPhoto));

  yield { type: "step", step: STEPS.catalog };
  const ctx = await loadCatalog(input.crop, now);
  const prompt = buildDiagnosisPrompt({
    crop: input.crop,
    catalog: ctx.catalog,
    products: ctx.usable,
    form: input.form,
    freeText: input.freeText,
    photos,
  });

  yield* runRound({ doc, prompt, ctx, lastRound: false });
}

/** Round 2: replays round 1 with the user's answers. Claude must answer final or rejected. */
export async function* answerRound(
  session: Session,
  input: AnswerRoundInput,
  now = new Date(),
): AsyncGenerator<DiagnosisEvent> {
  const col = await diagnoses();
  const filter =
    session.role === "admin"
      ? { _id: new ObjectId(input.id) }
      : { _id: new ObjectId(input.id), role: session.role };
  const doc = await col.findOne(filter);
  const asked = doc && pendingRoundOf(doc);
  const first = doc?.rounds[0]?.output;
  if (!doc || !asked || first?.status !== "needs_info") {
    yield {
      type: "error",
      error: "Este diagnóstico ya no espera respuestas.",
    };
    return;
  }
  if (!phenologyFits(doc.crop, input.form)) {
    yield PHENOLOGY_ERROR;
    return;
  }

  if (input.photos.length) yield { type: "step", step: STEPS.upload };
  const newPhotoIds = await savePhotos(input.photos);
  const answers: RoundAnswers = {
    form: input.form,
    questions: asked.questions.flatMap((q, i) => {
      const answer = input.answers[i];
      return answer ? [{ question: q.question, answer }] : [];
    }),
    freeText: input.freeText,
    photoIds: newPhotoIds,
  };
  // Claim the round before calling Claude, so a double submit can't run it twice.
  const claimed = await col.updateOne(
    {
      _id: doc._id,
      "rounds.0.answers": { $exists: false },
      rounds: { $size: 1 },
    },
    {
      $set: { "rounds.0.answers": answers },
      $push: { photoIds: { $each: newPhotoIds } },
    },
  );
  if (!claimed.modifiedCount) {
    yield { type: "error", error: "Este diagnóstico ya no espera respuestas." };
    return;
  }
  const answeredDoc: DiagnosisDoc = {
    ...doc,
    photoIds: [...doc.photoIds, ...newPhotoIds],
    rounds: [{ output: first, answers }],
  };

  yield { type: "step", step: STEPS.catalog };
  const [ctx, firstPhotos, photos] = await Promise.all([
    loadCatalog(doc.crop, now),
    Promise.all(doc.photoIds.map(storedPromptPhoto)),
    Promise.all(input.photos.map(toPromptPhoto)),
  ]);
  const prompt = buildDiagnosisPrompt({
    crop: doc.crop,
    catalog: ctx.catalog,
    products: ctx.usable,
    form: doc.form,
    freeText: doc.freeText ?? undefined,
    photos: firstPhotos,
  });
  prompt.messages.push(
    ...buildAnswerMessages({
      crop: doc.crop,
      asked: first,
      form: input.form,
      questions: answers.questions,
      freeText: input.freeText,
      photos,
    }),
  );

  const ok = yield* runRound({
    doc: answeredDoc,
    prompt,
    ctx,
    lastRound: true,
  });
  if (!ok) {
    // Release the round so the user can retry; the photos stay in GridFS unreferenced.
    await col.updateOne(
      { _id: doc._id },
      {
        $unset: { "rounds.0.answers": "" },
        $pullAll: { photoIds: newPhotoIds },
      },
    );
  }
}

export async function getDiagnosis(session: Session, id: string) {
  if (!ObjectId.isValid(id)) return null;
  // Simplification (SPEC §1): everyone with the user role shares one account.
  const filter =
    session.role === "admin"
      ? { _id: new ObjectId(id) }
      : { _id: new ObjectId(id), role: session.role };
  const doc = await (await diagnoses()).findOne(filter);
  return doc ? toPublicDiagnosis(doc) : null;
}

/** Only photos that belong to a diagnosis the session can see. */
export async function getPhoto(session: Session, id: string) {
  if (!ObjectId.isValid(id)) return null;
  const photoId = new ObjectId(id);
  const filter =
    session.role === "admin"
      ? { photoIds: photoId }
      : { photoIds: photoId, role: session.role };
  const owner = await (await diagnoses()).findOne(filter, {
    projection: { _id: 1 },
  });
  return owner ? readPhoto(photoId) : null;
}
