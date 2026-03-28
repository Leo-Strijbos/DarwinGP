"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { neuralDrive } from "@/lib/controller/neuralController";
import { simpleController } from "@/lib/controller/simpleController";
import { resetCarForGeneration, spawnCars, spawnCarsAtStart } from "@/lib/car/spawn";
import type { Car } from "@/lib/car/types";
import { stepCar } from "@/lib/car/step";
import { HIDDEN_DIM } from "@/lib/evolution/brain";
import {
  LAPS_DONE_TO_ADVANCE,
  POPULATION_SIZE,
  PROGRESS_STALL_EPS,
  PROGRESS_STALL_MIN_GEN_SEC,
  PROGRESS_STALL_SEC,
  evolveNextGeneration,
  generationFallbackCapSec,
  initRandomPopulation,
  pickGensPerDirectionBlock,
  travelReverseForGenerationBlock,
} from "@/lib/evolution/ga";
import { accumulateEvolutionFitness } from "@/lib/evolution/fitness";
import { updateLapTiming } from "@/lib/lap";
import {
  OBSTACLE_HIT_PENALTY_SEC,
  type Obstacle,
  pushObstacleSpawn,
  randomSpawnInterval,
  resolveObstacleHits,
} from "@/lib/obstacles";
import { renderFrame } from "@/lib/render/canvas";
import { generateTrack } from "@/lib/track/generate";
import type { Track } from "@/lib/track/types";
import styles from "./RaceCanvas.module.css";

const CANVAS_W = 920;
const CANVAS_H = 600;
const DEMO_CAR_COUNT = 20;
/** Set true to re-enable random track hazards. */
const OBSTACLES_ENABLED = false;

function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function formatLap(t: number): string {
  if (t < 0) return "—";
  return `${t.toFixed(2)}s`;
}

function buildDemoHud(cars: Car[], obstacles: number): string[] {
  let maxLaps = 0;
  let sessionBest = -1;
  for (const c of cars) {
    maxLaps = Math.max(maxLaps, c.lapCount);
    if (c.bestLapTime >= 0) {
      sessionBest =
        sessionBest < 0 ? c.bestLapTime : Math.min(sessionBest, c.bestLapTime);
    }
  }
  const leader = cars.reduce((a, b) => (b.lapCount > a.lapCount ? b : a), cars[0]!);
  const currentShow = leader
    ? (leader.currentLapTimer + leader.penaltyAccrued).toFixed(2)
    : "0.00";
  return [
    `Fleet · max laps: ${maxLaps} · session best lap: ${formatLap(sessionBest)}`,
    `Leader (by laps) · last: ${formatLap(leader?.lastLapTime ?? -1)} · clock+penalty: ${currentShow}s`,
    OBSTACLES_ENABLED
      ? `Hazards on track: ${obstacles} · each hit +${OBSTACLE_HIT_PENALTY_SEC}s to lap total`
      : "Hazards off (dev)",
  ];
}

function generationStats(cars: Car[]): { best: number; avg: number; bestIdx: number } {
  let sum = 0;
  let best = -1;
  let bestIdx = 0;
  for (let i = 0; i < cars.length; i++) {
    const f = cars[i]!.genFitness;
    sum += f;
    if (f > best) {
      best = f;
      bestIdx = i;
    }
  }
  const avg = cars.length ? sum / cars.length : 0;
  return { best, avg, bestIdx };
}

function countLapCompleters(cars: Car[]): number {
  return cars.reduce((n, c) => n + (c.lapCount >= 1 ? 1 : 0), 0);
}

export function RaceCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const trackRef = useRef<Track>(generateTrack(Date.now(), CANVAS_W, CANVAS_H));
  const carsRef = useRef<Car[]>(
    spawnCars(trackRef.current, DEMO_CAR_COUNT, mulberry32(1))
  );
  const obstaclesRef = useRef<Obstacle[]>([]);
  const ctrlSeedRef = useRef(42);
  const spawnRngRef = useRef(mulberry32(0x2f6b2847));
  const spawnCooldownRef = useRef(1.2);
  const lastTimeRef = useRef<number | null>(null);
  const rafRef = useRef<number>(0);

  const evolvingRef = useRef(false);
  const pausedRef = useRef(false);
  const generationRef = useRef(1);
  const genTimeRef = useRef(0);
  const bestFitnessEverRef = useRef(0);
  const evolveRngRef = useRef(mulberry32(0x4b1d3e9c));
  /** True = drive against rising centerline index (opposite of default). */
  const travelReverseRef = useRef(false);
  /** Direction for generations 1..k before first flip (random each Start Evolution). */
  const directionBlockStartRef = useRef(false);
  /** Gens per mandated direction before flip; random in [3,5] at evolution start. */
  const gensPerDirectionRef = useRef(4);
  const hiddenBuf = useRef(new Float32Array(HIDDEN_DIM));
  /** Stops duplicate rAF loops (e.g. React Strict Mode). */
  const simLoopInstanceRef = useRef(0);
  /** Best genFitness this generation; stall timeout if it stops rising. */
  const lastMaxProgressRef = useRef(0);
  const stallProgressTimerRef = useRef(0);

  const [evolving, setEvolving] = useState(false);
  const [paused, setPaused] = useState(false);

  const syncTravelReverseForBlock = () => {
    travelReverseRef.current = travelReverseForGenerationBlock(
      generationRef.current,
      gensPerDirectionRef.current,
      directionBlockStartRef.current
    );
  };

  const resetTrack = useCallback(() => {
    const seed = (Math.random() * 0xffffffff) >>> 0;
    trackRef.current = generateTrack(seed, CANVAS_W, CANVAS_H);
    const track = trackRef.current;
    const rng = mulberry32(seed ^ 0x9e3779b9);
    if (evolvingRef.current) {
      syncTravelReverseForBlock();
      carsRef.current = spawnCarsAtStart(
        track,
        POPULATION_SIZE,
        rng,
        travelReverseRef.current
      );
      initRandomPopulation(carsRef.current, evolveRngRef.current);
      genTimeRef.current = 0;
      lastMaxProgressRef.current = 0;
      stallProgressTimerRef.current = 0;
    } else {
      carsRef.current = spawnCars(track, DEMO_CAR_COUNT, rng);
    }
    ctrlSeedRef.current = seed;
    obstaclesRef.current = [];
    spawnRngRef.current = mulberry32(seed ^ 0x51f15e2b);
    spawnCooldownRef.current = 0.8 + Math.random() * 0.6;
  }, []);

  const spawnCarsOnly = useCallback(() => {
    if (evolvingRef.current) return;
    ctrlSeedRef.current = (Math.random() * 0xffffffff) >>> 0;
    carsRef.current = spawnCars(
      trackRef.current,
      DEMO_CAR_COUNT,
      mulberry32(ctrlSeedRef.current)
    );
  }, []);

  const startEvolution = useCallback(() => {
    evolvingRef.current = true;
    pausedRef.current = false;
    generationRef.current = 1;
    genTimeRef.current = 0;
    bestFitnessEverRef.current = 0;
    directionBlockStartRef.current = evolveRngRef.current() < 0.5;
    gensPerDirectionRef.current = pickGensPerDirectionBlock(evolveRngRef.current);
    syncTravelReverseForBlock();
    setEvolving(true);
    setPaused(false);
    const seed = (Date.now() ^ 0xdecafbad) >>> 0;
    trackRef.current = generateTrack(seed, CANVAS_W, CANVAS_H);
    const track = trackRef.current;
    const rng = mulberry32(seed ^ 0x9e3779b9);
    carsRef.current = spawnCarsAtStart(
      track,
      POPULATION_SIZE,
      rng,
      travelReverseRef.current
    );
    initRandomPopulation(carsRef.current, evolveRngRef.current);
    obstaclesRef.current = [];
    spawnRngRef.current = mulberry32(seed ^ 0x51f15e2b);
    lastMaxProgressRef.current = 0;
    stallProgressTimerRef.current = 0;
  }, []);

  const stopEvolution = useCallback(() => {
    evolvingRef.current = false;
    pausedRef.current = false;
    setEvolving(false);
    setPaused(false);
    carsRef.current = spawnCars(
      trackRef.current,
      DEMO_CAR_COUNT,
      mulberry32(ctrlSeedRef.current)
    );
  }, []);

  const togglePause = useCallback(() => {
    if (!evolvingRef.current) return;
    pausedRef.current = !pausedRef.current;
    setPaused(pausedRef.current);
  }, []);

  const finishGeneration = useCallback(() => {
    const cars = carsRef.current;
    const genDone = generationRef.current;
    const { best } = generationStats(cars);
    if (best > bestFitnessEverRef.current) bestFitnessEverRef.current = best;

    evolveNextGeneration(
      cars,
      evolveRngRef.current,
      genDone,
      best,
      bestFitnessEverRef.current
    );

    const seed = (genDone * 0x9e3779b1 ^ Date.now() ^ 0xa5a5a5a5) >>> 0;
    trackRef.current = generateTrack(seed, CANVAS_W, CANVAS_H);

    generationRef.current = genDone + 1;
    syncTravelReverseForBlock();

    const track = trackRef.current;
    const rng = evolveRngRef.current;
    for (let i = 0; i < cars.length; i++) {
      resetCarForGeneration(cars[i]!, track, i, POPULATION_SIZE, rng, travelReverseRef.current);
    }
    obstaclesRef.current = [];
    genTimeRef.current = 0;
    spawnRngRef.current = mulberry32(seed ^ 0x51f15e2b);
    lastMaxProgressRef.current = 0;
    stallProgressTimerRef.current = 0;
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const run = ++simLoopInstanceRef.current;

    const loop = (now: number) => {
      if (simLoopInstanceRef.current !== run) return;
      if (lastTimeRef.current == null) lastTimeRef.current = now;
      const dt = Math.min(0.045, (now - lastTimeRef.current) / 1000);
      lastTimeRef.current = now;

      const track = trackRef.current;
      const cars = carsRef.current;
      const isEvo = evolvingRef.current;
      const isPaused = pausedRef.current;
      const reverse = travelReverseRef.current;

      if (!isPaused) {
        const ctrlRng = mulberry32(ctrlSeedRef.current);
        const tSec = now / 1000;
        const hidden = hiddenBuf.current;

        if (OBSTACLES_ENABLED) {
          spawnCooldownRef.current -= dt;
          if (spawnCooldownRef.current <= 0) {
            obstaclesRef.current = pushObstacleSpawn(
              obstaclesRef.current,
              track,
              spawnRngRef.current
            );
            spawnCooldownRef.current = randomSpawnInterval(spawnRngRef.current);
          }
        }

        let obstacles = OBSTACLES_ENABLED ? obstaclesRef.current : [];

        for (let ci = 0; ci < cars.length; ci++) {
          const car = cars[ci]!;
          if (car.dead) continue;

          const input = isEvo
            ? neuralDrive(car, track, obstacles, hidden, reverse)
            : simpleController(car, ctrlRng, tSec);

          const steerSign = isEvo && reverse ? -1 : 1;
          stepCar(car, input, dt, track, steerSign);
          if (OBSTACLES_ENABLED) {
            obstacles = resolveObstacleHits(car, obstacles, (sec) => {
              car.penaltyAccrued += sec;
            });
          }

          if (isEvo) {
            accumulateEvolutionFitness(car, track, dt, reverse);
          }
          updateLapTiming(car, track, dt, isEvo ? reverse : false);
        }

        if (OBSTACLES_ENABLED) obstaclesRef.current = obstacles;

        if (isEvo) {
          genTimeRef.current += dt;
          let maxF = 0;
          for (let i = 0; i < cars.length; i++) {
            maxF = Math.max(maxF, cars[i]!.genFitness);
          }
          if (maxF > lastMaxProgressRef.current + PROGRESS_STALL_EPS) {
            lastMaxProgressRef.current = maxF;
            stallProgressTimerRef.current = 0;
          } else if (genTimeRef.current >= PROGRESS_STALL_MIN_GEN_SEC) {
            stallProgressTimerRef.current += dt;
          }

          const lapDone = countLapCompleters(cars);
          const hardCap = generationFallbackCapSec(generationRef.current);
          const allDead = cars.every((c) => c.dead);
          if (
            lapDone >= LAPS_DONE_TO_ADVANCE ||
            genTimeRef.current >= hardCap ||
            allDead ||
            stallProgressTimerRef.current >= PROGRESS_STALL_SEC
          ) {
            finishGeneration();
          }
        }
      }

      let hud: string[];
      let evoViz: { bestIndex: number; bestFitness: number } | null = null;
      let sensorIdx: number | null = null;

      let evolutionHardCap: {
        remainingSec: number;
        totalSec: number;
        lapCompleters: number;
        lapTarget: number;
      } | null = null;

      if (isEvo) {
        const { best, avg, bestIdx } = generationStats(cars);
        evoViz = { bestIndex: bestIdx, bestFitness: Math.max(best, 1e-6) };
        sensorIdx = bestIdx;
        const lapDone = countLapCompleters(cars);
        const dirLabel = reverse ? "mandated CW" : "mandated CCW";
        const kDir = gensPerDirectionRef.current;
        const idxInDirBlock = (generationRef.current - 1) % kDir;
        const gensLeftThisDir = kDir - idxInDirBlock;
        const hardCapHud = generationFallbackCapSec(generationRef.current);
        const fb = Math.max(0, hardCapHud - genTimeRef.current);
        evolutionHardCap = {
          remainingSec: fb,
          totalSec: hardCapHud,
          lapCompleters: lapDone,
          lapTarget: LAPS_DONE_TO_ADVANCE,
        };
        const stallLeft = Math.max(0, PROGRESS_STALL_SEC - stallProgressTimerRef.current);
        const stallHud =
          genTimeRef.current < PROGRESS_STALL_MIN_GEN_SEC
            ? `stall idle until ${PROGRESS_STALL_MIN_GEN_SEC}s gen time`
            : `no leader fitness gain · ${stallLeft.toFixed(0)}s until cut`;
        hud = [
          `EVOLUTION · gen ${generationRef.current} · ${lapDone}/${LAPS_DONE_TO_ADVANCE} laps · ${dirLabel} · ${gensLeftThisDir}/${kDir} gens this dir · net ±1`,
          `Fitness · best: ${best.toFixed(0)} · avg: ${avg.toFixed(0)} · ever: ${bestFitnessEverRef.current.toFixed(0)}`,
          stallHud,
        ];
      } else {
        hud = buildDemoHud(cars, obstaclesRef.current.length);
      }

      renderFrame(
        ctx,
        CANVAS_W,
        CANVAS_H,
        track,
        cars,
        OBSTACLES_ENABLED ? obstaclesRef.current : [],
        hud,
        {
          showSensors: true,
          evolutionViz: evoViz,
          sensorCarIndex: isEvo ? sensorIdx : null,
          raceReverse: isEvo ? reverse : false,
          evolutionHardCap,
        }
      );
      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => {
      simLoopInstanceRef.current++;
      cancelAnimationFrame(rafRef.current);
    };
  }, [finishGeneration]);

  return (
    <div className={styles.wrap}>
      <div className={styles.toolbar}>
        <button type="button" className={styles.btn} onClick={resetTrack}>
          Reset Track
        </button>
        <button type="button" className={styles.btnSecondary} onClick={spawnCarsOnly} disabled={evolving}>
          Spawn Cars
        </button>
        <button type="button" className={styles.btnEvo} onClick={startEvolution}>
          Start Evolution
        </button>
        <button type="button" className={styles.btnPause} onClick={togglePause} disabled={!evolving}>
          {paused ? "Resume" : "Pause"}
        </button>
        <button type="button" className={styles.btnStop} onClick={stopEvolution} disabled={!evolving}>
          Stop Evolution
        </button>
        <span className={styles.hint}>
          {evolving
            ? `${POPULATION_SIZE} nets · GA · ${paused ? "paused" : "running"}`
            : `${DEMO_CAR_COUNT} cars · demo drive`}
        </span>
      </div>
      <canvas
        ref={canvasRef}
        width={CANVAS_W}
        height={CANVAS_H}
        className={styles.canvas}
      />
    </div>
  );
}
