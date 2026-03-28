import {
  GENOME_LENGTH,
  INPUT_DIM,
  accel01ToControl,
  forward,
} from "@/lib/evolution/brain";
import type { Car, CarControl } from "@/lib/car/types";
import { DEFAULT_SENSOR_ANGLES, readDistanceSensors } from "@/lib/sensors";
import type { Obstacle } from "@/lib/obstacles";
import type { Track } from "@/lib/track/types";

const SENSOR_NORM = 380;
const SPEED_NORM = 300;

const inputBuf = new Float32Array(INPUT_DIM);

/**
 * `travelReverse`: mandated race direction — false = forward along centerline
 * (rising arc index / CCW around infield), true = reverse (CW around infield).
 * Input 6 is −1 or +1 so the net can learn direction-specific steering.
 */
export function neuralDrive(
  car: Car,
  track: Track,
  obstacles: Obstacle[],
  hidden: Float32Array,
  travelReverse: boolean
): CarControl {
  const g = car.brain;
  if (!g || g.length !== GENOME_LENGTH) {
    return { steer: 0, accel: 0.35 };
  }

  const readings = readDistanceSensors(
    track,
    obstacles,
    { x: car.x, y: car.y },
    car.heading,
    DEFAULT_SENSOR_ANGLES
  );
  const rayN = INPUT_DIM - 2;
  for (let i = 0; i < rayN; i++) {
    inputBuf[i] = Math.min(1, readings[i]!.distance / SENSOR_NORM);
  }
  inputBuf[rayN] = Math.min(1, car.speed / SPEED_NORM);
  inputBuf[rayN + 1] = travelReverse ? -1 : 1;

  const { steer, accel01 } = forward(g, inputBuf, hidden);
  const s = Math.max(-1, Math.min(1, steer));
  /** Steering sign for reverse laps is applied in physics (`stepCar` steerSign). */
  return { steer: s, accel: accel01ToControl(accel01) };
}
