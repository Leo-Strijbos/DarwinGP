import { buildTrackArc } from "@/lib/track/arc";
import { vec2, type Vec2 } from "@/lib/math/vec2";
import { closedPolylineSelfIntersects } from "@/lib/track/polylineIntersect";
import type { Segment, StartFinishLine, Track } from "@/lib/track/types";

/**
 * Applied to validated half-width so inner/outer are built wider. Naively increasing
 * the shrink-loop seed still collapsed to a similar narrow band; this multiplier
 * widens the lane that is actually checked and stored on the track.
 */
const LANE_HALF_WIDTH_DISPLAY_MULT = 1.68;

/** Mulberry32 PRNG */
function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function catmullRom(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

function polygonAreaSigned(pts: Vec2[]): number {
  let a = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    a += pts[i]!.x * pts[j]!.y - pts[j]!.x * pts[i]!.y;
  }
  return a * 0.5;
}

/** Scale arbitrary control blob to fill canvas; force CCW winding. */
function fitControlPointsToCanvas(raw: Vec2[], w: number, h: number): Vec2[] {
  const cx = w * 0.5;
  const cy = h * 0.5;
  let minX = raw[0]!.x;
  let maxX = raw[0]!.x;
  let minY = raw[0]!.y;
  let maxY = raw[0]!.y;
  for (const p of raw) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const padX = w * 0.026;
  const padY = h * 0.026;
  const spanX = Math.max(1e-3, maxX - minX);
  const spanY = Math.max(1e-3, maxY - minY);
  const sx = (w - 2 * padX) / spanX;
  const sy = (h - 2 * padY) / spanY;
  const s = Math.min(sx, sy);
  const mx = (minX + maxX) * 0.5;
  const my = (minY + maxY) * 0.5;
  const pts = raw.map((p) => ({
    x: cx + (p.x - mx) * s,
    y: cy + (p.y - my) * s,
  }));
  if (polygonAreaSigned(pts) < 0) pts.reverse();
  return pts;
}

/**
 * Star-shaped polar loop: vertices at equal angles, radius = rich harmonics.
 * Control polygon is simple; spline is still validated afterward.
 */
function buildPolarHarmonicControl(
  rng: () => number,
  w: number,
  h: number,
  wobbleScale: number
): Vec2[] {
  const cx = w * 0.5 + (rng() - 0.5) * w * 0.08;
  const cy = h * 0.5 + (rng() - 0.5) * h * 0.08;
  const smin = Math.min(w, h);
  const ws = wobbleScale;
  const R0 = smin * (0.11 + rng() * 0.09);
  const p2 = rng() * Math.PI * 2;
  const p3 = rng() * Math.PI * 2;
  const p4 = rng() * Math.PI * 2;
  const p5 = rng() * Math.PI * 2;
  const p6 = rng() * Math.PI * 2;
  const p7 = rng() * Math.PI * 2;
  const n = 44 + Math.floor(rng() * 18);
  const raw: Vec2[] = [];
  const a2 = 0.2 * ws;
  const a3 = 0.16 * ws;
  const a4 = 0.12 * ws;
  const a5 = 0.09 * ws;
  const a6 = 0.07 * ws;
  const a7 = 0.05 * ws;
  const rMin = smin * 0.065;
  const rMax = smin * 0.5;
  for (let i = 0; i < n; i++) {
    const theta = (i / n) * Math.PI * 2;
    const rRel =
      1 +
      a2 * Math.sin(2 * theta + p2) +
      a3 * Math.sin(3 * theta + p3) +
      a4 * Math.sin(5 * theta + p4) +
      a5 * Math.sin(7 * theta + p5) +
      a6 * Math.sin(11 * theta + p6) +
      a7 * Math.sin(13 * theta + p7);
    const r = Math.min(rMax, Math.max(rMin, R0 * Math.max(0.52, rRel)));
    raw.push({ x: cx + r * Math.cos(theta), y: cy + r * Math.sin(theta) });
  }
  return fitControlPointsToCanvas(raw, w, h);
}

/**
 * Lissajous-style closed curve: large backbone + low/mid/high components with
 * different frequencies on x vs y so the path snakes instead of staying oval.
 * `wobbleScale` backs off until self-intersection checks pass.
 */
function buildSnakingControlPoints(
  rng: () => number,
  w: number,
  h: number,
  wobbleScale: number
): Vec2[] {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const smin = Math.min(w, h);
  const ws = wobbleScale;

  const R0 = smin * (0.15 + rng() * 0.12);

  const Rlow = smin * (0.12 + rng() * 0.14) * ws;
  const flow = 2 + Math.floor(rng() * 4);
  const alow = rng() * Math.PI * 2;

  const Rmid = smin * (0.07 + rng() * 0.1) * ws;
  const fx2 = 4 + Math.floor(rng() * 6);
  const fy2 = fx2 + 1 + Math.floor(rng() * 5);
  const amx = rng() * Math.PI * 2;
  const amy = rng() * Math.PI * 2;

  const Rhi = smin * (0.034 + rng() * 0.07) * ws;
  const fx3 = 7 + Math.floor(rng() * 9);
  const fy3 = fx3 + 2 + Math.floor(rng() * 7);
  const ahx = rng() * Math.PI * 2;
  const ahy = rng() * Math.PI * 2;

  const Renv = smin * (0.045 + rng() * 0.07) * ws;
  const fenv = 1 + Math.floor(rng() * 2);
  const envPh = rng() * Math.PI * 2;

  const n = 38 + Math.floor(rng() * 14);
  const raw: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const env = 0.48 + 0.52 * Math.sin(fenv * t + envPh);
    const x =
      cx +
      R0 * Math.cos(t) +
      Rlow * Math.cos(flow * t + alow) +
      (Rmid * Math.cos(fx2 * t + amx) + Renv * Math.cos((fx2 + 3) * t + amx * 0.5)) *
        env +
      Rhi * Math.cos(fx3 * t + ahx);
    const y =
      cy +
      R0 * Math.sin(t) +
      Rlow * Math.sin(flow * t + alow) +
      (Rmid * Math.sin(fy2 * t + amy) + Renv * Math.sin((fy2 + 2) * t + amy * 0.5)) *
        env +
      Rhi * Math.sin(fy3 * t + ahy);
    raw.push({ x, y });
  }

  return fitControlPointsToCanvas(raw, w, h);
}

function sampleClosedSpline(control: Vec2[], samples: number): Vec2[] {
  const n = control.length;
  const out: Vec2[] = [];
  const segs = n;
  const perSeg = samples / segs;
  for (let i = 0; i < segs; i++) {
    const p0 = control[(i - 1 + n) % n]!;
    const p1 = control[i]!;
    const p2 = control[(i + 1) % n]!;
    const p3 = control[(i + 2) % n]!;
    const steps = Math.ceil(perSeg);
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      out.push(catmullRom(p0, p1, p2, p3, t));
    }
  }
  return out;
}

function curvatureAt(center: Vec2[], i: number): number {
  const n = center.length;
  const p0 = center[(i - 1 + n) % n]!;
  const p1 = center[i]!;
  const p2 = center[(i + 1) % n]!;
  const v1 = vec2.norm(vec2.sub(p1, p0));
  const v2 = vec2.norm(vec2.sub(p2, p1));
  const cross = v1.x * v2.y - v1.y * v2.x;
  const dot = Math.max(-1, Math.min(1, vec2.dot(v1, v2)));
  return Math.abs(Math.atan2(cross, dot));
}

function buildBoundaries(
  centerline: Vec2[],
  halfWidth: number,
  pinchScale: number
): { inner: Vec2[]; outer: Vec2[] } {
  const inner: Vec2[] = [];
  const outer: Vec2[] = [];
  const n = centerline.length;
  for (let i = 0; i < n; i++) {
    const prev = centerline[(i - 1 + n) % n]!;
    const next = centerline[(i + 1) % n]!;
    const tang = vec2.norm(vec2.sub(next, prev));
    const left = vec2.perpLeft(tang);
    const k = curvatureAt(centerline, i);
    const pinch = Math.min(18, k * halfWidth * pinchScale);
    const wIn = halfWidth + pinch;
    const wOut = halfWidth;
    const c = centerline[i]!;
    inner.push(vec2.add(c, vec2.scale(left, wIn)));
    outer.push(vec2.sub(c, vec2.scale(left, wOut)));
  }
  return { inner, outer };
}

function buildBarriers(center: Vec2[], halfWidth: number, rng: () => number): Segment[] {
  const barriers: Segment[] = [];
  const n = center.length;
  const step = Math.max(1, Math.floor(n / 120));
  for (let i = 0; i < n; i += step) {
    const k = curvatureAt(center, i);
    if (k < 0.32) continue;
    const p = center[i]!;
    const t = vec2.norm(vec2.sub(center[(i + 1) % n]!, center[(i - 1 + n) % n]!));
    const left = vec2.perpLeft(t);
    const base = vec2.add(p, vec2.scale(left, halfWidth * 0.92));
    const chord = vec2.scale(t, halfWidth * (0.55 + rng() * 0.25));
    barriers.push({
      a: vec2.sub(base, chord),
      b: vec2.add(base, chord),
    });
  }
  return barriers;
}

function buildStartFinish(centerline: Vec2[], inner: Vec2[], outer: Vec2[]): StartFinishLine {
  const n = centerline.length;
  const p0 = centerline[0]!;
  const p1 = centerline[1 % n]!;
  const tangent = vec2.norm(vec2.sub(p1, p0));
  return {
    inner: inner[0]!,
    outer: outer[0]!,
    tangent,
  };
}

/** Smooth ellipse + tiny radial jitter; geometry stays simple. */
function buildFallbackControlPoints(rng: () => number, w: number, h: number): Vec2[] {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const smin = Math.min(w, h);
  const a = smin * (0.4 + rng() * 0.08);
  const b = smin * (0.3 + rng() * 0.1);
  const rot = rng() * Math.PI * 2;
  const cr = Math.cos(rot);
  const sr = Math.sin(rot);
  const n = 28;
  const pts: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const noise = 1 + (rng() - 0.5) * 0.04;
    const ex = a * Math.cos(t) * noise;
    const ey = b * Math.sin(t) * noise;
    const x = cx + ex * cr - ey * sr;
    const y = cy + ex * sr + ey * cr;
    pts.push({ x, y });
  }
  if (polygonAreaSigned(pts) < 0) pts.reverse();
  return pts;
}

function tryBuildValidatedTrack(
  rng: () => number,
  width: number,
  height: number,
  wobbleScale: number
): Track | null {
  const control =
    rng() < 0.48
      ? buildPolarHarmonicControl(rng, width, height, wobbleScale)
      : buildSnakingControlPoints(rng, width, height, wobbleScale);
  const centerline = sampleClosedSpline(control, 700);
  if (closedPolylineSelfIntersects(centerline)) return null;

  const smin = Math.min(width, height);
  let halfWidth = smin * (0.066 + rng() * 0.036);
  const pinchScale = 0.38;

  for (let shrink = 0; shrink < 28; shrink++) {
    const laneHalf = halfWidth * LANE_HALF_WIDTH_DISPLAY_MULT;
    const { inner, outer } = buildBoundaries(centerline, laneHalf, pinchScale);
    if (
      !closedPolylineSelfIntersects(inner) &&
      !closedPolylineSelfIntersects(outer)
    ) {
      const barriers = buildBarriers(centerline, laneHalf, rng);
      const arc = buildTrackArc(centerline);
      const startFinish = buildStartFinish(centerline, inner, outer);
      return {
        centerline,
        outer,
        inner,
        barriers,
        halfWidth: laneHalf,
        arc,
        startFinish,
      };
    }
    halfWidth *= 0.94;
    if (halfWidth < 12) break;
  }

  return null;
}

export function generateTrack(seed: number, width = 900, height = 600): Track {
  const maxAttempts = 110;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const rng = mulberry32((seed ^ 0x85ebca6b ^ (attempt * 0x9e3779b1)) >>> 0);
    const wobbleScale = Math.max(0.06, 0.978 ** attempt);
    const track = tryBuildValidatedTrack(rng, width, height, wobbleScale);
    if (track) return track;
  }

  const rng = mulberry32(seed >>> 0);
  for (let fb = 0; fb < 24; fb++) {
    const control = buildFallbackControlPoints(rng, width, height);
    const centerline = sampleClosedSpline(control, 560);
    if (closedPolylineSelfIntersects(centerline)) continue;
    let halfWidth = Math.min(width, height) * 0.072;
    for (let shrink = 0; shrink < 20; shrink++) {
      const laneHalf = halfWidth * LANE_HALF_WIDTH_DISPLAY_MULT;
      const { inner, outer } = buildBoundaries(centerline, laneHalf, 0.32);
      if (
        !closedPolylineSelfIntersects(inner) &&
        !closedPolylineSelfIntersects(outer)
      ) {
        const barriers = buildBarriers(centerline, laneHalf, rng);
        return {
          centerline,
          outer,
          inner,
          barriers,
          halfWidth: laneHalf,
          arc: buildTrackArc(centerline),
          startFinish: buildStartFinish(centerline, inner, outer),
        };
      }
      halfWidth *= 0.93;
    }
  }

  const rngF = mulberry32(seed >>> 0);
  let centerline = sampleClosedSpline(buildFallbackControlPoints(rngF, width, height), 400);
  if (closedPolylineSelfIntersects(centerline)) {
    const cx = width * 0.5;
    const cy = height * 0.5;
    const r = Math.min(width, height) * 0.41;
    const circle: Vec2[] = Array.from({ length: 32 }, (_, i) => {
      const t = (i / 32) * Math.PI * 2;
      return { x: cx + r * Math.cos(t), y: cy + r * Math.sin(t) };
    });
    centerline = sampleClosedSpline(circle, 360);
  }

  const rngLast = mulberry32((seed + 1) >>> 0);
  let hw = 42;
  for (let k = 0; k < 32; k++) {
    const laneHalf = hw * LANE_HALF_WIDTH_DISPLAY_MULT;
    const { inner, outer } = buildBoundaries(centerline, laneHalf, 0.22);
    if (
      !closedPolylineSelfIntersects(centerline) &&
      !closedPolylineSelfIntersects(inner) &&
      !closedPolylineSelfIntersects(outer)
    ) {
      return {
        centerline,
        outer,
        inner,
        barriers: buildBarriers(centerline, laneHalf, rngLast),
        halfWidth: laneHalf,
        arc: buildTrackArc(centerline),
        startFinish: buildStartFinish(centerline, inner, outer),
      };
    }
    hw *= 0.9;
  }

  throw new Error("generateTrack: could not build a simple circuit");
}
