import type { Car } from "@/lib/car/types";
import { vec2 } from "@/lib/math/vec2";
import type { Track } from "@/lib/track/types";

const NEON = [
  "#ff2a6d",
  "#05d9e8",
  "#d1f7ff",
  "#c792ea",
  "#82aaff",
  "#ffcb6b",
  "#f78c6c",
  "#39ff14",
  "#ff00ff",
  "#00ff9f",
  "#ffd300",
  "#7cfc00",
];

export function spawnCarOnTrack(track: Track, index: number, rng: () => number): Car {
  const n = track.centerline.length;
  const avoid = Math.max(3, Math.ceil(n * 0.06));
  const base = avoid + Math.floor(rng() * Math.max(1, n - avoid * 2));
  const c = track.centerline[base]!;
  const next = track.centerline[(base + 1) % n]!;
  const tang = vec2.norm(vec2.sub(next, c));
  const heading = Math.atan2(tang.y, tang.x);
  const jitter = (rng() - 0.5) * track.halfWidth * 0.5;
  const left = vec2.perpLeft(tang);
  const pos = vec2.add(c, vec2.scale(left, jitter));
  return {
    x: pos.x,
    y: pos.y,
    heading: heading + (rng() - 0.5) * 0.55,
    speed: 55 + rng() * 55,
    color: NEON[index % NEON.length]!,
    length: 22,
    width: 12,
    prevAlong: -1,
    progressSinceLapStart: 0,
    lapCount: 0,
    currentLapTimer: 0,
    penaltyAccrued: 0,
    lastLapTime: -1,
    bestLapTime: -1,
    brain: null,
    genFitness: 0,
    stuckTimer: 0,
    offTrackTimer: 0,
    dead: false,
  };
}

/** Line up near start/finish with slight spread. `reverse` = face −tangent. */
export function spawnCarsAtStart(
  track: Track,
  count: number,
  rng: () => number,
  reverse: boolean
): Car[] {
  const n = track.centerline.length;
  const spread = Math.max(8, Math.floor(n * 0.04));
  const cars: Car[] = [];
  for (let index = 0; index < count; index++) {
    const along = Math.min(spread - 1, Math.floor((index / Math.max(1, count - 1)) * (spread * 0.85)));
    const base = along;
    const c = track.centerline[base]!;
    const next = track.centerline[(base + 1) % n]!;
    const tang = vec2.norm(vec2.sub(next, c));
    const forward = reverse ? vec2.scale(tang, -1) : tang;
    const heading = Math.atan2(forward.y, forward.x);
    const jitter = (rng() - 0.5) * track.halfWidth * 0.35;
    const lateral = (rng() - 0.5) * 0.08;
    const left = vec2.perpLeft(forward);
    /** Forward (+rising index): stay clearly past the S/F seam so arc length is not ~L. */
    let alongFwd = (rng() - 0.5) * 6;
    if (!reverse) {
      alongFwd = Math.max(6, alongFwd + 6);
    }
    const pos = vec2.add(
      vec2.add(c, vec2.scale(forward, alongFwd)),
      vec2.scale(left, jitter + lateral * track.halfWidth)
    );
    cars.push({
      x: pos.x,
      y: pos.y,
      heading: heading + (rng() - 0.5) * 0.25,
      speed: 40 + rng() * 35,
      color: NEON[index % NEON.length]!,
      length: 20,
      width: 11,
      prevAlong: -1,
      progressSinceLapStart: 0,
      lapCount: 0,
      currentLapTimer: 0,
      penaltyAccrued: 0,
      lastLapTime: -1,
      bestLapTime: -1,
      brain: null,
      genFitness: 0,
      stuckTimer: 0,
      offTrackTimer: 0,
      dead: false,
    });
  }
  return cars;
}

export function resetCarForGeneration(
  car: Car,
  track: Track,
  slot: number,
  total: number,
  rng: () => number,
  reverse: boolean
): void {
  const n = track.centerline.length;
  const spread = Math.max(12, Math.floor(n * 0.05));
  const t = total > 1 ? slot / (total - 1) : 0;
  const base = Math.min(spread - 1, Math.floor(t * (spread * 0.92)));
  const c = track.centerline[base]!;
  const next = track.centerline[(base + 1) % n]!;
  const tang = vec2.norm(vec2.sub(next, c));
    const forward = reverse ? vec2.scale(tang, -1) : tang;
    const heading = Math.atan2(forward.y, forward.x);
    const jitter = (rng() - 0.5) * track.halfWidth * 0.36;
    const left = vec2.perpLeft(forward);
    let stagger = (slot % 11) * 1.15 + (rng() - 0.5) * 3.2;
    if (!reverse) {
      stagger = Math.max(5, stagger);
    }
    const pos = vec2.add(vec2.add(c, vec2.scale(forward, stagger)), vec2.scale(left, jitter));
  car.x = pos.x;
  car.y = pos.y;
  car.heading = heading + (rng() - 0.5) * 0.22;
  car.speed = 38 + rng() * 40;
    car.prevAlong = -1;
    car.progressSinceLapStart = 0;
    car.lapCount = 0;
    car.currentLapTimer = 0;
    car.penaltyAccrued = 0;
    car.lastLapTime = -1;
    car.bestLapTime = -1;
    car.genFitness = 0;
  car.stuckTimer = 0;
  car.offTrackTimer = 0;
  car.dead = false;
}

export function spawnCars(track: Track, count: number, rng: () => number): Car[] {
  return Array.from({ length: count }, (_, i) => spawnCarOnTrack(track, i, rng));
}
