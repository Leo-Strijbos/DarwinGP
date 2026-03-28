export type Car = {
  x: number;
  y: number;
  heading: number;
  speed: number;
  color: string;
  length: number;
  width: number;
  /** -1 until first position sync (skips bogus lap). */
  prevAlong: number;
  /** Unwrapped arc progress along mandated direction since lap start / spawn (guards false laps). */
  progressSinceLapStart: number;
  lapCount: number;
  currentLapTimer: number;
  penaltyAccrued: number;
  lastLapTime: number;
  /** -1 = no lap finished yet. */
  bestLapTime: number;
  /** Evolution: neural weights; null = scripted demo driver. */
  brain: Float32Array | null;
  genFitness: number;
  stuckTimer: number;
  offTrackTimer: number;
  dead: boolean;
};

export type CarControl = {
  /** -1..1 throttle (forward bias expected positive). */
  accel: number;
  /** -1..1 steer. */
  steer: number;
};
