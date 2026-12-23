import { pieceGrid } from "./lattice";
import type { Component, Shape, Point } from "./model";

type Vectors = NonNullable<Shape["repeat"]>;
type Tile = Pick<Shape, "box" | "grout" | "repeat"> & {
  parts: Pick<Component, "paths">[];
};

// DXF paths use absolute M/L/Z commands. Look for four translated copies
// of the same motif, independent of layer, part order and drawing origin.
function translatedGrid(tile: Tile): Vectors | undefined {
  const paths = tile.parts.flatMap((p) => p.paths);
  if (!paths.length || paths.length % 4 || paths.length > 128) return;
  const rings: Point[][] = [];
  let budget = 50000;
  for (const path of paths) {
    if (!/^M[^MZ]+Z$/.test(path)) return;
    const pts = path
      .slice(1, -1)
      .split("L")
      .map((p) => p.split(",").map(Number) as Point);
    budget -= pts.length;
    if (
      budget < 0 ||
      pts.length < 3 ||
      pts.some((p) => p.length !== 2 || !p.every(Number.isFinite))
    )
      return;
    rings.push(pts);
  }
  const close = (x: number, y: number) => Math.abs(x - y) < 0.005;
  function shift(a: Point[], b: Point[]): Point | undefined {
    if (a.length !== b.length) return;
    const dx = b[0][0] - a[0][0],
      dy = b[0][1] - a[0][1];
    if (
      a.every(([x, y], i) => close(b[i][0] - x, dx) && close(b[i][1] - y, dy))
    )
      return [dx, dy];
  }
  const candidates = rings
    .slice(1)
    .map((p) => shift(rings[0], p))
    .filter((v): v is Point => !!v);
  if (candidates.length < 3 || candidates.length > 15) return;
  const net = rings.reduce(
    (s, r) =>
      s +
      Math.abs(
        r.reduce((a, [x, y], i) => {
          const q = r[(i + 1) % r.length];
          return a + x * q[1] - y * q[0];
        }, 0),
      ) /
        2,
    0,
  );
  for (const u of candidates)
    for (const v of candidates) {
      const det = 4 * Math.abs(u[0] * v[1] - u[1] * v[0]);
      if (!net || det < net * 0.9999 || det > net * 1.2) continue;
      if (
        !candidates.some(
          ([x, y]) => close(x, u[0] + v[0]) && close(y, u[1] + v[1]),
        )
      )
        continue;
      // Every piece must have a matching partner along BOTH axes.
      const steps: Point[] = [u, v];
      const match = rings.every((p) =>
        steps.every(([x, y]) =>
          rings.some((q) => {
            const dx = q[0][0] - p[0][0],
              dy = q[0][1] - p[0][1];
            return (
              ((close(dx, x) && close(dy, y)) ||
                (close(dx, -x) && close(dy, -y))) &&
              !!shift(p, q)
            );
          }),
        ),
      );
      if (match) {
        if (Math.abs(u[0]) < Math.abs(v[0])) continue;
        const a = u[0] < 0 ? -2 : 2,
          b = v[1] < 0 ? -2 : 2;
        return [a * u[0], a * u[1], b * v[0], b * v[1]];
      }
    }
}

// Estimates are for viewing only. Never change saved measurements or prices.
export function surfaceLayout(tile: Tile) {
  if (tile.repeat) return { vectors: tile.repeat, kind: "saved" as const };
  const [, , w, h] = tile.box;
  if (!(w > 0 && h > 0) || !tile.parts.some((p) => p.paths.length)) return;
  const grid =
    translatedGrid(tile) ?? pieceGrid(tile.parts.flatMap((p) => p.paths));
  return grid
    ? { vectors: grid, kind: "estimated" as const }
    : {
        vectors: [w + tile.grout, 0, 0, h + tile.grout] as Vectors,
        kind: "rectangular" as const,
      };
}

export function parseVectors(value: string): Vectors | undefined {
  const values = value
    .trim()
    .split(/[,;\s]+/)
    .map(Number);
  if (values.length !== 4 || !values.every(Number.isFinite)) return;
  const [a, b, c, d] = values;
  const det = Math.abs(a * d - b * c);
  if (Number.isFinite(det) && det >= 0.001) return [a, b, c, d];
}
