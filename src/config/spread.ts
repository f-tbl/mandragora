// How far each problem travels between fields (SPEC §6.1). Each catalog entry has
// a level; a neighbor's case counts as risk only if that neighbor lies within the
// level's distance. Values are a starting point for the agronomist to review.

export const SPREAD_LEVELS = ["ninguna", "corta", "media", "larga"] as const;
export type SpreadLevel = (typeof SPREAD_LEVELS)[number];

export const SPREAD: Record<SpreadLevel, { km: number; label: string }> = {
  // Nutrient deficiencies, residual herbicides, soil- and seed-borne problems.
  ninguna: { km: 0, label: "no se dispersa entre campos" },
  // Rain splash and stubble, bacteria, mites, insects that barely move.
  corta: { km: 1, label: "dispersión corta" },
  // Flying insects, aphids, airborne conidia (powdery mildews, Botrytis).
  media: { km: 5, label: "dispersión media" },
  // Rusts (spores travel hundreds of km), leafhoppers and other migrating vectors, locusts.
  larga: { km: 30, label: "dispersión larga" },
};

/** The search radius around a field: the widest level. */
export const MAX_SPREAD_KM = Math.max(
  ...Object.values(SPREAD).map((s) => s.km),
);

/** Entries saved before `spread` existed: guess from the type. */
export function spreadKmOf(entry: { spread?: SpreadLevel; type: string }) {
  const level =
    entry.spread ??
    (["carencia", "fitotoxicidad", "abiotico"].includes(entry.type)
      ? "ninguna"
      : "corta");
  return SPREAD[level].km;
}

/**
 * A neighbor's problem diagnosed within these days is an active alert on /riesgo
 * (SPEC §6.3); older cases still count as risk for the diagnosis, up to
 * FIELD_NEIGHBOR_DAYS.
 */
export const ALERT_ACTIVE_DAYS = 30;
