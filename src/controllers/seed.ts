import type { ObjectId } from "mongodb";
import type { SeedData } from "@/lib/seed/load";
import type { CatalogEntrySeed } from "@/models/catalog";
import { catalogEntries, ensureIndexes, products } from "@/models/collections";
import type { ProductDoc, ProductSeed } from "@/models/product";

const DAY_MS = 24 * 60 * 60 * 1000;

export type SeedReport = {
  catalog: { inserted: string[]; updated: string[]; skippedReviewed: string[] };
  products: { inserted: string[]; skippedExisting: string[] };
};

export const LOCAL_APPROVER = "seed --approve-local";

/** An approval made by --approve-local is not a person's: the JSON may still update it. */
const approvedByPerson = (e: { reviewed: boolean; reviewedBy?: string }) =>
  e.reviewed && e.reviewedBy !== LOCAL_APPROVER;

/**
 * Entries the agronomist already approved are never overwritten (AGENTS: data/ is
 * only a seed). Unapproved ones follow the JSON, and new ones start unapproved.
 */
export function planCatalog(
  seeds: CatalogEntrySeed[],
  existing: { slug: string; reviewed: boolean; reviewedBy?: string }[],
) {
  const state = new Map(existing.map((e) => [e.slug, approvedByPerson(e)]));
  const plan = {
    insert: [] as CatalogEntrySeed[],
    update: [] as CatalogEntrySeed[],
    skip: [] as string[],
  };
  for (const seed of seeds) {
    const reviewed = state.get(seed.slug);
    if (reviewed === undefined) plan.insert.push(seed);
    else if (reviewed) plan.skip.push(seed.slug);
    else plan.update.push(seed);
  }
  return plan;
}

export function productSeedToDoc(
  seed: ProductSeed,
  catalogIds: Map<string, ObjectId>,
  ttlDays: number,
  now: Date,
): Omit<ProductDoc, "_id"> {
  const checkedAt = new Date(`${seed.verification.checkedAt}T00:00:00Z`);
  return {
    slug: seed.slug,
    origin: "internal",
    commercialName: seed.commercialName,
    activeIngredients: seed.activeIngredients,
    ...(seed.senasaRegistration && {
      senasaRegistration: seed.senasaRegistration,
    }),
    uses: seed.uses.map(({ catalogSlug, ...use }) => {
      const catalogId = catalogIds.get(catalogSlug);
      // crossCheck already guarantees the slug exists in data/.
      if (!catalogId) throw new Error(`catalogSlug sin id: ${catalogSlug}`);
      return { ...use, catalogId };
    }),
    verification: {
      status: seed.verification.status,
      sources: seed.verification.sources,
      checkedAt,
      expiresAt: new Date(checkedAt.getTime() + ttlDays * DAY_MS),
    },
    createdAt: now,
  };
}

/**
 * --approve-local marks seeded entries as reviewed so diagnoses can be tried before
 * the admin panel exists. Only against a local database: in Atlas the agronomist approves.
 */
export function isLocalMongoUri(uri: string): boolean {
  const match = uri.match(/^mongodb:\/\/(?:[^@/]*@)?([^/?]+)/);
  if (!match) return false;
  return match[1]
    .split(",")
    .every((host) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host));
}

export async function seedDatabase(
  data: SeedData,
  opts: { ttlDays: number; now?: Date; approveLocal?: boolean },
): Promise<SeedReport> {
  const now = opts.now ?? new Date();
  const approval = opts.approveLocal
    ? { reviewed: true, reviewedBy: LOCAL_APPROVER }
    : { reviewed: false };
  await ensureIndexes();
  const catalogCol = await catalogEntries();
  const productCol = await products();

  const existing = await catalogCol
    .find({}, { projection: { slug: 1, reviewed: 1, reviewedBy: 1 } })
    .toArray();
  const plan = planCatalog(data.catalog, existing);
  if (plan.insert.length > 0)
    await catalogCol.insertMany(
      plan.insert.map(
        (seed) => ({ ...seed, ...approval, updatedAt: now }) as never,
      ),
    );
  for (const seed of plan.update)
    await catalogCol.updateOne(
      // Repeated in the filter so an approval made meanwhile is not overwritten.
      {
        slug: seed.slug,
        $or: [{ reviewed: false }, { reviewedBy: LOCAL_APPROVER }],
      },
      opts.approveLocal
        ? { $set: { ...seed, ...approval, updatedAt: now } }
        : {
            $set: { ...seed, reviewed: false, updatedAt: now },
            $unset: { reviewedBy: "" },
          },
    );

  const ids = new Map(
    (await catalogCol.find({}, { projection: { slug: 1 } }).toArray()).map(
      (e) => [e.slug, e._id],
    ),
  );
  // Existing products are left alone: the admin may have re-verified or edited them.
  const report: SeedReport["products"] = { inserted: [], skippedExisting: [] };
  for (const seed of data.products) {
    const doc = productSeedToDoc(seed, ids, opts.ttlDays, now);
    const res = await productCol.updateOne(
      { slug: seed.slug },
      { $setOnInsert: doc },
      { upsert: true },
    );
    (res.upsertedCount > 0 ? report.inserted : report.skippedExisting).push(
      seed.slug,
    );
  }

  return {
    catalog: {
      inserted: plan.insert.map((s) => s.slug),
      updated: plan.update.map((s) => s.slug),
      skippedReviewed: plan.skip,
    },
    products: report,
  };
}
