export type Vec2 = { x: number; y: number };

export const vec2 = {
  add(a: Vec2, b: Vec2): Vec2 {
    return { x: a.x + b.x, y: a.y + b.y };
  },
  sub(a: Vec2, b: Vec2): Vec2 {
    return { x: a.x - b.x, y: a.y - b.y };
  },
  scale(v: Vec2, s: number): Vec2 {
    return { x: v.x * s, y: v.y * s };
  },
  dot(a: Vec2, b: Vec2): number {
    return a.x * b.x + a.y * b.y;
  },
  cross(a: Vec2, b: Vec2): number {
    return a.x * b.y - a.y * b.x;
  },
  len(v: Vec2): number {
    return Math.hypot(v.x, v.y);
  },
  norm(v: Vec2): Vec2 {
    const l = Math.hypot(v.x, v.y);
    if (l < 1e-12) return { x: 0, y: 0 };
    return { x: v.x / l, y: v.y / l };
  },
  perpLeft(t: Vec2): Vec2 {
    return { x: -t.y, y: t.x };
  },
  angle(v: Vec2): number {
    return Math.atan2(v.y, v.x);
  },
  fromAngle(a: number): Vec2 {
    return { x: Math.cos(a), y: Math.sin(a) };
  },
  dist(a: Vec2, b: Vec2): number {
    return Math.hypot(a.x - b.x, a.y - b.y);
  },
};
