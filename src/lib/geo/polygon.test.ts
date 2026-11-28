import { describe, expect, it } from "vitest";
import {
  areaHa,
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
