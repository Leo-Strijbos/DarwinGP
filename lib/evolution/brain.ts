/** Tiny feed-forward net: 9 inputs (7 rays + speed + mandated direction) → 22 ReLU → 2 outputs. */

export const INPUT_DIM = 9;
export const HIDDEN_DIM = 22;
export const OUTPUT_DIM = 2;

export const W1_LEN = HIDDEN_DIM * INPUT_DIM;
export const B1_LEN = HIDDEN_DIM;
export const W2_LEN = OUTPUT_DIM * HIDDEN_DIM;
export const B2_LEN = OUTPUT_DIM;

export const GENOME_LENGTH = W1_LEN + B1_LEN + W2_LEN + B2_LEN;

function w1Offset() {
  return 0;
}
function b1Offset() {
  return W1_LEN;
}
function w2Offset() {
  return W1_LEN + B1_LEN;
}
function b2Offset() {
  return W1_LEN + B1_LEN + W2_LEN;
}

export function randomGenome(rng: () => number): Float32Array {
  const g = new Float32Array(GENOME_LENGTH);
  for (let i = 0; i < GENOME_LENGTH; i++) {
    g[i] = (rng() - 0.5) * 1.4;
  }
  return g;
}

export function forward(
  genome: Float32Array,
  inputs: Float32Array,
  hidden: Float32Array
): { steer: number; accel01: number } {
  const oW1 = w1Offset();
  const oB1 = b1Offset();
  const oW2 = w2Offset();
  const oB2 = b2Offset();

  for (let h = 0; h < HIDDEN_DIM; h++) {
    let sum = genome[oB1 + h]!;
    const row = oW1 + h * INPUT_DIM;
    for (let i = 0; i < INPUT_DIM; i++) {
      sum += genome[row + i]! * inputs[i]!;
    }
    hidden[h] = sum > 0 ? sum : 0;
  }

  let rawSteer = genome[oB2 + 0]!;
  let rawGas = genome[oB2 + 1]!;
  const w2r0 = oW2;
  const w2r1 = oW2 + HIDDEN_DIM;
  for (let h = 0; h < HIDDEN_DIM; h++) {
    rawSteer += genome[w2r0 + h]! * hidden[h]!;
    rawGas += genome[w2r1 + h]! * hidden[h]!;
  }

  const steer = Math.tanh(rawSteer);
  const accel01 = 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, rawGas))));
  return { steer, accel01 };
}

/** Map gas [0,1] to physics throttle [-1,1] (0.5 ≈ neutral). */
export function accel01ToControl(accel01: number): number {
  return accel01 * 2 - 1;
}

export function crossover(
  a: Float32Array,
  b: Float32Array,
  rng: () => number,
  out: Float32Array
): void {
  for (let i = 0; i < GENOME_LENGTH; i++) {
    out[i] = rng() < 0.5 ? a[i]! : b[i]!;
  }
}

/** Per-weight mutation with probability `rate`, Gaussian-ish noise `sigma`. */
export function mutate(genome: Float32Array, rng: () => number, rate: number, sigma: number): void {
  for (let i = 0; i < genome.length; i++) {
    if (rng() >= rate) continue;
    const u = rng() + rng() + rng() + rng() - 2;
    genome[i] += u * sigma;
  }
}

export function copyGenome(src: Float32Array, dst: Float32Array): void {
  dst.set(src);
}
