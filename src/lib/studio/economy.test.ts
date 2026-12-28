import { expect, it } from "vitest";
import { cheapest } from "./economy";
import { move } from "./placement";
import type { Point } from "./model";
const slab = {
  width: 100,
  height: 100,
  code: "new",
  area: 0.01,
  cost: 100,
  remnant: false,
  mm: 5,
  photo: null,
};
const hole: Point[] = [
  [0, 0],
  [50, 0],
  [50, 100],
  [0, 100],
];
const old = {
  ...slab,
  code: "used",
  geometryId: "cut",
  area: 0.005,
  partial: true,
  remnant: true,
  holes: [hole],
};
const paths = ["M0,0L40,0L40,85L0,85Z"];
it("prefers a verified lower-cost remainder and rejects manual movement into previous cuts", async () => {
  const r = await cheapest(
    [slab, old, { ...old, code: "unknown", cost: 1, holes: undefined }],
    paths,
    1,
    1,
    5,
    2,
    true,
    true,
  );
  expect(r.best?.cost).toBe(0.5);
  const p = r.best!.sheets[0].plan;
  expect(p.placed[0].every(([x]) => x >= 52)).toBe(true);
  expect(move(p, 0, -45, 0, false, 2)).toBeUndefined();
});
it("compares combinations against a full sheet, respecting remnant settings", async () => {
  const stock = [
    slab,
    { ...old, cost: 60 },
    { ...old, cost: 60, code: "second" },
  ];
  const r = await cheapest(stock, paths, 2, 1, 5, 2, true, true);
  expect(r.best?.cost).toBeCloseTo(0.6);
  expect(r.best?.sheets).toHaveLength(2);
  expect(
    (await cheapest(stock, paths, 2, 1, 5, 2, true, false)).best?.cost,
  ).toBe(1);
});
it("skips unavailable thickness, missing rate and infeasible geometry", async () => {
  expect(
    (
      await cheapest(
        [{ ...slab, mm: 10 }, { ...slab, cost: 0 }, old],
        ["M0,0L80,0L80,80L0,80Z"],
        1,
        1,
        5,
        3,
        true,
        true,
      )
    ).best,
  ).toBeUndefined();
});

it("can prioritize old stock while retaining the cheaper comparison", async () => {
  const r = await cheapest(
    [slab, { ...old, cost: 300 }],
    paths,
    1,
    1,
    5,
    2,
    true,
    true,
    true,
  );
  expect(r.best?.sheets[0].slab.code).toBe("used");
  expect(r.lowest?.cost).toBe(1);
  expect(r.best?.cost).toBe(1.5);
});
it("uses a remnant before a new sheet for mixed batches", async () => {
  const r = await cheapest([slab, old], paths, 3, 1, 5, 2, true, true, true);
  expect(r.best?.sheets.map((x) => x.slab.code)).toEqual(["used", "new"]);
  expect(r.best?.sheets.at(-1)?.plan.remaining).toHaveLength(0);
});
