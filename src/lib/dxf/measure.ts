import { parseString, toPolylines, toSVG, type DxfParsed } from "dxf";
import { Decimal } from "@/lib/decimal";

export interface DxfMeasurement {
  areaM2: string;
  cutLengthMm: string;
  pieceCount: number;
  svg: string;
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
  const insunits = Number(
    (parsed.header as Record<string, unknown> | undefined)?.["$INSUNITS"] ?? 4,
  );
  return UNIT_TO_MM[insunits] ?? 1;
}

function distance(a: [number, number], b: [number, number]): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

/**
 * Parse a DXF and estimate total cut length (mm), enclosed figure area (m²),
 * and figure count. `dxf`'s toPolylines flattens arcs/circles/splines into
 * polylines, so curved cuts are measured too. Coordinates are scaled to mm
 * using the file's $INSUNITS (defaults to mm). Returns an SVG preview.
 */
export function measureDxf(text: string): DxfMeasurement {
  const parsed = parseString(text);
  const scale = unitScale(parsed);
  const { polylines } = toPolylines(parsed);

  let cutLenMm = new Decimal(0);
  let areaMm2 = new Decimal(0);
  let count = 0;

  for (const pl of polylines) {
    const v = pl.vertices;
    if (!v || v.length < 2) continue;
    count++;

    let len = 0;
    for (let i = 0; i < v.length - 1; i++) len += distance(v[i], v[i + 1]);

    const closed = distance(v[0], v[v.length - 1]) < 0.01;
    if (closed) {
      let shoelace = 0;
      for (let i = 0; i < v.length; i++) {
        const p = v[i];
        const q = v[(i + 1) % v.length];
        shoelace += p[0] * q[1] - q[0] * p[1];
      }
      areaMm2 = areaMm2.add(new Decimal(Math.abs(shoelace) / 2));
    }
    cutLenMm = cutLenMm.add(len);
  }

  if (count === 0 || cutLenMm.isZero()) {
    throw new Error("DXF contains no measurable geometry.");
  }

  cutLenMm = cutLenMm.mul(scale);
  areaMm2 = areaMm2.mul(scale * scale);

  return {
    areaM2: areaMm2.div(1_000_000).toDecimalPlaces(4).toString(),
    cutLengthMm: cutLenMm.toDecimalPlaces(2).toString(),
    pieceCount: count,
    svg: toSVG(parsed),
  };
}
