import { ObjectId } from "mongodb";
import { limitsEnv } from "@/lib/env";
import { areaHa, centroid, closeRing, reachKm } from "@/lib/geo/polygon";
import type { Session } from "@/models/auth";
import { diagnoses, ensureIndexes, fields } from "@/models/collections";
import type { DiagnosisDoc } from "@/models/diagnosis";
import {
  type FieldContext,
  type FieldDoc,
  type FieldInput,
  type FieldProfile,
  fieldProfileSchema,
  type PublicField,
  toPublicField,
} from "@/models/field";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Past diagnoses of the same field that Claude receives (SPEC §6.1). */
export const HISTORY_FOR_PROMPT = 5;
export const HISTORY_YEARS = 3;
const NEIGHBOR_PROBLEMS_FOR_PROMPT = 8;

// Simplification (SPEC §1): every `user` shares one account, so fields are per role.
const ownFilter = (session: Session) => ({ role: session.role });

export async function listFields(session: Session): Promise<PublicField[]> {
  const docs = await (await fields())
    .find(ownFilter(session))
    .sort({ name: 1 })
    .toArray();
  return docs.map(toPublicField);
}

/** Ids and names only: what the diagnosis chat needs to offer a field. */
export async function listFieldNames(session: Session) {
  const docs = await (await fields())
    .find(ownFilter(session), { projection: { name: 1 } })
    .sort({ name: 1 })
    .toArray();
  return docs.map((d) => ({ id: d._id.toHexString(), name: d.name }));
}

async function findOwnField(session: Session, id: string) {
  if (!ObjectId.isValid(id)) return null;
  return (await fields()).findOne({
    _id: new ObjectId(id),
    ...ownFilter(session),
  });
}

export function fieldGeometry(boundary: FieldInput["boundary"]) {
  return {
    boundary: { type: "Polygon" as const, coordinates: [closeRing(boundary)] },
    centroid: { type: "Point" as const, coordinates: centroid(boundary) },
    areaHa: areaHa(boundary),
  };
}

/** Creates or updates a field of the session's role. Returns its id, or null if not found. */
export async function saveField(
  session: Session,
  input: FieldInput,
  now = new Date(),
): Promise<string | null> {
  await ensureIndexes();
  const col = await fields();
  const data = {
    name: input.name,
    crop: input.crop,
    notes: input.notes,
    ...fieldGeometry(input.boundary),
    updatedAt: now,
  };
  if (input.id) {
    const res = await col.updateOne(
      { _id: new ObjectId(input.id), ...ownFilter(session) },
      {
        $set: data,
        // Optional fields cleared in the form must go away, not stay as they were.
        $unset: {
          ...(input.crop ? {} : { crop: "" }),
          ...(input.notes ? {} : { notes: "" }),
        },
      },
    );
    return res.matchedCount ? input.id : null;
  }
  const doc: FieldDoc = {
    _id: new ObjectId(),
    role: session.role,
    ...data,
    createdAt: now,
  };
  await col.insertOne(doc);
  return doc._id.toHexString();
}

/** Diagnoses keep their fieldId: they just stop showing in a profile (SPEC §6.1). */
export async function deleteField(session: Session, id: string) {
  if (!ObjectId.isValid(id)) return false;
  const res = await (await fields()).deleteOne({
    _id: new ObjectId(id),
    ...ownFilter(session),
  });
  return res.deletedCount === 1;
}

/**
 * The field a new diagnosis belongs to: the one chosen, or with "auto" the
 * smallest of the role's fields that contains the GPS point.
 */
export async function resolveField(
  session: Session,
  choice: string,
  location?: { lat: number; lng: number },
): Promise<FieldDoc | null> {
  if (choice === "none") return null;
  if (choice !== "auto") return findOwnField(session, choice);
  if (!location) return null;
  return (await fields()).findOne(
    {
      ...ownFilter(session),
      boundary: {
        $geoIntersects: {
          $geometry: {
            type: "Point",
            coordinates: [location.lng, location.lat],
          },
        },
      },
    },
    { sort: { areaHa: 1 } },
  );
}

type NeighborDiagnosis = Pick<DiagnosisDoc, "crop" | "createdAt" | "result"> & {
  fieldId?: ObjectId;
};

/**
 * Groups the neighbors' final diagnoses by their top candidate. Only names,
 * counts and dates come out: no coordinates and no field names or ids, since
 * neighboring fields may belong to someone else.
 */
export function aggregateNeighbors(
  docs: NeighborDiagnosis[],
): FieldContext["neighbors"] {
  const byProblem = new Map<
    string,
    FieldContext["neighbors"][number] & { fieldIds: Set<string> }
  >();
  for (const d of docs) {
    const top = d.result?.candidates[0];
    if (!top) continue;
    const date = d.createdAt.toISOString();
    const item = byProblem.get(top.catalogId) ?? {
      catalogId: top.catalogId,
      name: top.name,
      type: top.type,
      crops: [],
      cases: 0,
      fields: 0,
      lastDate: date,
      fieldIds: new Set<string>(),
    };
    item.cases += 1;
    if (d.fieldId) item.fieldIds.add(d.fieldId.toHexString());
    item.fields = item.fieldIds.size;
    if (!item.crops.includes(d.crop)) item.crops.push(d.crop);
    if (date > item.lastDate) item.lastDate = date;
    byProblem.set(top.catalogId, item);
  }
  return [...byProblem.values()]
    .sort((a, b) => b.cases - a.cases || b.lastDate.localeCompare(a.lastDate))
    .map(({ fieldIds: _, ...rest }) => rest);
}

/** Other fields (of any role) whose boundary lies within `km` of this one's. */
async function neighborFieldIds(field: FieldDoc, km: number) {
  // $nearSphere measures to the closest point of each indexed polygon; adding the
  // field's own reach approximates the distance between the two boundaries.
  const maxM = (reachKm(field.boundary.coordinates[0]) + km) * 1000;
  const docs = await (await fields())
    .find(
      {
        _id: { $ne: field._id },
        boundary: {
          $nearSphere: { $geometry: field.centroid, $maxDistance: maxM },
        },
      },
      { projection: { _id: 1 } },
    )
    .limit(200)
    .toArray();
  return docs.map((d) => d._id);
}

const finalSince = (since: Date) => ({
  status: "final" as const,
  createdAt: { $gte: since },
});

async function fieldHistory(field: FieldDoc, since: Date, limit: number) {
  return (await diagnoses())
    .find(
      { fieldId: field._id, ...finalSince(since) },
      { projection: { crop: 1, createdAt: 1, result: 1 } },
    )
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();
}

async function neighborProblems(field: FieldDoc, now: Date) {
  const { FIELD_NEIGHBOR_KM: km, FIELD_NEIGHBOR_DAYS: days } = limitsEnv();
  const ids = await neighborFieldIds(field, km);
  const docs = ids.length
    ? await (await diagnoses())
        .find(
          {
            fieldId: { $in: ids },
            ...finalSince(new Date(now.getTime() - days * DAY_MS)),
          },
          { projection: { crop: 1, createdAt: 1, result: 1, fieldId: 1 } },
        )
        .toArray()
    : [];
  return { neighbors: aggregateNeighbors(docs), km, days };
}

/** What stage C receives about the diagnosis's field (SPEC §6.1). */
export async function fieldContext(
  field: FieldDoc,
  now: Date,
): Promise<FieldContext> {
  const since = new Date(now.getTime() - HISTORY_YEARS * 365 * DAY_MS);
  const [history, near] = await Promise.all([
    fieldHistory(field, since, HISTORY_FOR_PROMPT),
    neighborProblems(field, now),
  ]);
  return {
    fieldName: field.name,
    crop: field.crop,
    notes: field.notes,
    history: history.flatMap((d) => {
      const top = d.result?.candidates[0];
      return top
        ? [
            {
              catalogId: top.catalogId,
              name: top.name,
              type: top.type,
              crop: d.crop,
              date: d.createdAt.toISOString(),
            },
          ]
        : [];
    }),
    neighbors: near.neighbors.slice(0, NEIGHBOR_PROBLEMS_FOR_PROMPT),
    neighborKm: near.km,
    neighborDays: near.days,
  };
}

/** The field's profile page: its own data, past diagnoses and neighbors' problems. */
export async function getFieldProfile(
  session: Session,
  id: string,
  now = new Date(),
): Promise<FieldProfile | null> {
  const field = await findOwnField(session, id);
  if (!field) return null;
  const [history, near] = await Promise.all([
    fieldHistory(field, new Date(0), 50),
    neighborProblems(field, now),
  ]);
  return fieldProfileSchema.parse({
    field: toPublicField(field),
    history: history.flatMap((d) => {
      const top = d.result?.candidates[0];
      return top
        ? [
            {
              diagnosisId: d._id.toHexString(),
              name: top.name,
              crop: d.crop,
              date: d.createdAt.toISOString(),
            },
          ]
        : [];
    }),
    neighbors: near.neighbors,
    neighborKm: near.km,
    neighborDays: near.days,
  });
}
