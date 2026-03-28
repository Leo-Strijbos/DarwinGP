import { vec2, type Vec2 } from "@/lib/math/vec2";
import { allWallSegments, raySegmentHit } from "@/lib/track/geometry";
import type { Obstacle } from "@/lib/obstacles";
import type { Track } from "@/lib/track/types";

const DEFAULT_MAX = 800;

function rayCircleHit(
  origin: Vec2,
  dir: Vec2,
  center: Vec2,
  radius: number,
  maxDist: number
): number | null {
  const f = vec2.sub(origin, center);
  const b = vec2.dot(dir, f);
  const disc = b * b - (vec2.dot(f, f) - radius * radius);
  if (disc < 0) return null;
  const sqrtD = Math.sqrt(disc);
  const eps = 1e-3;
  const t0 = -b - sqrtD;
  const t1 = -b + sqrtD;
  for (const t of [t0, t1]) {
    if (t > eps && t <= maxDist) return t;
  }
  return null;
}

/**
 * Cast a ray and return distance to the first wall (outer, inner, barrier, or obstacle).
 */
export function castRayDistance(
  track: Track,
  obstacles: Obstacle[],
  origin: Vec2,
  angle: number,
  maxDist = DEFAULT_MAX
): number {
  const dir = vec2.fromAngle(angle);
  const walls = allWallSegments(track);
  let best: number | null = null;
  for (const seg of walls) {
    const t = raySegmentHit(origin, dir, seg, maxDist);
    if (t != null && (best == null || t < best)) best = t;
  }
  for (const o of obstacles) {
    const t = rayCircleHit(origin, dir, { x: o.x, y: o.y }, o.r, maxDist);
    if (t != null && (best == null || t < best)) best = t;
  }
  return best ?? maxDist;
}

export type SensorReading = { angle: number; distance: number };

/**
 * Fan of rays in world space relative to car heading (rad); positive = left.
 */
export function readDistanceSensors(
  track: Track,
  obstacles: Obstacle[],
  origin: Vec2,
  heading: number,
  relativeAngles: number[],
  maxDist = DEFAULT_MAX
): SensorReading[] {
  return relativeAngles.map((rel) => {
    const angle = heading + rel;
    return { angle, distance: castRayDistance(track, obstacles, origin, angle, maxDist) };
  });
}

/** Distance-sensor count must match `INPUT_DIM - 2` in `brain.ts` (rays + speed + direction). */
export const DEFAULT_SENSOR_ANGLES = [
  (-5 * Math.PI) / 12,
  -Math.PI / 3,
  -Math.PI / 6,
  0,
  Math.PI / 6,
  Math.PI / 3,
  (5 * Math.PI) / 12,
];
