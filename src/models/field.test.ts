import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import { fieldGeometry } from "@/controllers/fields";
import type { LngLat } from "@/lib/geo/polygon";
import { type FieldDoc, fieldInputSchema, toPublicField } from "./field";

const square: LngLat[] = [
  [-60.57, -33.9],
  [-60.56, -33.9],
  [-60.56, -33.89],
  [-60.57, -33.89],
];

describe("fieldInputSchema", () => {
  it("accepts a closed ring and stores it open", () => {
    const r = fieldInputSchema.safeParse({
      name: " Lote 4 ",
      boundary: [...square, square[0]],
    });
    expect(r.success && r.data.boundary).toEqual(square);
    expect(r.success && r.data.name).toBe("Lote 4");
  });

  it("rejects fewer than 3 points, a bow tie and a missing name", () => {
    const issue = (input: unknown) =>
      fieldInputSchema.safeParse(input).error?.issues[0]?.message;
    expect(issue({ name: "A", boundary: square.slice(0, 2) })).toMatch(
      /al menos 3/,
    );
    expect(
      issue({
        name: "A",
        boundary: [square[0], square[2], square[1], square[3]],
      }),
    ).toMatch(/cruzarse/);
    expect(issue({ name: "", boundary: square })).toMatch(/nombre/);
  });
});

describe("toPublicField", () => {
  it("only exposes the field's own data, without role or centroid", () => {
    const doc: FieldDoc = {
      _id: new ObjectId(),
      role: "user",
      name: "Lote 4",
      ...fieldGeometry(square),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const pub = toPublicField(doc);
    const defined = Object.entries(pub).flatMap(([k, v]) =>
      v === undefined ? [] : [k],
    );
    expect(defined.sort()).toEqual(["areaHa", "boundary", "id", "name"]);
    expect(pub.boundary).toEqual(square);
  });
});
