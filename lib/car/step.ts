import type { Car, CarControl } from "@/lib/car/types";
import { stepCarPhysics } from "@/lib/physics";
import type { Track } from "@/lib/track/types";

/** Single simulation tick for one car (control → dynamics). */
export function stepCar(
  car: Car,
  control: CarControl,
  dt: number,
  track: Track,
  steerSign: number = 1
): void {
  stepCarPhysics(car, control, dt, track, steerSign);
}
