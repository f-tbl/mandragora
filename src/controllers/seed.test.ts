import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import type { CatalogEntrySeed } from "@/models/catalog";
import type { ProductSeed } from "@/models/product";
import {
  isLocalMongoUri,
  LOCAL_APPROVER,
  planCatalog,
  productSeedToDoc,
} from "./seed";

describe("isLocalMongoUri", () => {
  it("accepts only local hosts", () => {
    expect(isLocalMongoUri("mongodb://localhost:27017/mandragora")).toBe(true);
    expect(isLocalMongoUri("mongodb://127.0.0.1/mandragora")).toBe(true);
    expect(isLocalMongoUri("mongodb://u:p@localhost:27017/m")).toBe(true);
    expect(
      isLocalMongoUri("mongodb+srv://u:p@cluster0.abc.mongodb.net/m"),
    ).toBe(false);
    expect(isLocalMongoUri("mongodb://localhost.evil.com/m")).toBe(false);
    expect(isLocalMongoUri("mongodb://localhost,db.example.com/m")).toBe(false);
  });
});

const entry = (slug: string) => ({ slug }) as CatalogEntrySeed;

describe("planCatalog", () => {
  it("never touches approved entries, updates unapproved and inserts new ones", () => {
    const plan = planCatalog(
      [entry("aprobada"), entry("borrador"), entry("nueva")],
      [
        { slug: "aprobada", reviewed: true },
        { slug: "borrador", reviewed: false },
      ],
    );
    expect(plan.skip).toEqual(["aprobada"]);
    expect(plan.update.map((s) => s.slug)).toEqual(["borrador"]);
    expect(plan.insert.map((s) => s.slug)).toEqual(["nueva"]);
  });

  it("treats an --approve-local approval as updatable, but not the agronomist's", () => {
    const plan = planCatalog(
      [entry("local"), entry("agronomo")],
      [
        { slug: "local", reviewed: true, reviewedBy: LOCAL_APPROVER },
        { slug: "agronomo", reviewed: true, reviewedBy: "admin" },
      ],
    );
    expect(plan.update.map((s) => s.slug)).toEqual(["local"]);
    expect(plan.skip).toEqual(["agronomo"]);
  });
});

describe("productSeedToDoc", () => {
  const seed: ProductSeed = {
    slug: "fungicida-x",
    origin: "internal",
    commercialName: "Fungicida X",
    activeIngredients: ["azoxistrobina 20%"],
    uses: [
      {
        crop: "soja",
        catalogSlug: "roya-asiatica-soja",
        dose: "300",
        unit: "ml/ha",
      },
    ],
    verification: {
      status: "verified",
      sources: [{ url: "https://casafe.org/x", excerpt: "300 ml/ha" }],
      checkedAt: "2026-11-01",
    },
  };

  it("resolves catalog slugs to ids and computes expiresAt from the TTL", () => {
    const id = new ObjectId();
    const doc = productSeedToDoc(
      seed,
      new Map([["roya-asiatica-soja", id]]),
      90,
      new Date(),
    );
    expect(doc.uses[0]).toEqual({
      crop: "soja",
      catalogId: id,
      dose: "300",
      unit: "ml/ha",
    });
    expect(doc.verification.checkedAt?.toISOString()).toBe(
      "2026-11-01T00:00:00.000Z",
    );
    expect(doc.verification.expiresAt?.toISOString()).toBe(
      "2027-01-30T00:00:00.000Z",
    );
    expect(doc).not.toHaveProperty("senasaRegistration");
  });

  it("fails instead of writing a use without a catalog id", () => {
    expect(() => productSeedToDoc(seed, new Map(), 90, new Date())).toThrow();
  });
});
