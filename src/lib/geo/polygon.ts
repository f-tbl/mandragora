// Geometry for field boundaries (SPEC §6.1). Fields are a few km across at most,
// so an equirectangular projection around the polygon is accurate enough for
// area and centroid, and avoids a GIS dependency.

/** GeoJSON order: [longitude, latitude]. */
export type LngLat = [number, number];

export const MAX_VERTICES = 200;
export const MAX_FIELD_HA = 100_000;
const EARTH_RADIUS_M = 6_371_008.8;
const RAD = Math.PI / 180;

const samePoint = (a: LngLat, b: LngLat) => a[0] === b[0] && a[1] === b[1];

/** Ring without the closing point (and without consecutive duplicates). */
export function openRing(points: LngLat[]): LngLat[] {
  const out = points.filter((p, i) => i === 0 || !samePoint(p, points[i - 1]));
  if (out.length > 1 && samePoint(out[0], out[out.length - 1])) out.pop();
  return out;
}

/** GeoJSON rings repeat the first point at the end. */
export const closeRing = (ring: LngLat[]): LngLat[] => [
  ...openRing(ring),
  openRing(ring)[0],
];

function projector(ring: LngLat[]) {
  const lat0 = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  const lng0 = ring.reduce((s, p) => s + p[0], 0) / ring.length;
  const kx = EARTH_RADIUS_M * RAD * Math.cos(lat0 * RAD);
  const ky = EARTH_RADIUS_M * RAD;
  return {
    to: (p: LngLat): [number, number] => [
      (p[0] - lng0) * kx,
      (p[1] - lat0) * ky,
    ],
    from: (x: number, y: number): LngLat => [x / kx + lng0, y / ky + lat0],
  };
}

/** Signed area (m²) and centroid of an open ring. */
function shoelace(ring: LngLat[]) {
  const proj = projector(ring);
  const xy = ring.map(proj.to);
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < xy.length; i++) {
    const [x1, y1] = xy[i];
    const [x2, y2] = xy[(i + 1) % xy.length];
    const cross = x1 * y2 - x2 * y1;
    a += cross;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }
  a /= 2;
  return {
    area: a,
    centroid: a ? proj.from(cx / (6 * a), cy / (6 * a)) : ring[0],
  };
}

export const areaHa = (ring: LngLat[]) =>
  Math.abs(shoelace(openRing(ring)).area) / 10_000;

export const centroid = (ring: LngLat[]): LngLat =>
  shoelace(openRing(ring)).centroid;

function segmentsCross(a: LngLat, b: LngLat, c: LngLat, d: LngLat) {
  const orient = (p: LngLat, q: LngLat, r: LngLat) =>
    Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  const onSegment = (p: LngLat, q: LngLat, r: LngLat) =>
    Math.min(p[0], r[0]) <= q[0] &&
    q[0] <= Math.max(p[0], r[0]) &&
    Math.min(p[1], r[1]) <= q[1] &&
    q[1] <= Math.max(p[1], r[1]);
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  if (o1 !== o2 && o3 !== o4) return true;
  return (
    (o1 === 0 && onSegment(a, c, b)) ||
    (o2 === 0 && onSegment(a, d, b)) ||
    (o3 === 0 && onSegment(c, a, d)) ||
    (o4 === 0 && onSegment(c, b, d))
  );
}

/** True if two non-adjacent edges touch (MongoDB rejects such polygons). */
export function selfIntersects(points: LngLat[]): boolean {
  const ring = openRing(points);
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const adjacent = j === i + 1 || (i === 0 && j === n - 1);
      if (adjacent) continue;
      if (segmentsCross(ring[i], ring[(i + 1) % n], ring[j], ring[(j + 1) % n]))
        return true;
    }
  }
  return false;
}

/** Great-circle distance in km. */
export function distanceKm(a: LngLat, b: LngLat): number {
  const dLat = (b[1] - a[1]) * RAD;
  const dLng = (b[0] - a[0]) * RAD;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dLng / 2) ** 2;
  return (2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h))) / 1000;
}

/** Farthest vertex from the centroid: how far the field reaches. */
export const reachKm = (ring: LngLat[]) => {
  const c = centroid(ring);
  return Math.max(...openRing(ring).map((p) => distanceKm(c, p)));
};

/** Ray casting on projected coordinates. */
function insideRing(p: [number, number], ring: [number, number][]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (
      yi > p[1] !== yj > p[1] &&
      p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi
    )
      inside = !inside;
  }
  return inside;
}

function pointSegmentM(
  p: [number, number],
  a: [number, number],
  b: [number, number],
) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2
    ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2))
    : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/**
 * Shortest distance in km between two field boundaries: 0 if they touch,
 * overlap or one contains the other. Fields are close, so one shared projection
 * is accurate enough.
 */
export function boundaryDistanceKm(a: LngLat[], b: LngLat[]): number {
  const ra = openRing(a);
  const rb = openRing(b);
  const proj = projector([...ra, ...rb]);
  const pa = ra.map(proj.to);
  const pb = rb.map(proj.to);
  if (pa.some((p) => insideRing(p, pb)) || pb.some((p) => insideRing(p, pa)))
    return 0;
  for (let i = 0; i < ra.length; i++)
    for (let j = 0; j < rb.length; j++)
      if (
        segmentsCross(
          ra[i],
          ra[(i + 1) % ra.length],
          rb[j],
          rb[(j + 1) % rb.length],
        )
      )
        return 0;
  let min = Number.POSITIVE_INFINITY;
  const edges = (ring: [number, number][]) =>
    ring.map((p, i) => [p, ring[(i + 1) % ring.length]] as const);
  for (const p of pa)
    for (const [s, e] of edges(pb)) min = Math.min(min, pointSegmentM(p, s, e));
  for (const p of pb)
    for (const [s, e] of edges(pa)) min = Math.min(min, pointSegmentM(p, s, e));
  return min / 1000;
}
