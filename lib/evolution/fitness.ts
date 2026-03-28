import { closestOnCenterline, isOnTrack } from "@/lib/track/geometry";
import { distanceAlongCenterline } from "@/lib/track/arc";
import { unwrapArcDelta } from "@/lib/track/travel";
import { DEFAULT_SENSOR_ANGLES, readDistanceSensors } from "@/lib/sensors";
import type { Track } from "@/lib/track/types";
import type { Car } from "@/lib/car/types";

/** Ray distance below this (px) starts a small wall-hug penalty (evolution only). */
const WALL_HUG_SENSOR_THRESH = 56;
/** Max fitness drain rate (per second) when scraping; kept well below typical progress from speed. */
const WALL_HUG_MAX_PENALTY_PER_SEC = 0.1;

/**
 * Forward arc-length progress this frame + small on-track bonus.
 * `reverse`: forward is decreasing raw arc length (see travel.ts).
 */
export function accumulateEvolutionFitness(
  car: Car,
  track: Track,
  dt: number,
  reverse: boolean
): void {
  if (car.dead) return;

  const closest = closestOnCenterline({ x: car.x, y: car.y }, track.centerline);
  const s = distanceAlongCenterline(track.arc, closest);
  const L = track.arc.totalLength;

  if (car.prevAlong >= 0) {
    const ds = unwrapArcDelta(car.prevAlong, s, L, reverse);
    if (ds > 0) car.genFitness += ds;
  }

  const on = isOnTrack({ x: car.x, y: car.y }, track);
  if (on) {
    car.genFitness += 0.14 * dt;

    const readings = readDistanceSensors(
      track,
      [],
      { x: car.x, y: car.y },
      car.heading,
      DEFAULT_SENSOR_ANGLES
    );
    let minRay = Infinity;
    for (let i = 0; i < readings.length; i++) {
      minRay = Math.min(minRay, readings[i]!.distance);
    }
    if (minRay < WALL_HUG_SENSOR_THRESH) {
      const u = 1 - minRay / WALL_HUG_SENSOR_THRESH;
      const hug = u * u;
      car.genFitness -= WALL_HUG_MAX_PENALTY_PER_SEC * hug * dt;
    }

    car.offTrackTimer = 0;
  } else {
    car.offTrackTimer += dt;
  }

  if (car.speed < STUCK_SPEED_THRESH) {
    car.stuckTimer += dt;
  } else {
    car.stuckTimer = 0;
  }

  if (car.offTrackTimer > OFF_TRACK_DEATH_SEC || car.stuckTimer > STUCK_DEATH_SEC) {
    car.dead = true;
  }
}

const STUCK_SPEED_THRESH = 9;
const STUCK_DEATH_SEC = 4.2;
const OFF_TRACK_DEATH_SEC = 3.8;

export { STUCK_SPEED_THRESH, STUCK_DEATH_SEC, OFF_TRACK_DEATH_SEC };
