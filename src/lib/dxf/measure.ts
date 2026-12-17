import { parseString, denormalise, toPolylines, toSVG, type DxfParsed } from "dxf";
import { Decimal } from "@/lib/decimal";

/** Closed-shape area attributable to one DXF layer. */
export interface DxfLayerArea {
  name: string;
  areaM2: string;
  /** Share of the total closed (figure) area, percent (1 dp). */
  areaPercent: string;
}

export interface DxfMeasurement {
  pierceCount: number;
  drawing: { viewBox: string; paths: { layer: string; d: string }[] };
  areaM2: string;
  cutLengthMm: string;
  pieceCount: number;
  /** Overall bounding-box size in mm (for machine bed-fit feasibility). */
  widthMm: string;
  heightMm: string;
  svg: string;
  /**
   * Closed area grouped by DXF layer, sorted by area desc — lets the calculator
   * auto-fill material rows by layer (e.g. MARBLE_WHITE / BRASS on separate
   * layers). Empty when the file has no closed shapes.
   */
  layers: DxfLayerArea[];
}

// $INSUNITS -> millimeters scale factor.
const UNIT_TO_MM: Record<number, number> = {
  1: 25.4, // inch
  2: 304.8, // foot
  4: 1, // mm
  5: 10, // cm
  6: 1000, // m
};

function unitScale(parsed: DxfParsed): number {
  // The `dxf` library stores the header value under the camelCase key `insUnits`,
  // not the raw DXF group code `$INSUNITS`. Read `insUnits` first (accept the raw
  // key too for safety); default to 4 (mm) when absent.
  const header = parsed.header as Record<string, unknown> | undefined;
  const raw = header?.["insUnits"] ?? header?.["$INSUNITS"] ?? 4;
  const insunits = Number(raw);
  return UNIT_TO_MM[insunits] ?? 1;
}

function distance(a: [number, number], b: [number, number]): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

/** Ray-casting point-in-polygon test (polygon given as a vertex ring). */
function pointInPolygon(
  pt: [number, number],
  poly: Array<[number, number]>,
): boolean {
  let inside = false;
  const x = pt[0];
  const y = pt[1];
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Parse a DXF and estimate total cut length (mm), enclosed figure area (m²),
 * figure count, and closed area per layer. `dxf`'s toPolylines flattens
 * arcs/circles/splines into polylines, so curved cuts are measured too;
 * `denormalise` gives the source entity (and its layer) for each polyline by
 * index. Coordinates are scaled to mm using $INSUNITS (defaults to mm).
 */
export function measureDxf(text: string): DxfMeasurement {
  const parsed = parseString(text);
  const scale = unitScale(parsed);
  const entities = denormalise(parsed);
  const { polylines, bbox } = toPolylines(parsed);

  type Point = [number, number];
  const near = (a: Point, b: Point) => distance(a,b)*scale < 0.01;
  const chains = polylines.map((p,i)=>({
    layer: entities[i]?.layer ?? "0", v: [...p.vertices] as Point[]
  })).filter(c=>c.v.length>1);
  // Extend only unambiguous open ends on the same layer.
  for (const chain of chains) {
    const v = chain.v;
    for (let side=0; side<2 && v.length; side++) {
      while (!near(v[0],v[v.length-1])) {
        const end=v[v.length-1];
        const matches=chains.filter(c=>c!==chain && c.layer===chain.layer && c.v.length &&
          !near(c.v[0],c.v[c.v.length-1]) && (near(end,c.v[0]) || near(end,c.v[c.v.length-1])));
        if(matches.length!==1) break;
        const next=matches[0].v;
        if(!near(end,next[0])) next.reverse();
        for(let j=1;j<next.length;j++) v.push(next[j]);
        next.length=0;
      }
      v.reverse();
    }
  }
  let cutLenMm = new Decimal(0);
  let count = 0;
  // Closed loops collected for even-odd area netting (see below).
  const loops: Array<{
    layer: string;
    verts: Array<[number, number]>;
    abs: number;
  }> = [];

  for (const {layer,v} of chains) {
    if (!v || v.length < 2) continue;
    count++;

    let len = 0;
    for (let j = 0; j < v.length - 1; j++) len += distance(v[j], v[j + 1]);
    cutLenMm = cutLenMm.add(len);

    const closed = near(v[0], v[v.length - 1]);
    if (closed) {
      let shoelace = 0;
      for (let j = 0; j < v.length; j++) {
        const p = v[j];
        const q = v[(j + 1) % v.length];
        shoelace += p[0] * q[1] - q[0] * p[1];
      }
      loops.push({
        layer,
        verts: v as Array<[number, number]>,
        abs: Math.abs(shoelace) / 2,
      });
    }
  }

  if (count === 0 || cutLenMm.isZero()) {
    throw new Error("DXF contains no measurable geometry.");
  }

  // Net closed area per layer via the even-odd rule: a loop nested inside an odd
  // number of *same-layer* loops is a hole, so its area is subtracted (a part
  // with a cut-out bills only the solid stone). Loops on different layers still
  // sum — they are different materials (e.g. a brass inlay set into marble).
  let holes = 0;
  const layerAreaMm2 = new Map<string, Decimal>();
  for (let b = 0; b < loops.length; b++) {
    const loop = loops[b];
    let depth = 0;
    for (let a = 0; a < loops.length; a++) {
      if (a === b || loops[a].layer !== loop.layer) continue;
      if (loops[a].abs > loop.abs && pointInPolygon(loop.verts[0], loops[a].verts)) depth++;
    }
    if (depth % 2) holes++;
    const signed = depth % 2 === 0 ? loop.abs : -loop.abs;
    layerAreaMm2.set(
      loop.layer,
      (layerAreaMm2.get(loop.layer) ?? new Decimal(0)).add(signed),
    );
  }

  let areaMm2 = new Decimal(0);
  for (const a of layerAreaMm2.values()) {
    // Clamp a layer's net to ≥0 to guard against pathological winding.
    if (a.greaterThan(0)) areaMm2 = areaMm2.add(a);
  }

  cutLenMm = cutLenMm.mul(scale);
  areaMm2 = areaMm2.mul(scale * scale);

  // Bounding-box size in mm (from the dxf lib's bbox), for bed-fit feasibility.
  const rawW = bbox.max.x - bbox.min.x;
  const rawH = bbox.max.y - bbox.min.y;
  const widthMm = new Decimal(Number.isFinite(rawW) ? rawW : 0).mul(scale);
  const heightMm = new Decimal(Number.isFinite(rawH) ? rawH : 0).mul(scale);

  const layers: DxfLayerArea[] = [...layerAreaMm2.entries()]
    .map(([name, aMm2]) => ({ name, aScaled: aMm2.mul(scale * scale) }))
    .filter((l) => l.aScaled.greaterThan(0)) // drop layers that net to ≤0 (all-hole)
    .sort((a, b) => b.aScaled.comparedTo(a.aScaled))
    .map(({ name, aScaled }) => ({
      name,
      areaM2: aScaled.div(1_000_000).toDecimalPlaces(10).toString(),
      areaPercent: areaMm2.greaterThan(0)
        ? aScaled.div(areaMm2).mul(100).toDecimalPlaces(8).toString()
        : "0",
    }));

  return {
    areaM2: areaMm2.div(1_000_000).toDecimalPlaces(10).toString(),
    cutLengthMm: cutLenMm.toDecimalPlaces(2).toString(),
    pieceCount: count - holes,
    pierceCount: count,
    drawing: {
      viewBox: [bbox.min.x,-bbox.max.y,rawW,rawH].join(" "),
      paths: layers.map(({name})=>({layer:name,d:loops.filter(l=>l.layer===name)
        .map(l=>"M"+l.verts.map(([x,y])=>x+","+(-y)).join("L")+"Z").join("")})),
    },
    widthMm: widthMm.toDecimalPlaces(2).toString(),
    heightMm: heightMm.toDecimalPlaces(2).toString(),
    svg: toSVG(parsed),
    layers,
  };
}
