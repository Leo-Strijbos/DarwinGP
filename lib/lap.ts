import { vec2 } from "@/lib/math/vec2";
import { closestOnCenterline } from "@/lib/track/geometry";
import {
  distanceAlongCenterline,
  pointAtArcLength,
  tangentAtArcLength,
} from "@/lib/track/arc";
import {
  lapCrossedFinish,
  unwrapArcDelta,
  wrongWayFinishCross,
} from "@/lib/track/travel";
import type { Track } from "@/lib/track/types";
import type { Car } from "@/lib/car/types";

const WRONG_WAY_PENALTY_SEC = 1.1;
/** Ignore lap line until the car has been alive this long (stops spawn/seam glitches). */
const MIN_LAP_TIME_BEFORE_FINISH_SEC = 0.9;
/**
 * Legitimate seam crossing advances at most this fraction of lap length per frame
 * (closest-point flips can jump ~0.5L and falsely match lapCrossedFinish).
 */
const MAX_FINISH_CROSS_ARC_FRAC = 0.11;
/** Must cover this fraction of lap along mandated direction before a finish crossing counts. */
const MIN_PROGRESS_FRAC_FOR_LAP = 0.2;

/**
 * Rewind to last frame's arc position (near the line), not a fixed fraction of L —
 * fixed 0.45L / 0.56L was halfway around the track and looked like random teleports.
 */
function blockWrongWayFinish(car: Car, track: Track, reverse: boolean): void {
  const L = track.arc.totalLength;
  const prev = car.prevAlong;
  const nudge = L * 0.007;
  const safeS = reverse
    ? Math.min(L * 0.995, prev + nudge)
    : Math.max(L * 0.005, prev - nudge);
  const pos = pointAtArcLength(track.centerline, track.arc, safeS);
  const tan = tangentAtArcLength(track.centerline, track.arc, safeS);
  car.x = pos.x;
  car.y = pos.y;
  const dir = reverse ? vec2.scale(tan, -1) : tan;
  car.heading = Math.atan2(dir.y, dir.x);
  car.speed *= 0.32;
  car.penaltyAccrued += WRONG_WAY_PENALTY_SEC;
  car.prevAlong = safeS;
  car.progressSinceLapStart = 0;
}

/** `reverse` = travel against rising centerline index (CW if polyline is CCW). */
export function updateLapTiming(
  car: Car,
  track: Track,
  dt: number,
  reverse: boolean,
  options?: { blockWrongWay?: boolean }
): void {
  const closest = closestOnCenterline({ x: car.x, y: car.y }, track.centerline);
  const s = distanceAlongCenterline(track.arc, closest);

  car.currentLapTimer += dt;

  const blockWrong = options?.blockWrongWay !== false;

  if (car.prevAlong >= 0) {
    const L = track.arc.totalLength;
    const prev = car.prevAlong;
    const ds = unwrapArcDelta(prev, s, L, reverse);
    if (ds > 0) {
      car.progressSinceLapStart += ds;
    }
    const plausibleFinishCross =
      ds > 0 && ds <= L * MAX_FINISH_CROSS_ARC_FRAC;
    const enoughProgressForLap =
      car.progressSinceLapStart >= L * MIN_PROGRESS_FRAC_FOR_LAP;
    if (
      lapCrossedFinish(prev, s, L, reverse) &&
      car.currentLapTimer >= MIN_LAP_TIME_BEFORE_FINISH_SEC &&
      plausibleFinishCross &&
      enoughProgressForLap
    ) {
      const finished = car.currentLapTimer + car.penaltyAccrued;
      car.lastLapTime = finished;
      if (car.bestLapTime < 0 || finished < car.bestLapTime) car.bestLapTime = finished;
      car.lapCount += 1;
      car.currentLapTimer = 0;
      car.penaltyAccrued = 0;
      car.progressSinceLapStart = 0;
    } else if (blockWrong && wrongWayFinishCross(prev, s, L, reverse)) {
      blockWrongWayFinish(car, track, reverse);
      return;
    }
  }

  car.prevAlong = s;
}
