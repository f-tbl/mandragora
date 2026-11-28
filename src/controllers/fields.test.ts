import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import type { DiagnosisResult } from "@/models/diagnosis";
import { aggregateNeighbors } from "./fields";

const chicharrita = new ObjectId().toHexString();
const roya = new ObjectId().toHexString();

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
  const fieldA = new ObjectId();
  const fieldB = new ObjectId();
  const docs = [
    {
      crop: "maiz" as const,
      createdAt: new Date("2026-10-01"),
      fieldId: fieldA,
      result: result(chicharrita, "Chicharrita del maíz", "plaga"),
    },
    {
      crop: "maiz" as const,
      createdAt: new Date("2026-11-10"),
      fieldId: fieldB,
      result: result(chicharrita, "Chicharrita del maíz", "plaga"),
    },
    {
      crop: "maiz" as const,
      createdAt: new Date("2026-11-12"),
      fieldId: fieldB,
      result: result(chicharrita, "Chicharrita del maíz", "plaga"),
    },
    {
      crop: "soja" as const,
      createdAt: new Date("2026-03-01"),
      fieldId: fieldA,
      result: result(roya, "Roya asiática", "enfermedad"),
    },
    {
      crop: "soja" as const,
      createdAt: new Date("2026-03-02"),
      fieldId: fieldA,
    },
  ];

  it("groups by top candidate, most cases first, counting distinct fields", () => {
    expect(aggregateNeighbors(docs)).toEqual([
      {
        catalogId: chicharrita,
        name: "Chicharrita del maíz",
        type: "plaga",
        crops: ["maiz"],
        cases: 3,
        fields: 2,
        lastDate: "2026-11-12T00:00:00.000Z",
      },
      {
        catalogId: roya,
        name: "Roya asiática",
        type: "enfermedad",
        crops: ["soja"],
        cases: 1,
        fields: 1,
        lastDate: "2026-03-01T00:00:00.000Z",
      },
    ]);
  });

  it("never exposes which fields they were (they may belong to someone else)", () => {
    const out = JSON.stringify(aggregateNeighbors(docs));
    expect(out).not.toContain(fieldA.toHexString());
    expect(out).not.toContain(fieldB.toHexString());
    expect(out).not.toMatch(/coordinates|location/);
  });
});
