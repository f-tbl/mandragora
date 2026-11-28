import { describe, expect, it } from "vitest";
import {
  areaHa,
  boundaryDistanceKm,
  centroid,
  closeRing,
  distanceKm,
  type LngLat,
  openRing,
  selfIntersects,
} from "./polygon";

// ~1 km × ~1 km near Pergamino: 0.009° of latitude ≈ 1 km, longitude scaled by cos(lat).
const lat = -33.9;
const dLng = 0.009 / Math.cos((lat * Math.PI) / 180);
const square: LngLat[] = [
  [-60.57, lat],
  [-60.57 + dLng, lat],
  [-60.57 + dLng, lat + 0.009],
  [-60.57, lat + 0.009],
];

describe("polygon", () => {
  it("measures area in hectares, regardless of winding or closing point", () => {
    expect(areaHa(square)).toBeGreaterThan(99);
    expect(areaHa(square)).toBeLessThan(101);
    expect(areaHa([...square].reverse())).toBeCloseTo(areaHa(square), 6);
    expect(areaHa(closeRing(square))).toBeCloseTo(areaHa(square), 6);
  });

  it("finds the centroid", () => {
    const [x, y] = centroid(square);
    expect(x).toBeCloseTo(-60.57 + dLng / 2, 6);
    expect(y).toBeCloseTo(lat + 0.0045, 6);
  });

  it("opens and closes rings, dropping repeated points", () => {
    const closed = closeRing(square);
    expect(closed).toHaveLength(5);
    expect(closed[0]).toEqual(closed[4]);
    expect(
      openRing([square[0], square[0], ...square.slice(1), square[0]]),
    ).toEqual(square);
  });

  it("detects a bow tie but accepts a simple polygon", () => {
    expect(selfIntersects(square)).toBe(false);
    expect(selfIntersects([square[0], square[2], square[1], square[3]])).toBe(
      true,
    );
  });

  it("measures distances in km", () => {
    expect(distanceKm(square[0], square[3])).toBeCloseTo(1, 1);
  });
});

describe("boundaryDistanceKm", () => {
  const shift = (ring: LngLat[], dx: number): LngLat[] =>
    ring.map(([x, y]) => [x + dx, y]);

  it("measures edge to edge, not centroid to centroid", () => {
    // Same 1 km square, 3 km to the east: 2 km between the facing edges.
    const east = shift(square, 3 * dLng);
    expect(boundaryDistanceKm(square, east)).toBeCloseTo(2, 1);
    expect(boundaryDistanceKm(east, square)).toBeCloseTo(2, 1);
  });

  it("is 0 when fields touch, overlap or one contains the other", () => {
    expect(boundaryDistanceKm(square, shift(square, dLng))).toBe(0);
    expect(boundaryDistanceKm(square, shift(square, dLng / 2))).toBe(0);
    const inner: LngLat[] = square.map(([x, y]) => [
      -60.57 + dLng / 2 + (x + 60.57 - dLng / 2) / 4,
      lat + 0.0045 + (y - lat - 0.0045) / 4,
    ]);
    expect(boundaryDistanceKm(square, inner)).toBe(0);
  });
});
