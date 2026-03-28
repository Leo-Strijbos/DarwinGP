import { vec2, type Vec2 } from "@/lib/math/vec2";
import type { ClosestOnTrack } from "@/lib/track/geometry";
import type { TrackArc } from "@/lib/track/types";

export function buildTrackArc(centerline: Vec2[]): TrackArc {
  const n = centerline.length;
  const segLen: number[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = centerline[i]!;
    const b = centerline[(i + 1) % n]!;
    segLen[i] = vec2.dist(a, b);
  }
  const edgeStart: number[] = new Array(n);
  edgeStart[0] = 0;
  for (let i = 1; i < n; i++) {
    edgeStart[i] = edgeStart[i - 1]! + segLen[i - 1]!;
  }
  const totalLength = edgeStart[n - 1]! + segLen[n - 1]!;
  return { segLen, edgeStart, totalLength };
}

export function distanceAlongCenterline(arc: TrackArc, closest: ClosestOnTrack): number {
  const i = closest.index;
  return arc.edgeStart[i]! + closest.tOnSeg * arc.segLen[i]!;
}

/** Position on centerline at arc length `sRaw` (modulo lap length). */
export function pointAtArcLength(centerline: Vec2[], arc: TrackArc, sRaw: number): Vec2 {
  const L = arc.totalLength;
  let s = sRaw % L;
  if (s < 0) s += L;
  if (s < 1e-8 || L - s < 1e-8) {
    const p = centerline[0]!;
    return { x: p.x, y: p.y };
  }
  const n = centerline.length;
  for (let i = 0; i < n; i++) {
    const a = arc.edgeStart[i]!;
    const len = arc.segLen[i]!;
    const b = a + len;
    const onSeg = s >= a && (s < b - 1e-10 || (i === n - 1 && s <= b));
    if (onSeg) {
      const u = len > 1e-12 ? (s - a) / len : 0;
      const p0 = centerline[i]!;
      const p1 = centerline[(i + 1) % n]!;
      return { x: p0.x + (p1.x - p0.x) * u, y: p0.y + (p1.y - p0.y) * u };
    }
  }
  const p = centerline[0]!;
  return { x: p.x, y: p.y };
}

/** Unit tangent in direction of increasing centerline index. */
export function tangentAtArcLength(centerline: Vec2[], arc: TrackArc, sRaw: number): Vec2 {
  const L = arc.totalLength;
  let s = sRaw % L;
  if (s < 0) s += L;
  const n = centerline.length;
  for (let i = 0; i < n; i++) {
    const a = arc.edgeStart[i]!;
    const len = arc.segLen[i]!;
    const b = a + len;
    const onSeg = s >= a && (s < b - 1e-10 || (i === n - 1 && s <= b));
    if (onSeg) {
      const p0 = centerline[i]!;
      const p1 = centerline[(i + 1) % n]!;
      return vec2.norm(vec2.sub(p1, p0));
    }
  }
  const p0 = centerline[0]!;
  const p1 = centerline[1 % n]!;
  return vec2.norm(vec2.sub(p1, p0));
}
