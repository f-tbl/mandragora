import { getDb } from "@/lib/db/client";
import type { CatalogEntryDoc } from "./catalog";
import type { DiagnosisDoc } from "./diagnosis";
import type { FieldDoc } from "./field";
import type { ProductDoc } from "./product";

export const catalogEntries = async () =>
  (await getDb()).collection<CatalogEntryDoc>("catalog_entries");

export const products = async () =>
  (await getDb()).collection<ProductDoc>("products");

export const diagnoses = async () =>
  (await getDb()).collection<DiagnosisDoc>("diagnoses");

export const fields = async () =>
  (await getDb()).collection<FieldDoc>("fields");

let indexesReady: Promise<unknown> | undefined;

// Idempotent; called before the first write so a fresh database works without a migration step.
export function ensureIndexes() {
  indexesReady ??= (async () => {
    const d = await diagnoses();
    await Promise.all([
      d.createIndex({ location: "2dsphere" }),
      d.createIndex({ createdAt: -1 }),
      d.createIndex({ crop: 1 }),
      d.createIndex({ fieldId: 1, createdAt: -1 }),
      (await fields()).createIndex({ boundary: "2dsphere" }),
      (await fields()).createIndex({ role: 1 }),
      (await catalogEntries()).createIndex({ slug: 1 }, { unique: true }),
      // Partial: user products have no slug.
      (await products()).createIndex(
        { slug: 1 },
        {
          unique: true,
          partialFilterExpression: { slug: { $type: "string" } },
        },
      ),
    ]);
  })().catch((err) => {
    indexesReady = undefined;
    throw err;
  });
  return indexesReady;
}
