import { ObjectId } from "mongodb";
import type { Crop } from "@/config/crops";
import { PHENOLOGY, values } from "@/config/form-options";
import { fieldContext, resolveField } from "@/controllers/fields";
import { DiagnosisModelError, runStructured } from "@/lib/ai/diagnose";
import {
  buildDiagnosisPrompt,
  buildExtractionPrompt,
  buildManagementPrompt,
  type CaseInput,
  catalogForCrop,
  type PromptPhoto,
  productsForEntry,
} from "@/lib/ai/prompt";
import { buildShortlist } from "@/lib/ai/shortlist";
import { readPhoto, savePhoto } from "@/lib/db/gridfs";
import { limitsEnv } from "@/lib/env";
import type { Session } from "@/models/auth";
import type { CatalogEntryDoc } from "@/models/catalog";
import {
  catalogEntries,
  diagnoses,
  ensureIndexes,
  fields,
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
  type DiagnosisRound,
  diagnosisOutputSchema,
  type Extraction,
  extractionSchema,
  type FinalOutput,
  MAX_ROUNDS,
  type ManagementOutput,
  managementOutputSchema,
  pendingRoundOf,
  type ResultCandidate,
  type ResultProduct,
  type RoundAnswers,
  toPublicDiagnosis,
  type UsageEntry,
  type UsageStep,
} from "@/models/diagnosis";
import type { FieldContext } from "@/models/field";
import type { ProductDoc } from "@/models/product";

export const DISCLAIMER =
  "Herramienta de apoyo. Confirma el diagnóstico y la aplicación con un ingeniero agrónomo y respeta el marbete del producto.";

export const STEPS = {
  upload: "Subiendo fotos",
  extract: "Analizando fotos y síntomas",
  catalog: "Buscando en el catálogo",
  diagnose: "Diagnosticando",
  fullCatalog: "Revisando el catálogo completo",
  management: "Redactando el manejo",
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
 * Claude's candidates, keeping only ids it was given (AGENTS rule 2). Names come
 * from Mongo. Returns null when none survives, which means "No identificado".
 */
export function buildCandidates(args: {
  output: FinalOutput;
  catalog: CatalogEntryDoc[];
  allowedCatalogIds: Set<string>;
}): ResultCandidate[] | null {
  const entryById = new Map(args.catalog.map((e) => [e._id.toHexString(), e]));
  const seen = new Set<string>();
  const candidates = args.output.candidates
    .filter((c) => {
      const ok =
        args.allowedCatalogIds.has(c.catalogId) &&
        entryById.has(c.catalogId) &&
        !seen.has(c.catalogId);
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
  return candidates.length ? candidates : null;
}

/**
 * Management of the top candidate. Claude only returns product ids: every id it
 * wasn't given is dropped, and names, doses and sources come from Mongo, so
 * nothing the model writes can become a product or a dose (AGENTS rule 1). With
 * no Claude output (stage D failed), it falls back to the catalog's practices and
 * every product assigned to the entry.
 */
export function buildManagement(args: {
  output: ManagementOutput | null;
  crop: Crop;
  entry: CatalogEntryDoc;
  products: ProductDoc[];
}): DiagnosisResult["management"] {
  const topId = args.entry._id.toHexString();
  const productById = new Map(
    args.products.map((p) => [p._id.toHexString(), p]),
  );
  const chosen =
    args.output?.products ??
    args.products.map((p) => ({ productId: p._id.toHexString(), note: null }));
  const seen = new Set<string>();
  const resultProducts: ResultProduct[] = [];
  for (const { productId, note } of chosen) {
    const p = productById.get(productId);
    // The dose shown is the one registered for this crop and the top problem.
    const use = p?.uses.find(
      (u) => u.crop === args.crop && u.catalogId.toHexString() === topId,
    );
    if (!p || !use || seen.has(productId)) continue;
    seen.add(productId);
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
  const practices = args.output?.practices.length
    ? args.output.practices
    : args.entry.management.practices;
  return { practices, products: resultProducts };
}

const NOT_IDENTIFIED = {
  reason: "no_identificado" as const,
  message:
    "No encontramos un problema del catálogo que coincida con lo observado. Consulta a un ingeniero agrónomo.",
};

async function storedPromptPhoto(id: ObjectId): Promise<PromptPhoto> {
  const photo = await readPhoto(id);
  if (!photo) throw new Error(`photo ${id.toHexString()} not found`);
  return {
    mediaType: photo.contentType as PromptPhoto["mediaType"],
    base64: photo.data.toString("base64"),
  };
}

const readPhotos = (ids: ObjectId[]) => Promise.all(ids.map(storedPromptPhoto));

const savePhotos = (files: File[]) =>
  Promise.all(
    files.map(async (f) =>
      savePhoto(Buffer.from(await f.arrayBuffer()), f.type),
    ),
  );

/** The whole case so far, with photos read back from GridFS. */
async function caseOf(doc: DiagnosisDoc): Promise<CaseInput> {
  const later = new Set(
    doc.rounds.flatMap((r) => r.answers?.photoIds ?? []).map(String),
  );
  const answered = doc.rounds.flatMap((r) =>
    r.answers && r.output.status === "needs_info"
      ? [{ asked: r.output, answers: r.answers }]
      : [],
  );
  const [photos, rounds] = await Promise.all([
    readPhotos(doc.photoIds.filter((id) => !later.has(String(id)))),
    Promise.all(
      answered.map(async ({ asked, answers }) => ({
        asked,
        answers: {
          form: answers.form,
          questions: answers.questions,
          freeText: answers.freeText ?? undefined,
          photos: await readPhotos(answers.photoIds),
        },
      })),
    ),
  ]);
  return {
    crop: doc.crop,
    form: doc.form,
    freeText: doc.freeText ?? undefined,
    photos,
    rounds,
  };
}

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
  return {
    entries: catalogForCrop(catalog, crop),
    usable: usableProducts(productList, now),
  };
}

/** Maps the round's outcome to the fields stored on the diagnosis. */
export function outcomeUpdate(
  output: DiagnosisOutput,
  crop: Crop,
  result: DiagnosisResult | null,
): Partial<DiagnosisDoc> {
  if (output.status === "needs_info") return { status: "pending" };
  if (output.status === "rejected" && output.reason !== "no_identificado") {
    return {
      status: "rejected",
      rejection: {
        reason: output.reason,
        message: output.message,
        // Only meaningful for a crop mismatch, and never the crop already chosen.
        detectedCrop:
          output.reason === "cultivo_distinto" &&
          output.detectedCrop &&
          output.detectedCrop !== crop
            ? output.detectedCrop
            : undefined,
      },
    };
  }
  // fuera_de_lista can't reach here: the safety net retries without that option.
  return output.status === "final" && result
    ? { status: "final", result }
    : { status: "rejected", rejection: NOT_IDENTIFIED };
}

/** Stage A can end the diagnosis early: there's nothing to compare with the catalog. */
export function photoCheckRejection(
  extraction: Extraction,
): DiagnosisOutput | null {
  const { status, message, detectedCrop } = extraction.photoCheck;
  if (status !== "no_es_planta" && status !== "cultivo_distinto") return null;
  return {
    status: "rejected",
    reason: status,
    message,
    detectedCrop: status === "cultivo_distinto" ? detectedCrop : null,
  };
}

/** The field's risk context; a failure here never blocks the diagnosis. */
async function loadFieldContext(
  doc: DiagnosisDoc,
  now: Date,
): Promise<FieldContext | null> {
  if (!doc.fieldId) return null;
  try {
    const field = await (await fields()).findOne({ _id: doc.fieldId });
    return field ? await fieldContext(field, now) : null;
  } catch (err) {
    console.error("field context failed", doc._id.toHexString(), err);
    return null;
  }
}

const MODEL_ERROR: DiagnosisEvent = {
  type: "error",
  error:
    "No pudimos generar el diagnóstico. Inténtalo de nuevo en unos minutos.",
};

/**
 * One round of the pipeline (SPEC §3.3): extraction → shortlist → diagnosis
 * (with the safety net) → management. Stores the round and the usage of every
 * call, and yields the outcome. Returns false if Claude failed.
 */
async function* runRound(
  doc: DiagnosisDoc,
  now: Date,
): AsyncGenerator<DiagnosisEvent, boolean> {
  const col = await diagnoses();
  const round = doc.rounds.length + 1;
  const usage: UsageEntry[] = [];
  const call = async <T>(
    step: UsageStep,
    run: () => Promise<{ output: T; usage: UsageEntry }>,
  ): Promise<T> => {
    try {
      const r = await run();
      usage.push({ ...r.usage, step });
      return r.output;
    } catch (err) {
      if (err instanceof DiagnosisModelError && err.usage)
        usage.push({ ...err.usage, step });
      throw err;
    }
  };

  let stored: DiagnosisRound;
  let result: DiagnosisResult | null = null;
  try {
    yield { type: "step", step: STEPS.extract };
    const [c, ctx, fieldCtx] = await Promise.all([
      caseOf(doc),
      loadCatalog(doc.crop, now),
      loadFieldContext(doc, now),
    ]);
    const extraction = await call("extraction", () =>
      runStructured(extractionSchema, buildExtractionPrompt(c)),
    );

    const early = photoCheckRejection(extraction);
    if (early) {
      stored = { extraction, output: early };
    } else {
      yield { type: "step", step: STEPS.catalog };
      const shortlist = buildShortlist({
        entries: ctx.entries,
        extraction,
        forms: [doc.form, ...doc.rounds.flatMap((r) => r.answers?.form ?? [])],
        previous: doc.rounds.at(-1)?.shortlist ?? [],
        risk: fieldCtx
          ? [...fieldCtx.history, ...fieldCtx.neighbors].map((p) => p.catalogId)
          : [],
      });

      const diagnose = (scope: "shortlist" | "full") => {
        const entries =
          scope === "full"
            ? ctx.entries
            : ctx.entries.filter((e) =>
                shortlist.ids.includes(e._id.toHexString()),
              );
        const prompt = buildDiagnosisPrompt({
          case: c,
          extraction,
          entries,
          allEntries: ctx.entries,
          scope,
          round,
          fieldContext: fieldCtx,
        });
        const schema = diagnosisOutputSchema({
          canAsk: round < MAX_ROUNDS,
          canEscape: scope === "shortlist",
        });
        return call(scope === "full" ? "diagnosis_full" : "diagnosis", () =>
          runStructured(schema, prompt),
        ).then((o) => ({ output: o.outcome, catalogIds: prompt.catalogIds }));
      };

      yield { type: "step", step: STEPS.diagnose };
      let scope = shortlist.scope;
      let diag = await diagnose(scope);
      if (diag.output.status === "fuera_de_lista") {
        yield { type: "step", step: STEPS.fullCatalog };
        scope = "full";
        diag = await diagnose(scope);
      }
      stored = {
        extraction,
        shortlist: shortlist.ids,
        catalogScope: scope,
        output: diag.output,
      };

      const candidates =
        diag.output.status === "final" &&
        buildCandidates({
          output: diag.output,
          catalog: ctx.entries,
          allowedCatalogIds: diag.catalogIds,
        });
      if (candidates) {
        yield { type: "step", step: STEPS.management };
        const top = candidates[0];
        const entry = ctx.entries.find(
          (e) => e._id.toHexString() === top.catalogId,
        ) as CatalogEntryDoc;
        const assigned = productsForEntry(ctx.usable, doc.crop, top.catalogId);
        const prompt = buildManagementPrompt({
          case: c,
          extraction,
          entry,
          others: candidates.slice(1).map((x) => x.name),
          products: assigned,
        });
        let management: ManagementOutput | null = null;
        try {
          management = await call("management", () =>
            runStructured(managementOutputSchema, prompt),
          );
        } catch (err) {
          // The diagnosis stands: management falls back to the catalog (SPEC §3.3).
          console.error("management call failed", doc._id.toHexString(), err);
        }
        result = {
          candidates,
          management: buildManagement({
            output: management && {
              ...management,
              products: management.products.filter((p) =>
                prompt.productIds.has(p.productId),
              ),
            },
            crop: doc.crop,
            entry,
            products: assigned,
          }),
          fieldContext: fieldCtx ?? undefined,
        };
      }
    }
  } catch (err) {
    console.error("diagnosis round failed", doc._id.toHexString(), err);
    if (usage.length)
      await col.updateOne(
        { _id: doc._id },
        { $push: { usage: { $each: usage } } },
      );
    yield MODEL_ERROR;
    return false;
  }

  const update = outcomeUpdate(stored.output, doc.crop, result);
  await col.updateOne(
    { _id: doc._id },
    { $set: update, $push: { rounds: stored, usage: { $each: usage } } },
  );
  yield {
    type: "result",
    diagnosis: toPublicDiagnosis({
      ...doc,
      ...update,
      rounds: [...doc.rounds, stored],
    }),
  };
  return true;
}

/** Starts a new diagnosis, yielding progress steps and then the first round's outcome. */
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

  const field = await resolveField(session, input.field, input.location);
  if (input.field !== "auto" && input.field !== "none" && !field) {
    yield { type: "error", error: "No encontramos ese campo." };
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
    // Without GPS, the field's centroid stands in for nearby cases (SPEC §6).
    location: input.location
      ? { type: "Point", coordinates: [input.location.lng, input.location.lat] }
      : field?.centroid,
    fieldId: field?._id,
    rounds: [],
    status: "pending",
    usage: [],
    createdAt: now,
  };
  // Inserted before calling Claude so concurrent requests count toward the daily limit.
  await col.insertOne(doc);

  yield* runRound(doc, now);
}

/** Answers the pending round and runs the next one with the whole case (SPEC §3.4). */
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
  if (!doc || !asked) {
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
  const last = doc.rounds.length - 1;
  // Claim the round before calling Claude, so a double submit can't run it twice.
  const claimed = await col.updateOne(
    {
      _id: doc._id,
      [`rounds.${last}.answers`]: { $exists: false },
      rounds: { $size: doc.rounds.length },
    },
    {
      $set: { [`rounds.${last}.answers`]: answers },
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
    rounds: doc.rounds.map((r, i) => (i === last ? { ...r, answers } : r)),
  };

  const ok = yield* runRound(answeredDoc, now);
  if (!ok) {
    // Release the round so the user can retry; the photos stay in GridFS unreferenced.
    await col.updateOne(
      { _id: doc._id },
      {
        $unset: { [`rounds.${last}.answers`]: "" },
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

const HISTORY_LIMIT = 200;

type HistoryDoc = Pick<
  DiagnosisDoc,
  "_id" | "crop" | "status" | "fieldId" | "result" | "createdAt"
>;

export type HistoryItem = {
  id: string;
  crop: Crop;
  status: DiagnosisDoc["status"];
  name: string;
  date: string;
};
export type HistoryGroup = {
  fieldId: string | null;
  fieldName: string;
  items: HistoryItem[];
};

/**
 * Groups by field (SPEC §6.2), newest group first, "Sin campo" last.
 * Docs must come sorted newest first. Built field by field so no
 * `location` can reach the client.
 */
export function groupHistory(
  docs: HistoryDoc[],
  fieldNames: Map<string, string>,
): HistoryGroup[] {
  const groups = new Map<string | null, HistoryGroup>();
  for (const d of docs) {
    const raw = d.fieldId?.toHexString() ?? null;
    // A deleted field's diagnoses fall back to "Sin campo".
    const fieldId = raw && fieldNames.has(raw) ? raw : null;
    let group = groups.get(fieldId);
    if (!group) {
      group = {
        fieldId,
        fieldName: fieldId ? (fieldNames.get(fieldId) as string) : "Sin campo",
        items: [],
      };
      groups.set(fieldId, group);
    }
    group.items.push({
      id: d._id.toHexString(),
      crop: d.crop,
      status: d.status,
      name:
        d.status === "final"
          ? (d.result?.candidates[0]?.name ?? "Diagnóstico")
          : d.status === "rejected"
            ? "No identificado"
            : "En curso",
      date: d.createdAt.toISOString(),
    });
  }
  const list = [...groups.values()];
  const none = list.findIndex((g) => g.fieldId === null);
  if (none >= 0) list.push(...list.splice(none, 1));
  return list;
}

export async function listHistory(session: Session): Promise<HistoryGroup[]> {
  const [docs, ownFields] = await Promise.all([
    (await diagnoses())
      .find(
        { role: session.role },
        {
          projection: {
            crop: 1,
            status: 1,
            fieldId: 1,
            createdAt: 1,
            "result.candidates.name": 1,
          },
        },
      )
      .sort({ createdAt: -1 })
      .limit(HISTORY_LIMIT)
      .toArray(),
    (await fields())
      .find({ role: session.role }, { projection: { name: 1 } })
      .toArray(),
  ]);
  return groupHistory(
    docs,
    new Map(ownFields.map((f) => [f._id.toHexString(), f.name])),
  );
}
