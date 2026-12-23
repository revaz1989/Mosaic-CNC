import { outline, areaOf } from "./lattice";
import type { Point } from "./model";
import type { nest } from "./nesting";
export type Plan = ReturnType<typeof nest>;
function distance(p: Point, a: Point, b: Point) {
  const x = b[0] - a[0],
    y = b[1] - a[1];
  const t = Math.max(
    0,
    Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1)),
  );
  return Math.hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y);
}
const cross = (a: Point, b: Point, p: Point) =>
  (b[0] - a[0]) * (p[1] - a[1]) - (p[0] - a[0]) * (b[1] - a[1]);
function inside([x, y]: Point, r: Point[]) {
  let yes = false;
  for (let i = 0; i < r.length; i++) {
    const a = r[i],
      b = r[(i + 1) % r.length];
    if (
      a[1] > y !== b[1] > y &&
      x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1])
    )
      yes = !yes;
  }
  return yes;
}
function bounds(r: Point[]) {
  const xs = r.map((p) => p[0]),
    ys = r.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
export function move(
  plan: Plan,
  index: number,
  dx: number,
  dy: number,
  turn: boolean,
  gap: number,
) {
  const ring = plan.placed[index];
  if (!ring || ![dx, dy, gap].every(Number.isFinite) || gap < 0) return;
  const [l, t, r, b] = bounds(ring),
    cx = (l + r) / 2,
    cy = (t + b) / 2;
  const next = ring.map(
    ([x, y]): Point => [
      (turn ? cx + cy - y : x) + dx,
      (turn ? cy + x - cx : y) + dy,
    ],
  );
  const [left, top, right, bottom] = bounds(next);
  if (
    left < gap / 2 ||
    top < gap / 2 ||
    right > plan.width - gap / 2 ||
    bottom > plan.height - gap / 2
  )
    return;
  const min = Math.max(1e-7, gap - 1e-7);
  for (const [i, other] of [...plan.placed, ...plan.holes].entries()) {
    if (i === index) continue;
    const [x, y, u, v] = bounds(other);
    if (
      x - right >= min ||
      y - bottom >= min ||
      left - u >= min ||
      top - v >= min
    )
      continue;
    if (inside(next[0], other) || inside(other[0], next)) return;
    for (let j = 0; j < next.length; j++) {
      const a = next[j],
        b = next[(j + 1) % next.length];
      for (let k = 0; k < other.length; k++) {
        const c = other[k],
          d = other[(k + 1) % other.length];
        if (
          (cross(a, b, c) * cross(a, b, d) < 0 &&
            cross(c, d, a) * cross(c, d, b) < 0) ||
          distance(a, c, d) < min ||
          distance(c, a, b) < min
        )
          return;
      }
    }
  }
  return {
    ...plan,
    moves: [
      ...plan.moves,
      [index, dx, dy, turn] as [number, number, number, boolean],
    ],
    placed: plan.placed.map((p, i) => (i === index ? next : p)),
  };
}

export function replay(
  plan: Plan,
  sheet: {
    moves?: [number, number, number, boolean][];
    rotate: boolean;
    gap: number;
  },
) {
  for (const [index, x, y, turn] of sheet.moves ?? []) {
    if (turn && !sheet.rotate) throw Error("rotation");
    const next = move(plan, index, x, y, turn, sheet.gap);
    if (!next) throw Error("placement");
    plan = next;
  }
  return plan;
}
// Align long straight edges and compare both outlines, allowing DXF arc sampling error.
export function matchesUnit(unit: string, paths: string[]) {
  const a = outline(unit);
  if (
    !a.length ||
    a.length > 1200 ||
    !paths.length ||
    paths.join("").length > 350000
  )
    return false;
  function edges(r: Point[]) {
    return r
      .map(([x, y], i) => {
        const [u, v] = r[(i + 1) % r.length];
        return {
          x,
          y,
          u,
          v,
          len: Math.hypot(u - x, v - y),
          angle: Math.atan2(v - y, u - x),
        };
      })
      .sort((a, b) => b.len - a.len);
  }
  const e = edges(a)[0];
  const near = (p: Point[], q: Point[]) =>
    p.every((v) =>
      q.some((w, j) => distance(v, w, q[(j + 1) % q.length]) < 0.08),
    );
  return paths.every((path) => {
    const b = outline(path);
    if (
      !b.length ||
      b.length > 1200 ||
      Math.abs(areaOf(b) - areaOf(a)) > areaOf(a) * 0.0005
    )
      return false;
    for (const f of edges(b).slice(0, 12)) {
      if (Math.abs(e.len - f.len) > 0.08) continue;
      for (const reverse of [true, false]) {
        const angle = f.angle - e.angle + (reverse ? Math.PI : 0),
          s = Math.sin(angle),
          c = Math.cos(angle);
        const p = a.map(
          ([x, y]): Point => [
            (reverse ? f.u : f.x) + (x - e.x) * c - (y - e.y) * s,
            (reverse ? f.v : f.y) + (x - e.x) * s + (y - e.y) * c,
          ],
        );
        if (near(p, b) && near(b, p)) return true;
      }
    }
    return false;
  });
}

export function unitCopies(unit: string, paths: string[]) {
  const ring = outline(unit);
  if (!ring.length || !paths.length || paths.join("").length > 350000)
    throw Error("unit");
  const mirrored =
    "M" + ring.map(([x, y]) => [-x, y].join(",")).join("L") + "Z";
  return paths.map((path) => {
    if (matchesUnit(unit, [path])) return unit;
    if (matchesUnit(mirrored, [path])) return mirrored;
    throw Error("mismatch");
  });
}
