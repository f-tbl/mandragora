import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import type { FinalOutput } from "@/models/diagnosis";
import { catalogEntry, product } from "@/test/fixtures";
import {
  buildResult,
  isOverDailyLimit,
  startOfDayAR,
  usableProducts,
} from "./diagnoses";

const roya = catalogEntry();
const mancha = catalogEntry({
  slug: "mancha-marron-soja",
  name: "Mancha marrón",
});
const fungicide = product(roya._id);

const candidate = (catalogId: string, confidence = 80) => ({
  catalogId,
  confidence,
  matchReasons: ["pústulas en el envés"],
  differentiators: "—",
  simple: "simple",
  technical: "técnico",
});

function run(output: FinalOutput, productList = [fungicide]) {
  return buildResult({
    output,
    crop: "soja",
    catalog: [roya, mancha],
    allowedCatalogIds: new Set([
      roya._id.toHexString(),
      mancha._id.toHexString(),
    ]),
    products: productList,
    allowedProductIds: new Set(productList.map((p) => p._id.toHexString())),
  });
}

describe("buildResult", () => {
  it("drops catalog ids it didn't send, dedupes, caps at 3 and clamps confidence", () => {
    const invented = new ObjectId().toHexString();
    const r = run({
      status: "final",
      candidates: [
        candidate(invented),
        candidate(roya._id.toHexString(), 140),
        candidate(roya._id.toHexString()),
        candidate(mancha._id.toHexString(), -5),
      ],
      management: { practices: [], products: [] },
    });
    expect(r?.candidates.map((c) => c.catalogId)).toEqual([
      roya._id.toHexString(),
      mancha._id.toHexString(),
    ]);
    expect(r?.candidates.map((c) => c.confidence)).toEqual([100, 0]);
    expect(r?.candidates[0].name).toBe("Roya asiática de la soja");
  });

  it("returns null (No identificado) when no candidate is in the catalog", () => {
    const r = run({
      status: "final",
      candidates: [candidate(new ObjectId().toHexString())],
      management: { practices: [], products: [] },
    });
    expect(r).toBeNull();
  });

  it("takes dose and name from Mongo and drops unknown or unregistered products", () => {
    const otherUse = product(mancha._id, {
      commercialName: "Solo para mancha",
    });
    const r = run(
      {
        status: "final",
        candidates: [candidate(roya._id.toHexString())],
        management: {
          practices: ["Monitorear"],
          products: [
            {
              productId: fungicide._id.toHexString(),
              note: "Aplicar al inicio",
            },
            {
              productId: new ObjectId().toHexString(),
              note: "inventado 999 l/ha",
            },
            { productId: otherUse._id.toHexString(), note: null },
          ],
        },
      },
      [fungicide, otherUse],
    );
    expect(r?.management.products).toHaveLength(1);
    expect(r?.management.products[0]).toMatchObject({
      commercialName: "Fungicida X",
      dose: "300",
      unit: "ml/ha",
      verificationStatus: "verified",
    });
  });
});

describe("usableProducts", () => {
  const now = new Date("2026-11-26T12:00:00Z");
  it("leaves out pending and expired products", () => {
    const ok = product(roya._id);
    const pending = product(roya._id, {
      verification: { status: "pending", sources: [] },
    });
    const expired = product(roya._id, {
      verification: { ...ok.verification, expiresAt: new Date("2026-11-25") },
    });
    const mismatch = product(roya._id, {
      verification: { ...ok.verification, status: "mismatch" },
    });
    expect(usableProducts([ok, pending, expired, mismatch], now)).toEqual([
      ok,
      mismatch,
    ]);
  });
});

describe("daily limit", () => {
  it("starts the day at midnight in Argentina (03:00 UTC)", () => {
    expect(startOfDayAR(new Date("2026-11-26T02:59:00Z")).toISOString()).toBe(
      "2026-11-25T03:00:00.000Z",
    );
    expect(startOfDayAR(new Date("2026-11-26T03:00:00Z")).toISOString()).toBe(
      "2026-11-26T03:00:00.000Z",
    );
  });

  it("blocks once the count reaches the max", () => {
    expect(isOverDailyLimit(99, 100)).toBe(false);
    expect(isOverDailyLimit(100, 100)).toBe(true);
  });
});
