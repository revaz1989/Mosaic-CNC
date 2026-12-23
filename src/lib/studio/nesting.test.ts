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
