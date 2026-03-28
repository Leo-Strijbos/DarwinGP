import type { Car, CarControl } from "@/lib/car/types";

/** Placeholder until GA/NN supplies controls. */
export function simpleController(car: Car, rng: () => number, time: number): CarControl {
  const wobble = Math.sin(time * 2.1 + car.x * 0.01) * 0.15;
  return {
    accel: 0.55 + (rng() - 0.5) * 0.2,
    steer: (rng() - 0.5) * 1.4 + wobble,
  };
}
