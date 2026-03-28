import type { Vec2 } from "@/lib/math/vec2";

export type Segment = { a: Vec2; b: Vec2 };

export type TrackArc = {
  segLen: number[];
  edgeStart: number[];
  totalLength: number;
};

/** Start/finish: segment across the track at centerline origin (index 0). */
export type StartFinishLine = {
  inner: Vec2;
  outer: Vec2;
  /** Unit tangent along race direction (toward increasing centerline index). */
  tangent: Vec2;
};

/** Closed polylines: centerline CCW; outer/inner match that traversal. */
export type Track = {
  centerline: Vec2[];
  outer: Vec2[];
  inner: Vec2[];
  /** Extra wall segments (e.g. corner blocks) included in ray tests and collision. */
  barriers: Segment[];
  halfWidth: number;
  arc: TrackArc;
  startFinish: StartFinishLine;
};
