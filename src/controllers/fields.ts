import { ObjectId } from "mongodb";
import { MAX_SPREAD_KM, spreadKmOf } from "@/config/spread";
import { limitsEnv } from "@/lib/env";
import {
  areaHa,
  boundaryDistanceKm,
  centroid,
  closeRing,
  reachKm,
} from "@/lib/geo/polygon";
import type { Session } from "@/models/auth";
import {
  catalogEntries,
  diagnoses,
  ensureIndexes,
  fields,
} from "@/models/collections";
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
 * Groups the neighbors' final diagnoses by their top candidate, keeping a case
 * only if its field lies within that problem's spread distance (SPEC §6.1). Only
 * names, counts, dates and the radius come out: no coordinates, distances, field
 * names or ids, since neighboring fields may belong to someone else.
 */
export function aggregateNeighbors(
  docs: NeighborDiagnosis[],
  distanceKmByField: Map<string, number>,
  radiusKm: (catalogId: string, type: string) => number,
): FieldContext["neighbors"] {
  const byProblem = new Map<
    string,
    FieldContext["neighbors"][number] & { fieldIds: Set<string> }
  >();
  for (const d of docs) {
    const top = d.result?.candidates[0];
    const distance =
      d.fieldId && distanceKmByField.get(d.fieldId.toHexString());
    if (!top || !d.fieldId || distance === undefined) continue;
    const radius = radiusKm(top.catalogId, top.type);
    if (distance > radius) continue;
    const date = d.createdAt.toISOString();
    const item = byProblem.get(top.catalogId) ?? {
      catalogId: top.catalogId,
      name: top.name,
      type: top.type,
      crops: [],
      cases: 0,
      fields: 0,
      lastDate: date,
      radiusKm: radius,
      fieldIds: new Set<string>(),
    };
    item.cases += 1;
    item.fieldIds.add(d.fieldId.toHexString());
    item.fields = item.fieldIds.size;
    if (!item.crops.includes(d.crop)) item.crops.push(d.crop);
    if (date > item.lastDate) item.lastDate = date;
    byProblem.set(top.catalogId, item);
  }
  return [...byProblem.values()]
    .sort((a, b) => b.cases - a.cases || b.lastDate.localeCompare(a.lastDate))
    .map(({ fieldIds: _, ...rest }) => rest);
}

/**
 * Other fields (of any role) within the widest spread distance, with the
 * boundary-to-boundary distance in km. Stays on the server.
 */
async function neighborFields(field: FieldDoc): Promise<Map<string, number>> {
  const ring = field.boundary.coordinates[0];
  // $nearSphere measures from the centroid to the closest point of each polygon;
  // adding the field's own reach makes sure no candidate is missed.
  const maxM = (reachKm(ring) + MAX_SPREAD_KM) * 1000;
  const docs = await (await fields())
    .find(
      {
        _id: { $ne: field._id },
        boundary: {
          $nearSphere: { $geometry: field.centroid, $maxDistance: maxM },
        },
      },
      { projection: { boundary: 1 } },
    )
    .limit(500)
    .toArray();
  const out = new Map<string, number>();
  for (const d of docs) {
    const km = boundaryDistanceKm(ring, d.boundary.coordinates[0]);
    if (km <= MAX_SPREAD_KM) out.set(d._id.toHexString(), km);
  }
  return out;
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

/** Each problem's spread distance, from the catalog (SPEC §6.1). */
async function spreadRadii(docs: NeighborDiagnosis[]) {
  const ids = [
    ...new Set(docs.flatMap((d) => d.result?.candidates[0]?.catalogId ?? [])),
  ].filter(ObjectId.isValid);
  const entries = ids.length
    ? await (await catalogEntries())
        .find(
          { _id: { $in: ids.map((id) => new ObjectId(id)) } },
          { projection: { spread: 1, type: 1 } },
        )
        .toArray()
    : [];
  const byId = new Map(entries.map((e) => [e._id.toHexString(), e]));
  // An entry deleted from the catalog falls back to its type.
  return (catalogId: string, type: string) =>
    spreadKmOf(byId.get(catalogId) ?? { type });
}

export async function neighborProblems(field: FieldDoc, now: Date) {
  const { FIELD_NEIGHBOR_DAYS: days } = limitsEnv();
  const distances = await neighborFields(field);
  const docs = distances.size
    ? await (await diagnoses())
        .find(
          {
            fieldId: {
              $in: [...distances.keys()].map((id) => new ObjectId(id)),
            },
            ...finalSince(new Date(now.getTime() - days * DAY_MS)),
          },
          { projection: { crop: 1, createdAt: 1, result: 1, fieldId: 1 } },
        )
        .toArray()
    : [];
  const radius = await spreadRadii(docs);
  return { neighbors: aggregateNeighbors(docs, distances, radius), days };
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
    neighborDays: near.days,
  });
}
