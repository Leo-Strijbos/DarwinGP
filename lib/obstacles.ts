import { vec2 } from "@/lib/math/vec2";
import { isOnTrack } from "@/lib/track/geometry";
import type { Track } from "@/lib/track/types";

export type Obstacle = {
  x: number;
  y: number;
  r: number;
};

const OBSTACLE_HIT_PENALTY_SEC = 2.2;
const MAX_OBSTACLES = 14;
const SPAWN_INTERVAL_MIN = 1.6;
const SPAWN_INTERVAL_MAX = 3.8;

export function randomSpawnInterval(rng: () => number): number {
  return SPAWN_INTERVAL_MIN + rng() * (SPAWN_INTERVAL_MAX - SPAWN_INTERVAL_MIN);
}

/**
 * Place obstacle on drivable surface. Radius capped so lanes stay passable.
 */
export function trySpawnObstacle(track: Track, rng: () => number): Obstacle | null {
  if (track.centerline.length < 8) return null;
  const n = track.centerline.length;
  const margin = track.halfWidth * 0.32;
  const rMax = Math.max(3.5, track.halfWidth * 0.24);
  const r = 3.5 + rng() * Math.min(5, rMax - 3.5);

  for (let attempt = 0; attempt < 40; attempt++) {
    const i = 2 + Math.floor(rng() * (n - 4));
    const c = track.centerline[i]!;
    const next = track.centerline[(i + 1) % n]!;
    const tang = vec2.norm(vec2.sub(next, c));
    const left = vec2.perpLeft(tang);
    const lateral = (rng() - 0.5) * 2 * (track.halfWidth - margin - r);
    const p = vec2.add(c, vec2.scale(left, lateral));
    if (isOnTrack(p, track)) {
      return { x: p.x, y: p.y, r };
    }
  }
  return null;
}

export function pushObstacleSpawn(
  list: Obstacle[],
  track: Track,
  rng: () => number
): Obstacle[] {
  const o = trySpawnObstacle(track, rng);
  if (!o) return list;
  const next = [...list, o];
  if (next.length > MAX_OBSTACLES) next.splice(0, next.length - MAX_OBSTACLES);
  return next;
}

/** Circle vs car (approximate body as circle). */
export function resolveObstacleHits(
  car: { x: number; y: number; speed: number; length: number; width: number },
  obstacles: Obstacle[],
  onPenalty: (seconds: number) => void
): Obstacle[] {
  const bodyR = Math.max(car.length, car.width) * 0.48;
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i]!;
    const d = vec2.dist({ x: car.x, y: car.y }, { x: o.x, y: o.y });
    if (d < o.r + bodyR) {
      onPenalty(OBSTACLE_HIT_PENALTY_SEC);
      const nx = car.x - o.x;
      const ny = car.y - o.y;
      const nl = Math.hypot(nx, ny) || 1;
      const push = (o.r + bodyR - d + 2) / nl;
      car.x += nx * push;
      car.y += ny * push;
      car.speed *= 0.42;
      return obstacles.filter((_, j) => j !== i);
    }
  }
  return obstacles;
}

export { OBSTACLE_HIT_PENALTY_SEC };
