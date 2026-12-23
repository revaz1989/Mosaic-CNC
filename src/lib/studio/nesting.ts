import { areaOf, outline } from "./lattice";
import type { Point } from "./model";
type Shape = {
  ring: Point[];
  w: number;
  h: number;
  lo: number[];
  hi: number[];
};
// Each strip encloses all crossed segments, including slanted and concave edges.
function profile(points: Point[], step: number): Shape {
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  const x = Math.min(...xs),
    y = Math.min(...ys),
    w = Math.max(...xs) - x,
    h = Math.max(...ys) - y;
  const ring = points.map(([a, b]): Point => [a - x, b - y]);
  const n = Math.ceil(w / step),
    lo = Array<number>(n).fill(Infinity),
    hi = Array<number>(n).fill(-Infinity);
  for (let i = 0; i < ring.length; i++) {
    let [a, b] = ring[i],
      [c, d] = ring[(i + 1) % ring.length];
    if (a > c) {
      [a, c] = [c, a];
      [b, d] = [d, b];
    }
    for (
      let j = Math.max(0, Math.ceil(a / step) - 1);
      j <= Math.min(n - 1, Math.floor(c / step));
      j++
    ) {
      const f = (v: number) => b + ((d - b) * (v - a)) / (c - a);
      const l = c === a ? b : f(Math.max(a, j * step)),
        r = c === a ? d : f(Math.min(c, (j + 1) * step));
      lo[j] = Math.min(lo[j], l, r);
      hi[j] = Math.max(hi[j], l, r);
    }
  }
  return { ring, w, h, lo, hi };
}
function pack(
  paths: string[],
  qty: number,
  scale: number,
  width: number,
  height: number,
  gap: number,
  rotate: boolean,
  transpose: boolean,
) {
  if (
    ![qty, scale, width, height, gap].every(Number.isFinite) ||
    !Number.isInteger(qty) ||
    qty < 1 ||
    !paths.length ||
    qty * paths.length > 600 ||
    scale <= 0 ||
    width <= gap ||
    height <= gap ||
    gap < 0 ||
    paths.join("").length * qty > 2500000
  )
    throw Error("input");
  const step = Math.max(1, width / 320),
    margin = gap / 2,
    cols = Math.ceil(width / step),
    pad = Math.ceil(gap / step);
  const top = Array<number>(cols).fill(margin);
  const shapes = paths
    .map((path) => {
      let r = outline(path).map(
        ([x, y]): Point =>
          transpose ? [y * scale, x * scale] : [x * scale, y * scale],
      );
      if (!areaOf(r) || r.length > 8000) throw Error("outline");
      const variants: Shape[] = [];
      for (let i = 0; i < (rotate ? 4 : 1); i++) {
        const xs = r.map((p) => p[0]),
          ys = r.map((p) => p[1]);
        if (
          Math.max(...xs) - Math.min(...xs) <= width - gap &&
          Math.max(...ys) - Math.min(...ys) <= height - gap
        )
          variants.push(profile(r, step));
        r = r.map(([x, y]) => [-y, x]);
      }
      return { variants, area: areaOf(r), path };
    })
    .sort((a, b) => b.area - a.area);
  const remaining: string[] = [];
  const placed: Point[][] = [];
  let net = 0;
  for (let k = 0; k < qty; k++)
    for (const { variants, area, path } of shapes) {
      let best: { s: Shape; i: number; y: number; score: number } | undefined;
      for (const s of variants)
        for (let i = 0; i * step + s.w <= width - gap; i++) {
          let y = margin;
          for (let j = 0; j < s.lo.length; j++)
            y = Math.max(y, top[i + j] - s.lo[j]);
          const score = y + s.h;
          if (score <= height - margin && (!best || score < best.score))
            best = { s, i, y, score };
        }
      if (!best) {
        remaining.push(path);
        continue;
      }
      const { s, i, y } = best;
      for (let j = 0; j < s.hi.length; j++)
        for (
          let l = Math.max(0, i + j - pad);
          l <= Math.min(cols - 1, i + j + pad);
          l++
        )
          top[l] = Math.max(top[l], y + s.hi[j] + gap);
      placed.push(
        s.ring.map(([a, b]): Point => [a + margin + i * step, b + y]),
      );
      net += area;
    }
  return {
    moves: [] as [number, number, number, boolean][],
    placed,
    remaining,
    net: net / 1e6,
    required: paths.length * qty,
    utilization: net / (width * height),
    width,
    height,
  };
}

export function nest(
  paths: string[],
  qty: number,
  scale: number,
  width: number,
  height: number,
  gap: number,
  rotate: boolean,
) {
  const first = pack(paths, qty, scale, width, height, gap, rotate, false);
  const other = pack(paths, qty, scale, height, width, gap, rotate, true);
  function footprint(p: typeof first) {
    let x = 0,
      y = 0;
    for (const ring of p.placed)
      for (const [a, b] of ring) {
        x = Math.max(x, a);
        y = Math.max(y, b);
      }
    return Math.min(x * p.height, y * p.width);
  }
  if (
    other.remaining.length < first.remaining.length ||
    (other.remaining.length === first.remaining.length &&
      footprint(other) < footprint(first))
  ) {
    return {
      ...other,
      width,
      height,
      placed: other.placed.map((r) => r.map(([a, b]): Point => [b, a])),
    };
  }
  return first;
}
export function drawing(plan: ReturnType<typeof nest>) {
  const rows = [
    "0",
    "SECTION",
    "2",
    "HEADER",
    "9",
    "$INSUNITS",
    "70",
    "4",
    "0",
    "ENDSEC",
    "0",
    "SECTION",
    "2",
    "ENTITIES",
  ];
  for (const ring of plan.placed) {
    const pts = ring.filter(
      ([x, y], i) => !i || x !== ring[i - 1][0] || y !== ring[i - 1][1],
    );
    if (pts[0][0] === pts.at(-1)![0] && pts[0][1] === pts.at(-1)![1]) pts.pop();
    rows.push(
      "0",
      "LWPOLYLINE",
      "100",
      "AcDbEntity",
      "8",
      "CUT",
      "100",
      "AcDbPolyline",
      "90",
      String(pts.length),
      "70",
      "1",
    );
    for (const [x, y] of pts)
      rows.push("10", x.toFixed(6), "20", (plan.height - y).toFixed(6));
  }
  return [...rows, "0", "ENDSEC", "0", "EOF", ""].join("\r\n");
}
