import { it, expect } from "vitest";
import { surfaceLayout, parseVectors } from "./surface";

const box: [number, number, number, number] = [0, 0, 21, 21];
const tile = { box, grout: 1, parts: [{ paths: ["M0,0L10,0L10,10L0,10Z"] }] };
it("estimates a translated four-motif module independently of piece grouping", () => {
  const paths = [
    [10, 1],
    [0, 0],
    [9, 11],
    [-1, 10],
  ].map(
    ([x, y]) =>
      "M" +
      x +
      "," +
      y +
      "L" +
      (x + 10) +
      "," +
      (y + 1) +
      "L" +
      (x + 9) +
      "," +
      (y + 11) +
      "L" +
      (x - 1) +
      "," +
      (y + 10) +
      "Z",
  );
  for (const parts of [[{ paths }], paths.map((p) => ({ paths: [p] }))]) {
    expect(surfaceLayout({ ...tile, parts })).toEqual({
      kind: "estimated",
      vectors: [20, 2, -2, 20],
    });
  }
});
it("keeps saved pitch and labels unrecognized geometry as a rectangular preview", () => {
  expect(surfaceLayout(tile)).toEqual({
    kind: "rectangular",
    vectors: [22, 0, 0, 22],
  });
  const repeat = parseVectors("11, 1, 2, 11");
  expect(surfaceLayout({ ...tile, repeat })).toEqual({
    kind: "saved",
    vectors: repeat,
  });
  expect(surfaceLayout({ ...tile, parts: [] })).toBeUndefined();
  for (const value of [
    "",
    "1, 2, 3",
    "1 2 2 4",
    "1 2 -2 NaN",
    "Infinity 0 0 1",
  ])
    expect(parseVectors(value)).toBeUndefined();
});
