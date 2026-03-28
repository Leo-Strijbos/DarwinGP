import { vec2, type Vec2 } from "@/lib/math/vec2";

function orient(a: Vec2, b: Vec2, c: Vec2): number {
  const v = vec2.cross(vec2.sub(b, a), vec2.sub(c, a));
  if (Math.abs(v) < 1e-10) return 0;
  return v > 0 ? 1 : 2;
}

function onSegment(a: Vec2, b: Vec2, p: Vec2): boolean {
  const eps = 1e-8;
  return (
    p.x <= Math.max(a.x, b.x) + eps &&
    p.x + eps >= Math.min(a.x, b.x) &&
    p.y <= Math.max(a.y, b.y) + eps &&
    p.y + eps >= Math.min(a.y, b.y)
  );
}

/** True if closed 2D segments ab and cd intersect at a point not only shared as endpoints (unless overlapping). */
export function segmentsIntersect(a1: Vec2, a2: Vec2, b1: Vec2, b2: Vec2): boolean {
  const o1 = orient(a1, a2, b1);
  const o2 = orient(a1, a2, b2);
  const o3 = orient(b1, b2, a1);
  const o4 = orient(b1, b2, a2);

  if (o1 !== o2 && o3 !== o4) return true;

  if (o1 === 0 && onSegment(a1, a2, b1)) return true;
  if (o2 === 0 && onSegment(a1, a2, b2)) return true;
  if (o3 === 0 && onSegment(b1, b2, a1)) return true;
  if (o4 === 0 && onSegment(b1, b2, a2)) return true;

  return false;
}

/**
 * Any non-adjacent edge pair of a closed polyline intersects.
 * For indices i < j, skip consecutive polygon edges and the wrap pair (0→1) with (n-1→0).
 */
export function closedPolylineSelfIntersects(poly: Vec2[]): boolean {
  const n = poly.length;
  if (n < 4) return false;

  for (let i = 0; i < n; i++) {
    const a1 = poly[i]!;
    const a2 = poly[(i + 1) % n]!;
    for (let j = i + 1; j < n; j++) {
      if (j === i + 1) continue;
      if (i === 0 && j === n - 1) continue;
      const b1 = poly[j]!;
      const b2 = poly[(j + 1) % n]!;
      if (segmentsIntersect(a1, a2, b1, b2)) return true;
    }
  }
  return false;
}
