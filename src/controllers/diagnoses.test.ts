import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import type { Extraction } from "@/models/diagnosis";
import { catalogEntry, product } from "@/test/fixtures";
import {
  buildCandidates,
  buildManagement,
  groupHistory,
  isOverDailyLimit,
  outcomeUpdate,
  photoCheckRejection,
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

describe("buildCandidates", () => {
  const run = (candidates: ReturnType<typeof candidate>[]) =>
    buildCandidates({
      output: { status: "final", candidates },
      catalog: [roya, mancha],
      allowedCatalogIds: new Set([
        roya._id.toHexString(),
        mancha._id.toHexString(),
      ]),
    });

  it("drops catalog ids it didn't send, dedupes, caps at 3 and clamps confidence", () => {
    const r = run([
      candidate(new ObjectId().toHexString()),
      candidate(roya._id.toHexString(), 140),
      candidate(roya._id.toHexString()),
      candidate(mancha._id.toHexString(), -5),
    ]);
    expect(r?.map((c) => c.catalogId)).toEqual([
      roya._id.toHexString(),
      mancha._id.toHexString(),
    ]);
    expect(r?.map((c) => c.confidence)).toEqual([100, 0]);
    expect(r?.[0].name).toBe("Roya asiática de la soja");
  });

  it("returns null (No identificado) when no candidate is in the catalog", () => {
    expect(run([candidate(new ObjectId().toHexString())])).toBeNull();
  });

  it("drops ids outside the list Claude was given, even if they're in the catalog", () => {
    const r = buildCandidates({
      output: {
        status: "final",
        candidates: [candidate(mancha._id.toHexString())],
      },
      catalog: [roya, mancha],
      allowedCatalogIds: new Set([roya._id.toHexString()]),
    });
    expect(r).toBeNull();
  });
});

describe("buildManagement", () => {
  it("takes dose and name from Mongo and drops unknown or unregistered products", () => {
    const otherUse = product(mancha._id, {
      commercialName: "Solo para mancha",
    });
    const m = buildManagement({
      output: {
        practices: ["Monitorear"],
        products: [
          { productId: fungicide._id.toHexString(), note: "Aplicar al inicio" },
          {
            productId: new ObjectId().toHexString(),
            note: "inventado 999 l/ha",
          },
          { productId: otherUse._id.toHexString(), note: null },
        ],
      },
      crop: "soja",
      entry: roya,
      products: [fungicide, otherUse],
    });
    expect(m.practices).toEqual(["Monitorear"]);
    expect(m.products).toHaveLength(1);
    expect(m.products[0]).toMatchObject({
      commercialName: "Fungicida X",
      dose: "300",
      unit: "ml/ha",
      note: "Aplicar al inicio",
      verificationStatus: "verified",
    });
  });

  it("falls back to the catalog practices and every assigned product without Claude", () => {
    const m = buildManagement({
      output: null,
      crop: "soja",
      entry: roya,
      products: [fungicide],
    });
    expect(m.practices).toEqual(roya.management.practices);
    expect(m.products.map((p) => p.productId)).toEqual([
      fungicide._id.toHexString(),
    ]);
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

describe("outcomeUpdate", () => {
  const rejected = (
    reason: "cultivo_distinto" | "no_es_planta",
    detectedCrop: "maiz" | "soja" | null,
  ) =>
    outcomeUpdate(
      { status: "rejected", reason, message: "m", detectedCrop },
      "soja",
      null,
    );

  it("keeps needs_info pending", () => {
    expect(
      outcomeUpdate(
        {
          status: "needs_info",
          askFields: [],
          questions: [],
          photoRequests: [],
        },
        "soja",
        null,
      ),
    ).toEqual({ status: "pending" });
  });

  it("only offers another crop on a crop mismatch", () => {
    expect(rejected("cultivo_distinto", "maiz").rejection?.detectedCrop).toBe(
      "maiz",
    );
    expect(
      rejected("cultivo_distinto", "soja").rejection?.detectedCrop,
    ).toBeUndefined();
    expect(
      rejected("no_es_planta", "maiz").rejection?.detectedCrop,
    ).toBeUndefined();
  });

  it("turns a final without surviving candidates into No identificado", () => {
    expect(
      outcomeUpdate({ status: "final", candidates: [] }, "soja", null),
    ).toMatchObject({
      status: "rejected",
      rejection: { reason: "no_identificado" },
    });
  });
});

describe("photoCheckRejection", () => {
  const extraction = (
    status: Extraction["photoCheck"]["status"],
    detectedCrop: Extraction["photoCheck"]["detectedCrop"] = null,
  ): Extraction => ({
    photoCheck: { status, detectedCrop, message: "m" },
    findings: [],
    organisms: [],
    notVisible: [],
    summary: "",
  });

  it("ends the diagnosis early only when the photos can't be evaluated", () => {
    expect(photoCheckRejection(extraction("ok"))).toBeNull();
    expect(photoCheckRejection(extraction("sin_fotos"))).toBeNull();
    expect(photoCheckRejection(extraction("no_es_planta", "maiz"))).toEqual({
      status: "rejected",
      reason: "no_es_planta",
      message: "m",
      detectedCrop: null,
    });
    expect(
      photoCheckRejection(extraction("cultivo_distinto", "maiz")),
    ).toMatchObject({ reason: "cultivo_distinto", detectedCrop: "maiz" });
  });
});

describe("groupHistory", () => {
  const field = new ObjectId();
  const gone = new ObjectId();
  const doc = (over: Partial<Parameters<typeof groupHistory>[0][number]>) => ({
    _id: new ObjectId(),
    crop: "soja" as const,
    status: "final" as const,
    createdAt: new Date("2026-11-01"),
    ...over,
  });

  it("groups by field, keeps order, puts Sin campo last and drops coordinates", () => {
    // A real doc carries `location`; a variable skips the excess-property check.
    const located = {
      ...doc({ fieldId: field }),
      location: { type: "Point", coordinates: [-60, -33] },
    };
    const groups = groupHistory(
      [
        doc({ status: "pending" }),
        doc({ fieldId: field, status: "rejected" }),
        doc({ fieldId: gone }),
        located,
      ],
      new Map([[field.toHexString(), "El Bajo"]]),
    );
    expect(groups.map((g) => g.fieldName)).toEqual(["El Bajo", "Sin campo"]);
    expect(groups[0].items.map((i) => i.name)).toEqual([
      "No identificado",
      "Diagnóstico",
    ]);
    expect(groups[1].items).toHaveLength(2);
    expect(JSON.stringify(groups)).not.toContain("coordinates");
  });
});
