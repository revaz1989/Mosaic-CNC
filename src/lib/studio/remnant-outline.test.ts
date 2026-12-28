import { expect, it } from "vitest";
import { exclusions, readOutline } from "./remnant-outline";
import { areaOf } from "./lattice";
import { drawing, nest } from "./nesting";
import type { Point } from "./model";
const ring: Point[] = [
  [0, 0],
  [1500, 0],
  [1500, 500],
  [1000, 500],
  [1000, 1000],
  [0, 1000],
];
it("imports one closed contour in mm and blocks the missing corner", async () => {
  const dxf = drawing({
    ...nest(["M0,0L10,0L10,10L0,10Z"], 1, 1, 1500, 1000, 3, false),
    placed: [ring],
  });
  const points = await readOutline(dxf);
  expect(exclusions(points, 1500, 1000, 1.25)).toEqual(
    exclusions(ring, 1500, 1000, 1.25),
  );
  expect(exclusions(points, 1500, 1000, 1.25).map(areaOf)).toEqual([250000]);
  await expect(
    readOutline(dxf.replace("LWPOLYLINE", "TEXT")),
  ).rejects.toThrow();
});
it("preserves sloped edges and rejects crossings, stale area and out of bounds", () => {
  expect(
    exclusions(
      [
        [0, 0],
        [100, 0],
        [0, 100],
      ],
      100,
      100,
      0.005,
    ).map(areaOf),
  ).toEqual([5000]);
  expect(() =>
    exclusions(
      [
        [0, 0],
        [100, 100],
        [100, 0],
        [0, 100],
      ],
      100,
      100,
      0.005,
    ),
  ).toThrow("cross");
  expect(() => exclusions(ring, 1500, 1000, 1.23)).toThrow("area");
  expect(() => exclusions(ring, 1400, 1000, 1.25)).toThrow("bounds");
});
