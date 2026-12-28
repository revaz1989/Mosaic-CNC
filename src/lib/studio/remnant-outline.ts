import { areaOf, outline } from "./lattice";
import type { Point } from "./model";

export async function readOutline(text: string) {
  const { scanDesign } = await import("./import");
  const scan = scanDesign({
    kind: "dxf",
    unit: "auto",
    filename: "remnant.dxf",
    text,
  });
  const piece = scan.pieces[0];
  if (
    (scan.unit && scan.unit !== "mm") ||
    scan.pieces.length !== 1 ||
    piece.excluded ||
    scan.issues.some((i) => i !== "layer" && i !== "units")
  )
    throw Error("DXF");
  const ring = outline(piece.d);
  if (!ring.length) throw Error("DXF");
  if (ring[0].every((v, i) => v === ring.at(-1)![i])) ring.pop();
  const x = Math.min(...ring.map((p) => p[0])),
    y = Math.min(...ring.map((p) => p[1]));
  return ring.map(
    ([a, b]): Point => [+(a - x).toFixed(5), +(b - y).toFixed(5)],
  );
}
function side([x, y]: Point, [a, b]: Point, [c, d]: Point) {
  return (a - x) * (d - y) - (b - y) * (c - x);
}
// Split the complement at vertex x coordinates. Each forbidden trapezoid
// remains convex for both scan directions of the existing nesting engine.
export function exclusions(
  points: Point[],
  w: number,
  h: number,
  area: number,
) {
  if (
    points.length < 3 ||
    points.length > 512 ||
    points.some(
      ([x, y]) => !Number.isFinite(x + y) || x < 0 || y < 0 || x > w || y > h,
    )
  )
    throw Error("bounds");
  const edges = points.map((p, i) => [p, points[(i + 1) % points.length]]);
  for (const [i, [a, b]] of edges.entries()) {
    const c = edges[(i + 1) % edges.length][1];
    if (
      Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.00001 ||
      (Math.abs(side(a, b, c)) < 1e-8 &&
        (a[0] - b[0]) * (c[0] - b[0]) + (a[1] - b[1]) * (c[1] - b[1]) > 0)
    )
      throw Error("invalid");
    for (let j = i + 2; j < edges.length; j++) {
      if (!i && j === edges.length - 1) continue;
      const [u, v] = edges[j];
      if (
        [0, 1].some(
          (k) =>
            Math.max(a[k], b[k]) < Math.min(u[k], v[k]) ||
            Math.min(a[k], b[k]) > Math.max(u[k], v[k]),
        )
      )
        continue;
      if (
        side(a, b, u) * side(a, b, v) <= 0 &&
        side(u, v, a) * side(u, v, b) <= 0
      )
        throw Error("cross");
    }
  }
  const net = areaOf(points);
  if (!net || Math.abs(net - area * 1e6) > 50.000001) throw Error("area");
  const xs = [...new Set([0, w, ...points.map((p) => p[0])])].sort(
    (a, b) => a - b,
  );
  const holes: Point[][] = [];
  for (let i = 1; i < xs.length; i++) {
    const a = xs[i - 1],
      b = xs[i],
      mid = (a + b) / 2;
    const lines = edges
      .filter(([p, q]) => p[0] > mid !== q[0] > mid)
      .map(
        ([[x, y], [u, v]]) =>
          (t: number) =>
            Math.min(h, Math.max(0, y + (v - y) * ((t - x) / (u - x)))),
      )
      .sort((f, g) => f(mid) - g(mid));
    if (lines.length % 2) throw Error("invalid");
    lines.unshift(() => 0);
    lines.push(() => h);
    for (let j = 0; j < lines.length; j += 2) {
      const f = lines[j],
        g = lines[j + 1];
      if (g(mid) <= f(mid)) continue;
      const poly: Point[] = [
        [a, f(a)],
        [b, f(b)],
        [b, g(b)],
        [a, g(a)],
      ];
      holes.push(poly.filter((p, k) => k < 2 || p[1] !== poly[3 - k][1]));
      if (holes.length > 1200) throw Error("complex");
    }
  }
  if (Math.abs(net + holes.reduce((s, r) => s + areaOf(r), 0) - w * h) > 0.001)
    throw Error("invalid");
  return holes;
}
