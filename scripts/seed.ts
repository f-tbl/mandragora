// bun run seed: loads data/ into Mongo. Bun reads .env on its own.
// --check only validates data/ and doesn't connect to Mongo.
import path from "node:path";
import { seedDatabase } from "@/controllers/seed";
import { closeDb } from "@/lib/db/client";
import { limitsEnv } from "@/lib/env";
import { loadSeedData } from "@/lib/seed/load";

const checkOnly = process.argv.includes("--check");
const { data, errors } = await loadSeedData(path.join(process.cwd(), "data"));

if (errors.length > 0) {
  console.error(`data/ tiene ${errors.length} error(es):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(
  `data/ válido: ${data.catalog.length} entradas de catálogo, ${data.products.length} productos.`,
);
if (checkOnly) process.exit(0);

try {
  const r = await seedDatabase(data, {
    ttlDays: limitsEnv().PRODUCT_VERIFICATION_TTL_DAYS,
  });
  const list = (xs: string[]) => (xs.length ? ` (${xs.join(", ")})` : "");
  console.log(
    `Catálogo: ${r.catalog.inserted.length} nuevas${list(r.catalog.inserted)}`,
  );
  console.log(
    `          ${r.catalog.updated.length} actualizadas (sin aprobar)${list(r.catalog.updated)}`,
  );
  console.log(
    `          ${r.catalog.skippedReviewed.length} sin tocar (ya aprobadas)${list(r.catalog.skippedReviewed)}`,
  );
  console.log(
    `Productos: ${r.products.inserted.length} nuevos${list(r.products.inserted)}`,
  );
  console.log(
    `           ${r.products.skippedExisting.length} sin tocar (ya existían)${list(r.products.skippedExisting)}`,
  );
  if (r.catalog.inserted.length > 0)
    console.log(
      "Las entradas nuevas no se usan hasta que el agrónomo las apruebe en /admin/catalog.",
    );
} finally {
  await closeDb();
}
