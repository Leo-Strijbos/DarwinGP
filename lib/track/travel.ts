/** Arc-length deltas and lap seam crossing for CCW polyline (+) vs reverse travel (−). */

export function unwrapArcDelta(prev: number, s: number, L: number, reverse: boolean): number {
  let ds = reverse ? prev - s : s - prev;
  if (ds < -L * 0.5) ds += L;
  if (ds > L * 0.5) ds -= L;
  return ds;
}

export function lapCrossedFinish(prev: number, s: number, L: number, reverse: boolean): boolean {
  if (reverse) return prev < L * 0.48 && s > L * 0.52;
  return prev > L * 0.52 && s < L * 0.48;
}

/** Crossed the start/finish seam the wrong way (no lap credit; may be blocked). */
export function wrongWayFinishCross(prev: number, s: number, L: number, reverse: boolean): boolean {
  if (reverse) return prev > L * 0.52 && s < L * 0.48;
  return prev < L * 0.48 && s > L * 0.52;
}
