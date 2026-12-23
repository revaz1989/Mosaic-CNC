import type { Point } from "./model";

export function outline(path: string): Point[] {
  if (!/^M[^MZ]+Z$/.test(path)) return [];
  const pts = path
    .slice(1, -1)
    .split("L")
    .map((s) => s.split(",").map(Number) as Point);
  return pts.length >= 3 &&
    pts.every((p) => p.length === 2 && p.every(Number.isFinite))
    ? pts
    : [];
}
export function areaOf(r: Point[]) {
  return (
    Math.abs(
      r.reduce((a, [x, y], i) => {
        const q = r[(i + 1) % r.length];
        return a + x * q[1] - y * q[0];
      }, 0),
    ) / 2
  );
}
const cross = ([x, y]: Point, [u, v]: Point) => x * v - y * u;
const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
// Find a repeated, translated piece even when the DXF seam and direction vary.
// Require one representative per lattice site and a nearly solid unit cell.
export function pieceGrid(
  paths: string[],
): [number, number, number, number] | undefined {
  const n = paths.length;
  if (n < 3 || n > 64 || paths.join("").length > 350000) return;
  const rings = paths.map(outline);
  if (rings.some((r) => !r.length)) return;
  const anchors = rings.map((r) =>
    r.reduce(([x, y], [a, b]) => [Math.min(x, a), Math.min(y, b)] as Point, [
      Infinity,
      Infinity,
    ] as Point),
  );
  const signature = (r: Point[], i: number) =>
    [
      ...new Set(
        r.map((p) =>
          minus(p, anchors[i])
            .map((x) => Math.round(x * 100))
            .join(","),
        ),
      ),
    ]
      .sort()
      .join(";");
  const first = signature(rings[0], 0);
  if (!rings.every((r, i) => signature(r, i) === first)) return;
  const area = areaOf(rings[0]);
  if (!area) return;

  // A staggered tile may wrap one or more columns by a whole piece pitch.
  for (const axis of [0, 1]) {
    const other = 1 - axis;
    const columns = new Map<number, number[]>();
    for (const p of anchors) {
      const x = +p[axis].toFixed(3);
      const col = columns.get(x) ?? [];
      col.push(p[other]);
      columns.set(x, col);
    }
    const keys = [...columns.keys()].sort((a, b) => a - b);
    const rows = keys.map((x) => columns.get(x)!.sort((a, b) => a - b));
    const m = keys.length,
      k = rows[0].length;
    if (m < 2 || k < 2 || rows.some((r) => r.length !== k)) continue;
    const dx = keys[1] - keys[0],
      dy = rows[0][1] - rows[0][0],
      shift = rows[1][0] - rows[0][0];
    const mod = (v: number, d: number) => v - Math.round(v / d) * d;
    if (
      dx * dy < area * 0.9999 ||
      dx * dy > area * 1.04 ||
      rows.some(
        (r, i) =>
          Math.abs(keys[i] - keys[0] - dx * i) > 0.01 ||
          Math.abs(mod(r[0] - rows[0][0] - shift * i, dy)) > 0.01 ||
          r.some((y, j) => Math.abs(y - r[0] - dy * j) > 0.01),
      )
    )
      continue;
    const offset = mod(m * shift, k * dy);
    return axis === 0
      ? [dx * m, offset, 0, k * dy]
      : [k * dy, 0, offset, dx * m];
  }
  const diffs = new Map<string, { p: Point; count: number }>();
  for (const a of anchors)
    for (const b of anchors) {
      const p = minus(a, b);
      if (Math.abs(p[0]) + Math.abs(p[1]) < 0.01) continue;
      const key = p.map((x) => x.toFixed(2)).join(",");
      const entry = diffs.get(key) ?? { p, count: 0 };
      entry.count++;
      diffs.set(key, entry);
    }
  const steps = [...diffs.values()]
    .sort(
      (a, b) => b.count - a.count || Math.hypot(...a.p) - Math.hypot(...b.p),
    )
    .slice(0, 20)
    .map((e) => e.p);
  for (const u of steps)
    for (const v of steps) {
      const det = cross(u, v);
      if (
        u[0] <= 0 ||
        v[1] <= 0 ||
        Math.abs(u[0]) < Math.abs(v[0]) ||
        det < area * 0.9999 ||
        det > area * 1.04
      )
        continue;
      const coords = anchors.map((a) => {
        const p = minus(a, anchors[0]);
        return [cross(p, v) / det, cross(u, p) / det];
      });
      if (
        coords.some((c) => c.some((x) => Math.abs(x - Math.round(x)) > 0.001))
      )
        continue;
      const span = (i: number) =>
        Math.round(
          Math.max(...coords.map((c) => c[i])) -
            Math.min(...coords.map((c) => c[i])),
        ) + 1;
      const m = span(0),
        k = span(1);
      if (
        m * k !== n ||
        new Set(coords.map((c) => c.map(Math.round).join(","))).size !== n
      )
        continue;
      return [m * u[0], m * u[1], k * v[0], k * v[1]];
    }
}
