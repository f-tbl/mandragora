import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { z } from "zod";
import { COLORS, ORGANS, SYMPTOM_TYPES } from "@/config/form-options";
import {
  type CatalogEntrySeed,
  catalogEntrySeedSchema,
} from "@/models/catalog";
import { type ProductSeed, productSeedSchema } from "@/models/product";

export type SeedData = { catalog: CatalogEntrySeed[]; products: ProductSeed[] };

/**
 * Reads data/catalog/<crop>/*.json and data/products/*.json. Collects every problem
 * instead of stopping at the first one, so a single run lists all files to fix.
 */
export async function loadSeedData(
  dataDir: string,
): Promise<{ data: SeedData; errors: string[] }> {
  const errors: string[] = [];
  const catalog = await readDir(
    path.join(dataDir, "catalog"),
    catalogEntrySeedSchema,
    errors,
  );
  const products = await readDir(
    path.join(dataDir, "products"),
    productSeedSchema,
    errors,
  );
  const data = { catalog, products };
  errors.push(...crossCheck(data));
  return { data, errors };
}

async function readDir<T extends { slug: string }>(
  dir: string,
  schema: z.ZodType<T>,
  errors: string[],
): Promise<T[]> {
  const files = await listJson(dir);
  const items: T[] = [];
  for (const file of files) {
    const rel = path.relative(process.cwd(), file);
    let raw: unknown;
    try {
      raw = JSON.parse(await readFile(file, "utf8"));
    } catch (err) {
      errors.push(`${rel}: JSON inválido (${(err as Error).message})`);
      continue;
    }
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      for (const issue of parsed.error.issues)
        errors.push(
          `${rel}: ${issue.path.join(".") || "(raíz)"}: ${issue.message}`,
        );
      continue;
    }
    if (path.basename(file, ".json") !== parsed.data.slug)
      errors.push(
        `${rel}: el nombre del archivo tiene que ser "${parsed.data.slug}.json"`,
      );
    items.push(parsed.data);
  }
  return items;
}

async function listJson(dir: string): Promise<string[]> {
  let entries: import("node:fs").Dirent[];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const nested = await Promise.all(
    entries.map((e) => {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) return listJson(full);
      return Promise.resolve(e.name.endsWith(".json") ? [full] : []);
    }),
  );
  return nested.flat().sort();
}

/** References between files: what Zod can't see from a single document. */
export function crossCheck({ catalog, products }: SeedData): string[] {
  const errors: string[] = [];
  const bySlug = new Map<string, CatalogEntrySeed>();
  for (const entry of catalog) {
    if (bySlug.has(entry.slug))
      errors.push(`catálogo: slug duplicado "${entry.slug}"`);
    bySlug.set(entry.slug, entry);
  }

  const allowed = {
    organs: new Set(ORGANS.map((o) => o.value)),
    colors: new Set(COLORS.map((o) => o.value)),
    symptomTypes: new Set(SYMPTOM_TYPES.map((o) => o.value)),
  };
  for (const entry of catalog) {
    for (const field of ["organs", "colors", "symptomTypes"] as const)
      for (const value of entry[field])
        if (!allowed[field].has(value))
          errors.push(
            `catálogo/${entry.slug}: ${field} "${value}" no está en src/config/form-options.ts`,
          );
    for (const other of entry.lookAlikes)
      if (!bySlug.has(other))
        errors.push(`catálogo/${entry.slug}: lookAlike "${other}" no existe`);
  }

  const productSlugs = new Set<string>();
  for (const p of products) {
    if (productSlugs.has(p.slug))
      errors.push(`productos: slug duplicado "${p.slug}"`);
    productSlugs.add(p.slug);
    for (const use of p.uses) {
      const entry = bySlug.get(use.catalogSlug);
      if (!entry)
        errors.push(
          `productos/${p.slug}: catalogSlug "${use.catalogSlug}" no existe`,
        );
      else if (!entry.crops.includes(use.crop))
        errors.push(
          `productos/${p.slug}: "${use.catalogSlug}" no aplica a ${use.crop}`,
        );
    }
  }
  return errors;
}
