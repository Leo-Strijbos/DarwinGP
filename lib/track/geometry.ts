import { vec2, type Vec2 } from "@/lib/math/vec2";
import type { Segment, Track } from "@/lib/track/types";

function polylineToSegments(points: Vec2[], closed: boolean): Segment[] {
  const segs: Segment[] = [];
  const n = points.length;
  if (n < 2) return segs;
  for (let i = 0; i < n - 1; i++) segs.push({ a: points[i], b: points[i + 1] });
  if (closed) segs.push({ a: points[n - 1], b: points[0] });
  return segs;
}

export function allWallSegments(track: Track): Segment[] {
  return [
    ...polylineToSegments(track.outer, true),
    ...polylineToSegments(track.inner, true),
    ...track.barriers,
  ];
}

/** Ray–segment intersection; returns distance along ray if hit in (0, maxDist], else null. */
export function raySegmentHit(
  origin: Vec2,
  dir: Vec2,
  seg: Segment,
  maxDist: number
): number | null {
  const { a, b } = seg;
  const e = vec2.sub(b, a);
  const denom = vec2.cross(dir, e);
  if (Math.abs(denom) < 1e-9) return null;
  const r = vec2.sub(a, origin);
  const t = vec2.cross(r, e) / denom;
  const u = vec2.cross(r, dir) / denom;
  if (t <= 0 || t > maxDist) return null;
  if (u < 0 || u > 1) return null;
  return t;
}

function pointInPolygon(p: Vec2, poly: Vec2[]): boolean {
  let inside = false;
  const n = poly.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const pi = poly[i];
    const pj = poly[j];
    const intersect =
      pi.y > p.y !== pj.y > p.y &&
      p.x < ((pj.x - pi.x) * (p.y - pi.y)) / (pj.y - pi.y + 1e-12) + pi.x;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function isOnTrack(p: Vec2, track: Track): boolean {
  return pointInPolygon(p, track.outer) && !pointInPolygon(p, track.inner);
}

export type ClosestOnTrack = {
  point: Vec2;
  tangent: Vec2;
  /** Positive = toward infield (left of CCW travel). */
  signedLateral: number;
  index: number;
  tOnSeg: number;
};

export function closestOnCenterline(p: Vec2, center: Vec2[]): ClosestOnTrack {
  let bestD2 = Infinity;
  let best: ClosestOnTrack | null = null;
  const n = center.length;
  for (let i = 0; i < n; i++) {
    const a = center[i];
    const b = center[(i + 1) % n];
    const ab = vec2.sub(b, a);
    const ap = vec2.sub(p, a);
    const ab2 = vec2.dot(ab, ab);
    let t = ab2 < 1e-12 ? 0 : vec2.dot(ap, ab) / ab2;
    t = Math.max(0, Math.min(1, t));
    const q = vec2.add(a, vec2.scale(ab, t));
    const d2 = vec2.dist(p, q) ** 2;
    if (d2 < bestD2) {
      const tang = vec2.norm(ab);
      const signed = vec2.cross(tang, vec2.sub(p, q));
      bestD2 = d2;
      best = { point: q, tangent: tang, signedLateral: signed, index: i, tOnSeg: t };
    }
  }
  return best!;
}

/** Push position back into the corridor and damp speed if outside. */
export function resolveBoundaryPenetration(
  pos: Vec2,
  track: Track,
  margin = 4
): { x: number; y: number; clipped: boolean } {
  if (isOnTrack(pos, track)) return { ...pos, clipped: false };
  const c = closestOnCenterline(pos, track.centerline);
  const left = vec2.perpLeft(c.tangent);
  const maxL = track.halfWidth - margin;
  const lat = Math.max(-maxL, Math.min(maxL, c.signedLateral));
  const resolved = vec2.add(c.point, vec2.scale(left, lat));
  if (isOnTrack(resolved, track)) return { x: resolved.x, y: resolved.y, clipped: true };
  return { ...pos, clipped: true };
}

function closestPointOnSegment(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  const ab = vec2.sub(b, a);
  const ap = vec2.sub(p, a);
  const ab2 = vec2.dot(ab, ab);
  let t = ab2 < 1e-12 ? 0 : vec2.dot(ap, ab) / ab2;
  t = Math.max(0, Math.min(1, t));
  return vec2.add(a, vec2.scale(ab, t));
}

/** Push point away from barrier segments if too close (corner blocks). */
export function resolveBarrierCollisions(
  pos: Vec2,
  barriers: Segment[],
  radius: number
): { x: number; y: number; hit: boolean } {
  let { x, y } = pos;
  let hit = false;
  const clearance = radius + 3;
  for (const { a, b } of barriers) {
    const q = closestPointOnSegment({ x, y }, a, b);
    const d = vec2.dist({ x, y }, q);
    if (d < clearance && d > 1e-6) {
      const push = vec2.scale(vec2.norm(vec2.sub({ x, y }, q)), clearance - d);
      x += push.x;
      y += push.y;
      hit = true;
    } else if (d < 1e-6) {
      const along = vec2.norm(vec2.sub(b, a));
      const n = vec2.perpLeft(along);
      const shove = vec2.scale(n, clearance);
      x += shove.x;
      y += shove.y;
      hit = true;
    }
  }
  return { x, y, hit };
}
