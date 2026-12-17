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

  it("scales coordinates by $INSUNITS (inch → ×25.4)", () => {
    // Same 100×100 square, but the header declares inches ($INSUNITS=1). The
    // dxf lib stores this under header.insUnits; measure must read it and scale
    // lengths ×25.4 and area ×25.4². 100in = 2540mm → area 6.4516 m².
    const inchSquare = [
      "0", "SECTION", "2", "HEADER", "9", "$INSUNITS", "70", "1", "0", "ENDSEC",
      "0", "SECTION", "2", "ENTITIES",
      "0", "LWPOLYLINE", "8", "0", "90", "4", "70", "1",
      "10", "0", "20", "0",
      "10", "100", "20", "0",
      "10", "100", "20", "100",
      "10", "0", "20", "100",
      "0", "ENDSEC", "0", "EOF",
    ].join("\n");

    const result = measureDxf(inchSquare);
    expect(result.areaM2).toBe("6.4516"); // (100×25.4)² / 1e6
    expect(result.cutLengthMm).toBe("10160"); // 400 × 25.4
    expect(result.widthMm).toBe("2540");
    expect(result.heightMm).toBe("2540");
  });

  it("subtracts a same-layer hole from the figure area (even-odd)", () => {
    // 100×100 outer square with a 20×20 cut-out hole, BOTH on layer "0".
    // Net solid = 10000 − 400 = 9600 mm² = 0.0096 m² (not 0.0104).
    const holed = [
      "0", "SECTION", "2", "ENTITIES",
      "0", "LWPOLYLINE", "8", "0", "90", "4", "70", "1",
      "10", "0", "20", "0",
      "10", "100", "20", "0",
      "10", "100", "20", "100",
      "10", "0", "20", "100",
      "0", "LWPOLYLINE", "8", "0", "90", "4", "70", "1",
      "10", "40", "20", "40",
      "10", "60", "20", "40",
      "10", "60", "20", "60",
      "10", "40", "20", "60",
      "0", "ENDSEC", "0", "EOF",
    ].join("\n");

    const result = measureDxf(holed);
    expect(result.areaM2).toBe("0.0096"); // hole subtracted
    expect(result.pieceCount).toBe(1);
    expect(result.pierceCount).toBe(2); // both contours still cut (2 pierces)
    expect(result.cutLengthMm).toBe("480"); // 400 outer + 80 hole, both cut
    expect(result.layers).toEqual([
      { name: "0", areaM2: "0.0096", areaPercent: "100" },
    ]);
  });

  it("keeps summing different-layer loops (inlay, not a hole)", () => {
    // Brass square fully inside a marble square but on a DIFFERENT layer → it is
    // a sold inlay, so areas sum (no subtraction across layers).
    const inlay = [
      "0", "SECTION", "2", "ENTITIES",
      "0", "LWPOLYLINE", "8", "MARBLE", "90", "4", "70", "1",
      "10", "0", "20", "0",
      "10", "100", "20", "0",
      "10", "100", "20", "100",
      "10", "0", "20", "100",
      "0", "LWPOLYLINE", "8", "BRASS", "90", "4", "70", "1",
      "10", "40", "20", "40",
      "10", "60", "20", "40",
      "10", "60", "20", "60",
      "10", "40", "20", "60",
      "0", "ENDSEC", "0", "EOF",
    ].join("\n");

    const result = measureDxf(inlay);
    expect(result.areaM2).toBe("0.0104"); // 10000 + 400, summed (different materials)
  });

  it("rejects files with no measurable geometry", () => {
    expect(() => measureDxf("not a valid dxf")).toThrow(
      /no measurable geometry/i,
    );
  });
});

it("joins unordered rectangle lines",()=>{
  const lines=[[0,0,100,0],[100,100,0,100],[100,100,100,0],[0,0,0,100]];
  const result=measureDxf(["0","SECTION","2","ENTITIES",...lines.flatMap(([x,y,u,v])=>[0,"LINE",8,"A",10,x,20,y,11,u,21,v]),0,"ENDSEC",0,"EOF"].join("\n"));
  expect(result).toMatchObject({pieceCount:1,pierceCount:1,areaM2:"0.01",cutLengthMm:"400"});
});
