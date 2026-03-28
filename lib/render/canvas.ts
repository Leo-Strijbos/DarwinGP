import type { Car } from "@/lib/car/types";
import type { Obstacle } from "@/lib/obstacles";
import { vec2 } from "@/lib/math/vec2";
import { DEFAULT_SENSOR_ANGLES, readDistanceSensors } from "@/lib/sensors";
import type { Track } from "@/lib/track/types";

function drawGlowLine(
  ctx: CanvasRenderingContext2D,
  points: { x: number; y: number }[],
  closed: boolean,
  stroke: string,
  lineWidth: number,
  glow: string
) {
  ctx.save();
  ctx.shadowBlur = 18;
  ctx.shadowColor = glow;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(points[0]!.x, points[0]!.y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i]!.x, points[i]!.y);
  if (closed) ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function drawBarriers(ctx: CanvasRenderingContext2D, track: Track) {
  ctx.save();
  ctx.shadowBlur = 10;
  ctx.shadowColor = "rgba(255, 0, 170, 0.6)";
  ctx.strokeStyle = "rgba(255, 80, 200, 0.95)";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  for (const s of track.barriers) {
    ctx.beginPath();
    ctx.moveTo(s.a.x, s.a.y);
    ctx.lineTo(s.b.x, s.b.y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawStartFinish(
  ctx: CanvasRenderingContext2D,
  track: Track,
  raceReverse: boolean
) {
  const { inner, outer, tangent } = track.startFinish;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.shadowBlur = 22;
  ctx.shadowColor = "rgba(255, 40, 60, 0.75)";
  ctx.strokeStyle = "rgba(255, 55, 75, 0.98)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(inner.x, inner.y);
  ctx.lineTo(outer.x, outer.y);
  ctx.stroke();
  ctx.restore();

  const mid = vec2.scale(vec2.add(inner, outer), 0.5);
  const labelOff = vec2.scale(vec2.perpLeft(tangent), -20);
  const lp = vec2.add(mid, labelOff);
  ctx.save();
  ctx.font = "11px var(--font-geist-mono), ui-monospace, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(255, 120, 130, 0.95)";
  ctx.shadowBlur = 10;
  ctx.shadowColor = "rgba(255, 0, 40, 0.55)";
  ctx.fillText("START / FINISH", lp.x, lp.y);
  ctx.restore();

  const raceDir = raceReverse ? vec2.scale(tangent, -1) : tangent;
  const perp = vec2.norm(vec2.perpLeft(raceDir));
  /** Infield side, well clear of the kerb. */
  const gapFromLine = 56;
  const origin = vec2.add(mid, vec2.scale(perp, gapFromLine));
  const shaftBack = 12;
  const neck = 7;
  const tip = 20;
  const headHalfW = 7;
  const tail = vec2.sub(origin, vec2.scale(raceDir, shaftBack));
  const neckPt = vec2.add(origin, vec2.scale(raceDir, neck));
  const tipPt = vec2.add(origin, vec2.scale(raceDir, tip));
  const wingL = vec2.add(neckPt, vec2.scale(perp, headHalfW));
  const wingR = vec2.sub(neckPt, vec2.scale(perp, headHalfW));

  ctx.save();
  ctx.shadowBlur = 14;
  ctx.shadowColor = "rgba(0, 255, 220, 0.45)";
  ctx.strokeStyle = "rgba(160, 255, 240, 0.95)";
  ctx.lineWidth = 2.25;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(tail.x, tail.y);
  ctx.lineTo(neckPt.x, neckPt.y);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(tipPt.x, tipPt.y);
  ctx.lineTo(wingL.x, wingL.y);
  ctx.moveTo(tipPt.x, tipPt.y);
  ctx.lineTo(wingR.x, wingR.y);
  ctx.stroke();
  ctx.restore();
}

function drawObstacles(ctx: CanvasRenderingContext2D, obstacles: Obstacle[]) {
  ctx.save();
  for (const o of obstacles) {
    ctx.beginPath();
    ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 180, 40, 0.35)";
    ctx.shadowBlur = 20;
    ctx.shadowColor = "rgba(255, 200, 60, 0.7)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 220, 120, 0.95)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

function drawCar(
  ctx: CanvasRenderingContext2D,
  car: Car,
  opts?: { alpha?: number; highlight?: boolean }
) {
  const { x, y, heading, length, width, color } = car;
  const halfL = length * 0.5;
  const halfW = width * 0.5;
  const forward = vec2.fromAngle(heading);
  const left = vec2.perpLeft(forward);
  const tip = vec2.add({ x, y }, vec2.scale(forward, halfL));
  const backL = vec2.sub({ x, y }, vec2.scale(forward, halfL * 0.65));
  const bl = vec2.add(backL, vec2.scale(left, halfW));
  const br = vec2.sub(backL, vec2.scale(left, halfW));

  const alpha = opts?.alpha ?? 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.shadowBlur = 16;
  ctx.shadowColor = color;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.lineTo(bl.x, bl.y);
  ctx.lineTo(br.x, br.y);
  ctx.closePath();
  ctx.fill();
  if (opts?.highlight) {
    ctx.shadowBlur = 24;
    ctx.shadowColor = "rgba(255, 230, 120, 0.9)";
    ctx.strokeStyle = "rgba(255, 240, 160, 0.98)";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  ctx.restore();
}

function drawSensorRays(
  ctx: CanvasRenderingContext2D,
  car: Car,
  track: Track,
  obstacles: Obstacle[]
) {
  const origin = { x: car.x, y: car.y };
  const readings = readDistanceSensors(
    track,
    obstacles,
    origin,
    car.heading,
    DEFAULT_SENSOR_ANGLES
  );
  ctx.save();
  ctx.strokeStyle = "rgba(120, 220, 255, 0.35)";
  ctx.lineWidth = 1;
  for (const r of readings) {
    const d = vec2.scale(vec2.fromAngle(r.angle), r.distance);
    ctx.beginPath();
    ctx.moveTo(origin.x, origin.y);
    ctx.lineTo(origin.x + d.x, origin.y + d.y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHud(ctx: CanvasRenderingContext2D, lines: string[]) {
  ctx.save();
  ctx.font = "12px var(--font-geist-mono), ui-monospace, monospace";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  let y = 10;
  for (const line of lines) {
    ctx.fillStyle = "rgba(5, 10, 20, 0.75)";
    ctx.fillRect(12, y - 2, ctx.measureText(line).width + 10, 16);
    ctx.fillStyle = "rgba(200, 255, 245, 0.92)";
    ctx.shadowBlur = 6;
    ctx.shadowColor = "rgba(0, 255, 200, 0.35)";
    ctx.fillText(line, 16, y);
    y += 17;
  }
  ctx.restore();
}

function drawEvolutionHardCap(
  ctx: CanvasRenderingContext2D,
  width: number,
  opts: {
    remainingSec: number;
    totalSec: number;
    lapCompleters: number;
    lapTarget: number;
  }
) {
  const pad = 14;
  const x = width - pad;
  const mono = "var(--font-geist-mono), ui-monospace, monospace";
  const rem = Math.max(0, opts.remainingSec);
  const tot = Math.max(0, opts.totalSec);

  ctx.save();
  ctx.textAlign = "right";
  ctx.textBaseline = "top";

  const title = "HARD CAP";
  const big = rem.toFixed(0);
  const sub = `seconds left · max ${tot.toFixed(0)} s`;
  const lapsLine = `Cars finished lap: ${opts.lapCompleters} / ${opts.lapTarget}`;

  ctx.font = `800 15px ${mono}`;
  const twTitle = ctx.measureText(title).width;
  ctx.font = `900 52px ${mono}`;
  const twBig = ctx.measureText(big).width;
  const mNum = ctx.measureText(big);
  const numH =
    (mNum.actualBoundingBoxAscent ?? 38) + (mNum.actualBoundingBoxDescent ?? 10);
  ctx.font = `700 15px ${mono}`;
  const twSub = ctx.measureText(sub).width;
  ctx.font = `700 14px ${mono}`;
  const twLaps = ctx.measureText(lapsLine).width;
  const boxW = Math.ceil(Math.max(twTitle, twBig, twSub, twLaps) + 36);
  const gapAfterNum = 5;
  const boxH = Math.ceil(16 + 20 + numH + gapAfterNum + 18 + 20 + 14);
  const bx = width - pad - boxW + 6;

  ctx.fillStyle = "rgba(2, 8, 18, 0.94)";
  ctx.fillRect(bx, 6, boxW, boxH);
  ctx.strokeStyle = "rgba(0, 255, 200, 0.65)";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(bx + 1.25, 7.25, boxW - 2.5, boxH - 2.5);

  let y = 16;
  ctx.shadowBlur = 0;
  ctx.fillStyle = "rgba(100, 255, 210, 0.95)";
  ctx.font = `800 15px ${mono}`;
  ctx.fillText(title, x, y);
  y += 20;

  ctx.font = `900 52px ${mono}`;
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(0, 0, 0, 0.88)";
  ctx.lineJoin = "round";
  ctx.strokeText(big, x, y);
  ctx.shadowBlur = 20;
  ctx.shadowColor = "rgba(255, 210, 60, 0.65)";
  ctx.fillStyle = "rgba(255, 248, 130, 1)";
  ctx.fillText(big, x, y);
  ctx.shadowBlur = 0;
  y += numH + gapAfterNum;

  ctx.fillStyle = "rgba(210, 255, 245, 0.95)";
  ctx.font = `700 15px ${mono}`;
  ctx.fillText(sub, x, y);
  y += 20;

  ctx.fillStyle = "rgba(160, 235, 255, 0.92)";
  ctx.font = `700 14px ${mono}`;
  ctx.fillText(lapsLine, x, y);

  ctx.restore();
}

export type EvolutionViz = {
  bestIndex: number;
  bestFitness: number;
};

export type RenderOptions = {
  showSensors?: boolean;
  /** When set, fade cars by fitness; highlight bestIndex. */
  evolutionViz?: EvolutionViz | null;
  /** Draw sensor fan only for this car index (e.g. best); omit for none. */
  sensorCarIndex?: number | null;
  /** Mandated lap direction: false = with centerline index, true = reverse (arrow + lap rules). */
  raceReverse?: boolean;
  /** Large top-right evolution panel: hard cap + lap finish count. */
  evolutionHardCap?: {
    remainingSec: number;
    totalSec: number;
    lapCompleters: number;
    lapTarget: number;
  } | null;
};

export function renderFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  track: Track,
  cars: Car[],
  obstacles: Obstacle[],
  hudLines: string[],
  options: RenderOptions = {}
) {
  ctx.fillStyle = "#05060d";
  ctx.fillRect(0, 0, width, height);

  const gridStep = 48;
  ctx.strokeStyle = "rgba(20, 40, 80, 0.25)";
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= width; gx += gridStep) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, height);
    ctx.stroke();
  }
  for (let gy = 0; gy <= height; gy += gridStep) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(width, gy);
    ctx.stroke();
  }

  drawGlowLine(ctx, track.outer, true, "rgba(0, 255, 200, 0.9)", 3, "rgba(0, 255, 200, 0.55)");
  drawGlowLine(ctx, track.inner, true, "rgba(0, 255, 200, 0.75)", 2.5, "rgba(0, 255, 200, 0.45)");
  drawBarriers(ctx, track);
  drawGlowLine(
    ctx,
    track.centerline,
    true,
    "rgba(0, 200, 255, 0.12)",
    1,
    "rgba(0, 200, 255, 0.2)"
  );
  drawStartFinish(ctx, track, options.raceReverse ?? false);
  drawObstacles(ctx, obstacles);

  if (options.showSensors) {
    const si = options.sensorCarIndex;
    if (si != null && si >= 0 && si < cars.length) {
      drawSensorRays(ctx, cars[si]!, track, obstacles);
    } else if (si == null) {
      for (const car of cars) drawSensorRays(ctx, car, track, obstacles);
    }
  }

  const evo = options.evolutionViz;
  for (let i = 0; i < cars.length; i++) {
    const car = cars[i]!;
    let alpha = 1;
    let highlight = false;
    if (evo && evo.bestFitness > 1e-6) {
      const t = Math.sqrt(Math.min(1, car.genFitness / evo.bestFitness));
      alpha = car.dead ? 0.14 : 0.22 + 0.76 * t;
      highlight = i === evo.bestIndex;
    } else if (car.dead) {
      alpha = 0.12;
    }
    drawCar(ctx, car, { alpha, highlight });
  }
  drawHud(ctx, hudLines);

  const cap = options.evolutionHardCap;
  if (cap) {
    drawEvolutionHardCap(ctx, width, cap);
  }
}
