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
    expect(result.svg).toContain("<svg");
  });

  it("rejects files with no measurable geometry", () => {
    expect(() => measureDxf("not a valid dxf")).toThrow(
      /no measurable geometry/i,
    );
  });
});
