import type { Car, CarControl } from "@/lib/car/types";
import { isOnTrack, resolveBarrierCollisions, resolveBoundaryPenetration } from "@/lib/track/geometry";
import type { Track } from "@/lib/track/types";

const MAX_ACCEL = 420;
/** Higher = tighter cornering at full steer input. */
const MAX_STEER = 3.95;
const FRICTION = 1.15;
const ON_TRACK_MAX_SPEED = 320;
const OFF_TRACK_MAX_SPEED = 55;
const OFF_TRACK_ACCEL_SCALE = 0.22;

export function stepCarPhysics(
  car: Car,
  input: CarControl,
  dt: number,
  track: Track,
  steerSign: number = 1
): void {
  const onTrack = isOnTrack({ x: car.x, y: car.y }, track);
  const maxSpeed = onTrack ? ON_TRACK_MAX_SPEED : OFF_TRACK_MAX_SPEED;
  const accelScale = onTrack ? 1 : OFF_TRACK_ACCEL_SCALE;

  const throttle = Math.max(-1, Math.min(1, input.accel)) * accelScale;
  const steer = Math.max(-1, Math.min(1, input.steer));
  const sg = steerSign < 0 ? -1 : 1;

  car.speed += throttle * MAX_ACCEL * dt;
  const friction = Math.exp(-FRICTION * dt);
  car.speed *= friction;
  if (car.speed < 0) car.speed = 0;
  if (car.speed > maxSpeed) car.speed = maxSpeed;

  const speedFactor = 0.35 + (0.65 * Math.min(car.speed, ON_TRACK_MAX_SPEED)) / ON_TRACK_MAX_SPEED;
  car.heading += steer * MAX_STEER * speedFactor * dt * sg;

  const vx = Math.cos(car.heading) * car.speed;
  const vy = Math.sin(car.heading) * car.speed;
  car.x += vx * dt;
  car.y += vy * dt;

  const barrier = resolveBarrierCollisions(
    { x: car.x, y: car.y },
    track.barriers,
    Math.max(car.length, car.width) * 0.45
  );
  if (barrier.hit) {
    car.x = barrier.x;
    car.y = barrier.y;
    car.speed *= 0.4;
  }

  const resolved = resolveBoundaryPenetration({ x: car.x, y: car.y }, track);
  if (resolved.clipped) {
    car.x = resolved.x;
    car.y = resolved.y;
    car.speed *= 0.35;
    car.heading += (Math.random() - 0.5) * 0.6;
  }
}
