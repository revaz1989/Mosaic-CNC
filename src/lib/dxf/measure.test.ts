import { describe, expect, it } from "vitest";
import { measureDxf } from "./measure";

const SQUARE_DXF = [
  "0", "SECTION", "2", "ENTITIES",
  "0", "LWPOLYLINE", "8", "0", "90", "4", "70", "1",
  "10", "0", "20", "0",
  "10", "100", "20", "0",
  "10", "100", "20", "100",
  "10", "0", "20", "100",
  "0", "ENDSEC", "0", "EOF",
].join("\n");

describe("measureDxf", () => {
  it("measures a closed square", () => {
    const result = measureDxf(SQUARE_DXF);

    expect(result.areaM2).toBe("0.01");
    expect(result.cutLengthMm).toBe("400");
    expect(result.pieceCount).toBe(1);
    expect(result.widthMm).toBe("100");
    expect(result.heightMm).toBe("100");
    expect(result.svg).toContain("<svg");
  });

  it("returns a single layer at 100% for the square", () => {
    const result = measureDxf(SQUARE_DXF);
    expect(result.layers).toEqual([
      { name: "0", areaM2: "0.01", areaPercent: "100" },
    ]);
  });

  it("groups closed-shape area by layer with percentages", () => {
    // 100x100 square on MARBLE (10000 mm²) + 50x50 square on BRASS (2500 mm²)
    const dxf = [
      "0", "SECTION", "2", "ENTITIES",
      "0", "LWPOLYLINE", "8", "MARBLE", "90", "4", "70", "1",
      "10", "0", "20", "0",
      "10", "100", "20", "0",
      "10", "100", "20", "100",
      "10", "0", "20", "100",
      "0", "LWPOLYLINE", "8", "BRASS", "90", "4", "70", "1",
      "10", "0", "20", "0",
      "10", "50", "20", "0",
      "10", "50", "20", "50",
      "10", "0", "20", "50",
      "0", "ENDSEC", "0", "EOF",
    ].join("\n");

    const result = measureDxf(dxf);
    expect(result.pieceCount).toBe(2);
    expect(result.areaM2).toBe("0.0125"); // (10000 + 2500) / 1e6
    // sorted by area desc, percent of total closed area
    expect(result.layers).toEqual([
      { name: "MARBLE", areaM2: "0.01", areaPercent: "80" },
      { name: "BRASS", areaM2: "0.0025", areaPercent: "20" },
    ]);
  });

  it("rejects files with no measurable geometry", () => {
    expect(() => measureDxf("not a valid dxf")).toThrow(
      /no measurable geometry/i,
    );
  });
});
