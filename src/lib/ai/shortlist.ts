import type { CatalogEntryDoc } from "@/models/catalog";
import type { DiagnosisForm, Extraction } from "@/models/diagnosis";

// Stage B (SPEC §3.3): a ranking tuned for recall. A missed entry can't be
// diagnosed at all, so it lets extra entries through rather than risk that.
export const SHORTLIST_SIZE = 10;
const LOOKALIKES_FROM = 5;
const CONFIDENCE_WEIGHT = { alta: 1, media: 0.6, baja: 0.3 } as const;
const FORM_WEIGHT = 0.8;
const ORGAN_POINTS = 2;
const SYMPTOM_POINTS = 2;
const COLOR_POINTS = 1;

type Weights = Map<string, number>;
const bump = (m: Weights, key: string, w: number) =>
  m.set(key, Math.max(m.get(key) ?? 0, w));

export function featureWeights(extraction: Extraction, forms: DiagnosisForm[]) {
  const organs: Weights = new Map();
  const symptoms: Weights = new Map();
  const colors: Weights = new Map();
  for (const f of extraction.findings) {
    const w = CONFIDENCE_WEIGHT[f.confidence];
    bump(organs, f.organ, w);
    bump(symptoms, f.symptomType, w);
    for (const c of f.colors) bump(colors, c, w);
  }
  for (const form of forms) {
    for (const o of form.organs) bump(organs, o, FORM_WEIGHT);
    for (const s of form.symptomTypes) bump(symptoms, s, FORM_WEIGHT);
    for (const c of form.colors) bump(colors, c, FORM_WEIGHT);
  }
  return { organs, symptoms, colors };
}

export function scoreEntry(
  e: CatalogEntryDoc,
  w: ReturnType<typeof featureWeights>,
) {
  const sum = (vals: string[], m: Weights, points: number) =>
    vals.reduce((s, v) => s + (m.get(v) ?? 0) * points, 0);
  return (
    sum(e.organs, w.organs, ORGAN_POINTS) +
    sum(e.symptomTypes, w.symptoms, SYMPTOM_POINTS) +
    sum(e.colors, w.colors, COLOR_POINTS)
  );
}

/**
 * Top entries by score, plus the look-alikes of the best ones, plus the previous
 * round's shortlist, plus the field's risk problems (SPEC §6.1) that match
 * something observed. `entries` are the crop's reviewed entries (catalogForCrop);
 * ids come back in that same order so the ranking doesn't bias the model.
 */
export function buildShortlist(args: {
  entries: CatalogEntryDoc[];
  extraction: Extraction;
  forms: DiagnosisForm[];
  previous: string[];
  /** Catalog ids seen in this field or its neighbors. They don't add score. */
  risk?: string[];
}): { ids: string[]; scope: "shortlist" | "full" } {
  const all = args.entries.map((e) => e._id.toHexString());
  if (args.entries.length <= SHORTLIST_SIZE) return { ids: all, scope: "full" };

  const w = featureWeights(args.extraction, args.forms);
  const ranked = args.entries
    .map((e) => ({ e, score: scoreEntry(e, w) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.e.slug.localeCompare(b.e.slug))
    .map((r) => r.e);
  if (!ranked.length) return { ids: all, scope: "full" };

  const idBySlug = new Map(
    args.entries.map((e) => [e.slug, e._id.toHexString()]),
  );
  const top = ranked.slice(0, SHORTLIST_SIZE);
  // A risk problem past the top 10 still reaches Claude, as long as it matches
  // something observed: risk widens the list, it never ranks.
  const risk = new Set(args.risk ?? []);
  const picked = new Set([
    ...ranked
      .filter((e) => risk.has(e._id.toHexString()))
      .map((e) => e._id.toHexString()),
    ...top.map((e) => e._id.toHexString()),
    ...top
      .slice(0, LOOKALIKES_FROM)
      .flatMap((e) => e.lookAlikes.flatMap((s) => idBySlug.get(s) ?? [])),
    ...args.previous,
  ]);
  const ids = all.filter((id) => picked.has(id));
  return ids.length === all.length
    ? { ids, scope: "full" }
    : { ids, scope: "shortlist" };
}
