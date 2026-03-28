import {
  GENOME_LENGTH,
  crossover,
  copyGenome,
  mutate,
  randomGenome,
} from "@/lib/evolution/brain";
import type { Car } from "@/lib/car/types";

export const POPULATION_SIZE = 100;
export const ELITE_COUNT = 10;

/** Random block length each evolution run (inclusive). */
export const GENS_PER_DIRECTION_MIN = 3;
export const GENS_PER_DIRECTION_MAX = 5;

export function pickGensPerDirectionBlock(rng: () => number): number {
  return (
    GENS_PER_DIRECTION_MIN +
    Math.floor(rng() * (GENS_PER_DIRECTION_MAX - GENS_PER_DIRECTION_MIN + 1))
  );
}

/**
 * Mandated direction for `generationIndex` (1-based): same for each block of
 * `gensPerBlock` generations, then flips. `startReverse` is direction for gen 1..gensPerBlock.
 */
export function travelReverseForGenerationBlock(
  generationIndex: number,
  gensPerBlock: number,
  startReverse: boolean
): boolean {
  const g = Math.max(1, generationIndex);
  const k = Math.max(1, gensPerBlock);
  const block = Math.floor((g - 1) / k);
  return block % 2 === 0 ? startReverse : !startReverse;
}
/** End generation after this many cars have finished ≥1 lap. */
export const LAPS_DONE_TO_ADVANCE = 10;
/** Ceiling for dynamic per-generation hard cap. */
export const GENERATION_FALLBACK_MAX_SEC = 95;
/** Starting point (gen 1, no lap completers yet) — middle of ~20–30s window. */
export const GENERATION_FALLBACK_BASE_SEC = 25;
/** Extra seconds per generation index after the first. */
export const GENERATION_FALLBACK_RAMP_PER_GEN = 3.5;

/**
 * Hard time limit for the current generation: rises with generation index only
 * (not with lap count — laps should not extend the cap).
 */
export function generationFallbackCapSec(generationIndex: number): number {
  const g = Math.max(1, generationIndex);
  const fromGen =
    GENERATION_FALLBACK_BASE_SEC + (g - 1) * GENERATION_FALLBACK_RAMP_PER_GEN;
  return Math.min(GENERATION_FALLBACK_MAX_SEC, fromGen);
}
/** End generation if best `genFitness` does not improve for this long (after min gen time). */
export const PROGRESS_STALL_SEC = 34;
/** No stall timeout before this, so early exploration is not cut off. */
export const PROGRESS_STALL_MIN_GEN_SEC = 14;
/** Treat as progress if max fitness rises by at least this much. */
export const PROGRESS_STALL_EPS = 0.85;

const MUTATION_RATE = 0.11;
const MUTATION_SIGMA = 0.32;
const CROSSOVER_PROB = 0.62;

/** Generations before `generationJustCompleted` index starts contributing to exp decay. */
const MUTATION_DECAY_DELAY_GENS = 20;
/** Extra mutation scale while early (multiplier). */
const EARLY_EXPLORATION_BOOST = 1.48;
const EARLY_EXPLORATION_GEN_CAP = 26;
/** Cap effective scale so children stay searchable but not pure noise. */
const MUTATION_SCALE_CEILING = 1.28;

/**
 * Mutation strength drops as generations increase and as fitness approaches the
 * session best (fine-tuning). Decay is delayed early; first generations get a boost.
 */
function mutationScale(
  generationJustCompleted: number,
  bestThisGen: number,
  bestEver: number
): number {
  const g = Math.max(0, generationJustCompleted - 1);
  const gForDecay = Math.max(0, g - MUTATION_DECAY_DELAY_GENS);
  const genFactor = Math.exp(-gForDecay * 0.024);
  let fitFactor = 1;
  if (bestEver > 400 && bestThisGen > 0) {
    const ratio = Math.min(1, bestThisGen / bestEver);
    fitFactor = 1 - 0.62 * ratio * ratio;
  }
  let m = Math.max(0.1, genFactor * fitFactor);
  if (generationJustCompleted <= EARLY_EXPLORATION_GEN_CAP) {
    m *= EARLY_EXPLORATION_BOOST;
  }
  return Math.min(MUTATION_SCALE_CEILING, m);
}

/** Parent index 0 = best elite; quadratic weights bias draws toward the top slice. */
function pickWeightedEliteIndex(rng: () => number): number {
  let sum = 0;
  const w = new Array<number>(ELITE_COUNT);
  for (let i = 0; i < ELITE_COUNT; i++) {
    const k = ELITE_COUNT - i;
    w[i] = k * k;
    sum += w[i]!;
  }
  let r = rng() * sum;
  for (let i = 0; i < ELITE_COUNT; i++) {
    r -= w[i]!;
    if (r <= 0) return i;
  }
  return ELITE_COUNT - 1;
}

/** Sort by fitness descending; copy top genomes; fill rest with crossover+mutation. */
export function evolveNextGeneration(
  cars: Car[],
  rng: () => number,
  generationJustCompleted: number,
  bestFitnessThisGen: number,
  bestFitnessEver: number
): void {
  const sorted = [...cars].sort((a, b) => b.genFitness - a.genFitness);
  const elites = sorted.slice(0, ELITE_COUNT);

  const scratch = new Float32Array(GENOME_LENGTH);
  const pA = new Float32Array(GENOME_LENGTH);
  const pB = new Float32Array(GENOME_LENGTH);

  const mScale = mutationScale(generationJustCompleted, bestFitnessThisGen, bestFitnessEver);
  const rate = MUTATION_RATE * mScale;
  const sigma = MUTATION_SIGMA * mScale;

  for (let i = 0; i < ELITE_COUNT; i++) {
    const car = cars[i]!;
    const src = elites[i]!.brain!;
    if (!car.brain || car.brain.length !== GENOME_LENGTH) car.brain = new Float32Array(GENOME_LENGTH);
    copyGenome(src, car.brain);
  }

  for (let i = ELITE_COUNT; i < POPULATION_SIZE; i++) {
    const car = cars[i]!;
    if (!car.brain || car.brain.length !== GENOME_LENGTH) car.brain = new Float32Array(GENOME_LENGTH);

    let ia = pickWeightedEliteIndex(rng);
    let ib = pickWeightedEliteIndex(rng);
    let guard = 0;
    while (ib === ia && guard++ < 12) {
      ib = pickWeightedEliteIndex(rng);
    }
    if (ib === ia) ib = (ia + 1) % ELITE_COUNT;

    copyGenome(elites[ia]!.brain!, pA);
    copyGenome(elites[ib]!.brain!, pB);

    if (rng() < CROSSOVER_PROB) {
      crossover(pA, pB, rng, scratch);
      copyGenome(scratch, car.brain);
    } else {
      copyGenome(pA, car.brain);
    }
    mutate(car.brain, rng, rate, sigma);
  }
}

export function initRandomPopulation(cars: Car[], rng: () => number): void {
  for (let i = 0; i < cars.length; i++) {
    cars[i]!.brain = randomGenome(rng);
  }
}
