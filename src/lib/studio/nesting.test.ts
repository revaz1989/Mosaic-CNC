import { move, unitCopies } from "./placement";
import { it, expect } from "vitest";
import { nest, drawing } from "./nesting";
import { scanDesign } from "./import";
import { surfaceLayout } from "./surface";
import { reference } from "./model";
it("fits staggered two-piece columns with a wrapped row", () => {
  const paths = Array.from({ length: 12 }, (_, i) => {
    const x = Math.floor(i / 2) * 10,
      y = (i % 2) * 20 + ((40 - Math.floor(i / 2) * 3) % 20);
    return (
      "M" +
      x +
      "," +
      y +
      "L" +
      (x + 10) +
      "," +
      y +
      "L" +
      (x + 10) +
      "," +
      (y + 20) +
      "L" +
      x +
      "," +
      (y + 20) +
      "Z"
    );
  });
  expect(
    surfaceLayout({ box: [0, 0, 60, 57], grout: 0, parts: [{ paths }] }),
  ).toEqual({ vectors: [60, -18, 0, 40], kind: "estimated" });
});
it("round trips a nested Chevron through DXF without intersections", () => {
  const plan = nest(
    reference().parts.flatMap((p) => p.paths),
    1,
    1,
    800,
    500,
    3,
    true,
  );
  expect(plan.placed.length).toBe(3);
  const scan = scanDesign({
    kind: "dxf",
    filename: "test.dxf",
    text: drawing(plan),
    unit: "auto",
  });
  expect(scan.pieces.length).toBe(3);
  expect(scan.conflicts).toEqual([]);
  expect(scan.unit).toBe("mm");
  for (const [x, y] of plan.placed.flat()) {
    expect(x).toBeGreaterThanOrEqual(1.5);
    expect(y).toBeGreaterThanOrEqual(1.5);
    expect(x).toBeLessThanOrEqual(798.5);
    expect(y).toBeLessThanOrEqual(498.5);
  }
});
it("accounts for spacing and only rotates when allowed", () => {
  const p = ["M0,0L10,0L10,20L0,20Z"];
  expect(nest(p, 2, 1, 22, 12, 2, false).placed).toHaveLength(0);
  const plan = nest(p, 2, 1, 22, 12, 2, true);
  expect(plan.placed).toHaveLength(1);
  expect(plan.utilization).toBeCloseTo(200 / 264);
  expect(() => nest([p[0] + p[0]], 1, 1, 100, 100, 1, true)).toThrow();
});

it("rejects overlap, clearance violations and out-of-bounds moves", () => {
  const plan = nest(["M0,0L10,0L10,10L0,10Z"], 2, 1, 50, 60, 2, false);
  expect(move(plan, 0, -1, 0, false, 2)).toBeUndefined();
  expect(move(plan, 0, 1, 0, false, 2)).toBeUndefined();
  expect(move(plan, 0, 12, 0, false, 2)).toBeUndefined();
  const edited = move(plan, 0, 0, 17, true, 2)!;
  expect(edited.net).toEqual(plan.net);
  expect(drawing(edited)).not.toEqual(drawing(plan));
});
it("preserves handedness and rejects a wrong unit", () => {
  const unit = "M0,0L12,0L0,5Z";
  expect(unitCopies(unit, [unit, "M0,0L-12,0L0,5Z"])).toEqual([
    unit,
    "M0,0L-12,0L0,5Z",
  ]);
  expect(() => unitCopies(unit, ["M0,0L14,0L0,5Z"])).toThrow();
});

it("carries unplaced paths to the next slab without changing scale or duplicating parts", () => {
  const paths = ["M0,0L10,0L10,20L0,20Z"];
  const a = nest(paths, 2, 2, 22, 42, 2, false);
  expect(a.remaining).toEqual(paths);
  const b = nest(a.remaining, 1, 2, 22, 42, 2, false);
  expect(b.remaining).toEqual([]);
  expect(a.net + b.net).toBeCloseTo(0.0016);
});
