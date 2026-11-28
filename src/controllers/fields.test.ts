import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import { SPREAD, spreadKmOf } from "@/config/spread";
import type { DiagnosisResult } from "@/models/diagnosis";
import { aggregateNeighbors } from "./fields";

const chicharrita = new ObjectId().toHexString();
const roya = new ObjectId().toHexString();
const carencia = new ObjectId().toHexString();

const result = (catalogId: string, name: string, type: string) =>
  ({
    candidates: [
      {
        catalogId,
        name,
        type,
        confidence: 80,
        matchReasons: [],
        differentiators: "",
        simple: "",
        technical: "",
      },
    ],
    management: { practices: [], products: [] },
  }) satisfies DiagnosisResult;

describe("aggregateNeighbors", () => {
  const near = new ObjectId(); // 0.5 km away
  const mid = new ObjectId(); // 4 km away
  const far = new ObjectId(); // 20 km away
  const distances = new Map([
    [near.toHexString(), 0.5],
    [mid.toHexString(), 4],
    [far.toHexString(), 20],
  ]);
  const radii: Record<string, number> = {
    [chicharrita]: SPREAD.larga.km,
    [roya]: SPREAD.media.km,
    [carencia]: SPREAD.ninguna.km,
  };
  const radius = (id: string) => radii[id];
  const diag = (
    fieldId: ObjectId,
    catalogId: string,
    name: string,
    date: string,
  ) => ({
    crop: "maiz" as const,
    createdAt: new Date(date),
    fieldId,
    result: result(catalogId, name, "plaga"),
  });
  const docs = [
    diag(near, chicharrita, "Chicharrita", "2026-10-01"),
    diag(mid, chicharrita, "Chicharrita", "2026-11-10"),
    diag(far, chicharrita, "Chicharrita", "2026-11-12"),
    diag(mid, roya, "Roya", "2026-03-01"),
    diag(far, roya, "Roya", "2026-03-05"), // past 5 km: doesn't count
    diag(near, carencia, "Carencia de N", "2026-03-01"), // never spreads
    { crop: "soja" as const, createdAt: new Date("2026-03-02"), fieldId: near },
  ];

  it("keeps each case only within its problem's spread distance", () => {
    expect(aggregateNeighbors(docs, distances, radius)).toEqual([
      {
        catalogId: chicharrita,
        name: "Chicharrita",
        type: "plaga",
        crops: ["maiz"],
        cases: 3,
        fields: 3,
        lastDate: "2026-11-12T00:00:00.000Z",
        radiusKm: SPREAD.larga.km,
      },
      {
        catalogId: roya,
        name: "Roya",
        type: "plaga",
        crops: ["maiz"],
        cases: 1,
        fields: 1,
        lastDate: "2026-03-01T00:00:00.000Z",
        radiusKm: SPREAD.media.km,
      },
    ]);
  });

  it("never exposes which fields they were or how far (they may belong to someone else)", () => {
    const out = JSON.stringify(aggregateNeighbors(docs, distances, radius));
    for (const f of [near, mid, far])
      expect(out).not.toContain(f.toHexString());
    expect(out).not.toMatch(/coordinates|location|distance/);
  });
});

describe("spreadKmOf", () => {
  it("uses the entry's level, or guesses from the type for old entries", () => {
    expect(spreadKmOf({ spread: "larga", type: "enfermedad" })).toBe(
      SPREAD.larga.km,
    );
    expect(spreadKmOf({ type: "carencia" })).toBe(0);
    expect(spreadKmOf({ type: "plaga" })).toBe(SPREAD.corta.km);
  });
});
