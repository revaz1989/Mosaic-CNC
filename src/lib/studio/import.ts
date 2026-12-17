import { parseString, toPolylines, denormalise } from "dxf";
import {
  assemble,
  hasConflict,
  boxOf,
  type Piece,
  type Point,
  type Scan,
  type Shape,
  type Source,
  type Review,
} from "./model";

const scales: Record<string, number> = {
  mm: 1,
  cm: 10,
  m: 1000,
  dm: 100,
  in: 25.4,
  ft: 304.8,
};
const units: Record<number, string> = {
  1: "in",
  2: "ft",
  4: "mm",
  5: "cm",
  6: "m",
  14: "dm",
};
const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const cross = (a: Point, b: Point, c: Point) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
function inside([x, y]: Point, poly: Point[]) {
  let yes = false;
  for (let i = 1; i < poly.length; i++) {
    const a = poly[i - 1],
      b = poly[i];
    if (
      a[1] > y !== b[1] > y &&
      x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]
    )
      yes = !yes;
  }
  return yes;
}
function crossing(a: Point, b: Point, c: Point, d: Point) {
  const ab = cross(a, b, c),
    ba = cross(a, b, d),
    cd = cross(c, d, a),
    dc = cross(c, d, b);
  return (
    Math.min(ab, ba) < -1e-6 &&
    Math.max(ab, ba) > 1e-6 &&
    Math.min(cd, dc) < -1e-6 &&
    Math.max(cd, dc) > 1e-6
  );
}
const auxiliary =
  /(^|[ :_-])(jig|pocket|mesh|construction|guide|dimensions?|text|orientation|mark|qc|bounding|bbox|hatch|layout|nesting|annotation|reference|zero[ _-]?gap)([ :_-]|$)/i;
export function scanDesign(source: Exclude<Source, { kind: "copy" }>): Scan {
  if (source.kind === "manual") {
    const { width, height, area, cut, count, pierces } = source;
    return {
      issues: [],
      unit: "mm",
      pieces: [
        {
          d: "",
          box: [0, 0, width, height],
          area,
          cut,
          pierces,
          layer: "A",
          issues: count > pierces ? ["pierces"] : [],
          excluded: false,
        },
      ],
    };
  }
  const parsed = parseString(source.text);
  const code = Number(parsed.header?.insUnits ?? parsed.header?.["$INSUNITS"]);
  const unit = source.unit === "auto" ? units[code] : source.unit;
  const factor = scales[unit] ?? 1;
  const issues = new Set<string>();
  if (!unit) issues.add("units");
  const entities = denormalise(parsed);
  const { polylines } = toPolylines(parsed);
  const hasCut = entities.some((e) =>
    /stone[ _-]?cut|::cut/i.test(e.layer ?? ""),
  );
  const lines = polylines
    .map(({ vertices }, i) => {
      const layer = entities[i]?.layer?.trim() || "0";
      if (vertices.length < 2) issues.add("unsupported");
      const v: Point[] = vertices.map(([x, y]) => [x * factor, -y * factor]);
      if (v.some((p) => !p.every(Number.isFinite))) throw Error("invalid");
      return {
        layer,
        v,
        excluded:
          auxiliary.test(layer) ||
          (hasCut && !/stone[ _-]?cut|::cut/i.test(layer)),
      };
    })
    .filter((p) => p.v.length > 1);
  if (!lines.length) throw Error("invalid");
  const near = (a: Point, b: Point) => dist(a, b) < 0.01;
  // Join open chains only when the next endpoint on this layer is unambiguous.
  const endpoints = new Map<string, Set<number>>();
  const grid = (p: Point, layer: string, dx = 0, dy = 0) =>
    layer +
    "|" +
    (Math.floor(p[0] * 100) + dx) +
    "/" +
    (Math.floor(p[1] * 100) + dy);
  lines.forEach(({ v, layer }, i) => {
    if (near(v[0], v.at(-1)!)) return;
    for (const p of [v[0], v.at(-1)!]) {
      const key = grid(p, layer);
      if (!endpoints.has(key)) endpoints.set(key, new Set());
      endpoints.get(key)!.add(i);
    }
  });
  for (const [i, { layer, v }] of lines.entries()) {
    for (let side = 0; v.length && side < 2; side++) {
      while (!near(v[0], v.at(-1)!)) {
        const end = v.at(-1)!;
        const matches = new Set<number>();
        for (let x = -1; x <= 1; x++)
          for (let y = -1; y <= 1; y++)
            for (const j of endpoints.get(grid(end, layer, x, y)) ?? []) {
              const other = lines[j].v;
              if (
                i !== j &&
                other.length &&
                !near(other[0], other.at(-1)!) &&
                (near(end, other[0]) || near(end, other.at(-1)!))
              )
                matches.add(j);
            }
        if (matches.size !== 1) break;
        const next = lines[[...matches][0]].v;
        if (!near(end, next[0])) next.reverse();
        for (let k = 1; k < next.length; k++) v.push(next[k]);
        next.length = 0;
      }
      v.reverse();
    }
  }
  type Ring = Piece & { v: Point[]; parent?: Ring; depth: number };
  const rings: Ring[] = [];
  let operations = 0;
  const signatures = new Set<string>();
  for (const { v, layer, excluded } of lines) {
    if (!v.length) continue;
    const flags: string[] = [];
    if (!near(v[0], v.at(-1)!)) flags.push("open");
    else v[v.length - 1] = v[0];
    let area = 0,
      cut = 0;
    for (let i = 1; i < v.length; i++) {
      area += cross(v[0], v[i - 1], v[i]);
      cut += dist(v[i - 1], v[i]);
      for (let j = i + 2; j < v.length; j++) {
        if (++operations > 25000000) throw Error("complex");
        if (crossing(v[i - 1], v[i], v[j - 1], v[j])) {
          flags.push("self");
          break;
        }
      }
    }
    area = Math.abs(area) / 2e6;
    if (!(area > 0 && cut > 0 && Number.isFinite(area))) flags.push("invalid");
    const box = boxOf(v.map(([x, y]) => ({ box: [x, y, 0, 0] })));
    const signature = v
      .slice(0, -1)
      .map((p) => p.map((x) => x.toFixed(4)).join(","))
      .sort()
      .join(";");
    if (!excluded) {
      if (signatures.has(signature)) flags.push("duplicate");
      else signatures.add(signature);
    }
    if (layer === "0") issues.add("layer");
    if (excluded) issues.add("auxiliary");
    rings.push({
      layer,
      v,
      area,
      cut,
      box,
      pierces: 1,
      issues: [...new Set(flags)],
      depth: 0,
      excluded: excluded || flags.length > 0,
      d: "M" + v.map((p) => p.join(",")).join("L") + "Z",
    });
  }
  const overlaps: [Ring, Ring][] = [];
  const valid = rings
    .filter((r) => !r.issues.length)
    .sort((a, b) => b.area - a.area);
  for (let i = 0; i < valid.length; i++) {
    const r = valid[i],
      [x, y, w, h] = r.box;
    for (let j = 0; j < i; j++) {
      if (++operations > 25000000) throw Error("complex");
      const s = valid[j],
        [l, t, a, b] = s.box;
      if (
        x + w <= l ||
        x >= l + a ||
        y + h <= t ||
        y >= t + b ||
        s.excluded !== r.excluded
      )
        continue;
      let overlap = false;
      outer: for (let m = 1; m < r.v.length; m++)
        for (let n = 1; n < s.v.length; n++) {
          if (++operations > 25000000) throw Error("complex");
          if (crossing(r.v[m - 1], r.v[m], s.v[n - 1], s.v[n])) {
            overlap = true;
            break outer;
          }
        }
      if (overlap) {
        overlaps.push([r, s]);
        r.issues.push("overlap");
        s.issues.push("overlap");
        continue;
      }
      if (
        s.area > r.area &&
        x >= l - 1e-6 &&
        x + w <= l + a + 1e-6 &&
        y >= t - 1e-6 &&
        y + h <= t + b + 1e-6 &&
        inside(r.v[0], s.v)
      ) {
        if (s.layer === r.layer) {
          r.parent = s;
          r.depth = s.depth + 1;
        } else issues.add("nested");
      } else if (
        r.v
          .slice(0, -1)
          .some(
            (p) =>
              inside(p, s.v) &&
              s.v
                .slice(1)
                .every((q, k) => Math.abs(cross(s.v[k], q, p)) > 1e-6),
          )
      ) {
        overlaps.push([r, s]);
        issues.add("overlap");
      }
    }
  }
  for (const r of valid) {
    if (r.depth % 2 && r.parent) {
      r.parent.area -= r.area;
      r.parent.cut += r.cut;
      r.parent.pierces++;
      r.parent.d += r.d;
    }
  }
  const outerRings = rings.filter((r) => !(r.depth % 2));
  const positions = new Map(outerRings.map((r, i) => [r, i]));
  const conflicts: [number, number][] = [];
  for (const [r, s] of overlaps) {
    const a = positions.get(r),
      b = positions.get(s);
    if (a !== undefined && b !== undefined) conflicts.push([a, b]);
  }
  const pieces = outerRings.map((r) => {
    r.issues.forEach((f) => issues.add(f));
    return {
      layer: r.layer,
      area: r.area,
      cut: r.cut,
      box: r.box,
      pierces: r.pierces,
      d: r.d,
      excluded: r.excluded,
      issues: [...new Set(r.issues)],
    };
  });
  return { unit: unit ?? "", pieces, issues: [...issues], conflicts };
}

export function finalize(
  scan: Scan,
  review: Review,
  manualCount?: number,
): Shape {
  if (
    !scan.unit ||
    review.groups.length !== scan.pieces.length ||
    hasConflict(scan, review.groups) ||
    !review.checked
  )
    throw Error("units");
  const parts = assemble(scan.pieces, review.groups);
  if (
    !parts.length ||
    scan.pieces.some(
      (p, i) => review.groups[i] && p.issues.some((s) => s !== "overlap"),
    )
  )
    throw Error("invalid");
  const box = boxOf(parts);
  if (!(box[2] > 0 && box[3] > 0)) throw Error("invalid");
  for (const p of parts) {
    if (manualCount) p.count = manualCount;
    const c = review.corrections.find((c) => c.key === p.key);
    if (c) {
      p.area = c.area;
      p.cut = c.cut;
      p.count = c.count;
      p.pierces = c.pierces;
    }
    if (!(p.area > 0 && p.cut > 0 && p.pierces >= p.count))
      throw Error("invalid");
  }
  if (review.repeat) {
    const [a, b, c, d] = review.repeat;
    if (Math.abs(a * d - b * c) < 0.001) throw Error("invalid");
  }
  return {
    name: review.name,
    category: review.category,
    description: review.description,
    box,
    width: box[2],
    height: box[3],
    coverage: review.coverage,
    thicknesses: review.thicknesses,
    grout: review.grout,
    parts,
    manual: !!manualCount,
    repeat: review.repeat,
  };
}
