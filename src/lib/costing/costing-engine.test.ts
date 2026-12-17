import { describe, it, expect } from "vitest";
import { computeCosting } from "./costing-engine";
import type { CostingRates } from "./costing-input.schema";

const rates: CostingRates = {
  garnetPrice: 2,
  garnetRate: 0.5,
  elecPrice: 0.4,
  machinePower: 30,
  waterCost: 0.1,
  wearCost: 0.5,
  laborRate: 12,
  overheadPerTile: 5,
  marginPercent: 25,
  cutSpeed: 200,
  assemblyMinPerPiece: 4,
  pierceSeconds: 6,
  defaultYieldPercent: 70,
  currency: "GEL",
};

describe("computeCosting", () => {
  it("computes a known scenario exactly", () => {
    const out = computeCosting({
      design: {
        figureAreaM2: 1,
        cutLengthMm: 4000,
        pieceCount: 5,
        yieldPercent: 50,
      },
      materials: [
        { materialId: null, name: "Marble", costPerM2: 100, sharePercent: 100, isMetal: false },
      ],
      rates,
    });

    // material: 1 m² / 0.5 yield = 2 m² consumed × 100 = 200
    expect(out.materialCost).toBe("200");
    // cut: 4000/200 = 20 min + pierce 5×6/60 = 0.5 → 20.5 min
    expect(out.cutMinutes).toBe("20.5");
    expect(out.garnetCost).toBe("20.5"); // 20.5 × 0.5 × 2
    expect(out.electricityCost).toBe("4.1"); // 20.5 × 0.5kW × 0.4
    expect(out.waterCost).toBe("2.05");
    expect(out.wearCost).toBe("10.25");
    expect(out.cuttingCost).toBe("36.9");
    expect(out.labourCost).toBe("4"); // 5 × 4min /60 × 12
    expect(out.overheadCost).toBe("5");
    expect(out.productionCost).toBe("245.9");
    expect(out.marginAmount).toBe("61.48"); // 245.9 × 0.25 = 61.475 → 61.48
    expect(out.quotedPrice).toBe("307.38"); // 245.9 + 61.475 = 307.375 → 307.38
    expect(out.warnings).toEqual([]);
  });

  it("yield 100% charges exactly the figure area", () => {
    const out = computeCosting({
      design: { figureAreaM2: 2, cutLengthMm: 0, pieceCount: 0, yieldPercent: 100 },
      materials: [{ materialId: null, name: "x", costPerM2: 50, sharePercent: 100, isMetal: false }],
      rates,
    });
    expect(out.materialCost).toBe("100"); // 2 m² × 50, no waste
  });

  it("splits material cost across shares", () => {
    const out = computeCosting({
      design: { figureAreaM2: 1, cutLengthMm: 0, pieceCount: 0, yieldPercent: 100 },
      materials: [
        { materialId: null, name: "stone", costPerM2: 100, sharePercent: 70, isMetal: false },
        { materialId: null, name: "brass", costPerM2: 900, sharePercent: 30, isMetal: true },
      ],
      rates,
    });
    // 0.7×100 + 0.3×900 = 70 + 270 = 340
    expect(out.materialCost).toBe("340");
  });

  it("warns when shares do not sum to ~100", () => {
    const out = computeCosting({
      design: { figureAreaM2: 1, cutLengthMm: 0, pieceCount: 0, yieldPercent: 100 },
      materials: [{ materialId: null, name: "x", costPerM2: 100, sharePercent: 80, isMetal: false }],
      rates,
    });
    expect(out.warnings).toContain("costing.warnShareSum");
  });

  it("warns when there is no area", () => {
    const out = computeCosting({
      design: { figureAreaM2: 0, cutLengthMm: 0, pieceCount: 0, yieldPercent: 70 },
      materials: [],
      rates,
    });
    expect(out.warnings).toContain("costing.warnNoArea");
    // production = overhead only (5); price = 5 × 1.25 = 6.25
    expect(out.productionCost).toBe("5");
    expect(out.quotedPrice).toBe("6.25");
  });

  it("applies the per-design pierceSeconds override (machine time)", () => {
    const out = computeCosting({
      design: {
        figureAreaM2: 1,
        cutLengthMm: 4000,
        pieceCount: 5,
        yieldPercent: 50,
        pierceSeconds: 12, // override rates.pierceSeconds (6)
      },
      materials: [
        { materialId: null, name: "Marble", costPerM2: 100, sharePercent: 100, isMetal: false },
      ],
      rates,
    });
    // cut 4000/200 = 20 + pierce 5×12/60 = 1 -> 21 min machine time
    expect(out.cutMinutes).toBe("21");
    expect(out.garnetCost).toBe("21"); // 21 × 0.5 × 2
  });

  it("does NOT fold per-job setupMinutes into the per-tile labour (N1)", () => {
    // setupMinutes is a once-per-job cost; the per-tile quotedPrice gets
    // multiplied by tile quantity downstream, so setup must not ride inside it.
    const withSetup = computeCosting({
      design: { figureAreaM2: 1, cutLengthMm: 4000, pieceCount: 5, yieldPercent: 50, setupMinutes: 30 },
      materials: [{ materialId: null, name: "Marble", costPerM2: 100, sharePercent: 100, isMetal: false }],
      rates,
    });
    const withoutSetup = computeCosting({
      design: { figureAreaM2: 1, cutLengthMm: 4000, pieceCount: 5, yieldPercent: 50 },
      materials: [{ materialId: null, name: "Marble", costPerM2: 100, sharePercent: 100, isMetal: false }],
      rates,
    });
    // labour = pieces only: 5×4/60×12 = 4 ; setupMinutes has no effect.
    expect(withSetup.labourCost).toBe("4");
    expect(withSetup.labourCost).toBe(withoutSetup.labourCost);
    expect(withSetup.quotedPrice).toBe(withoutSetup.quotedPrice);
  });

  it("matches legacy behaviour when overrides are absent", () => {
    const out = computeCosting({
      design: { figureAreaM2: 1, cutLengthMm: 4000, pieceCount: 5, yieldPercent: 50 },
      materials: [
        { materialId: null, name: "Marble", costPerM2: 100, sharePercent: 100, isMetal: false },
      ],
      rates,
    });
    expect(out.cutMinutes).toBe("20.5"); // pierce uses rates.pierceSeconds (6)
    expect(out.labourCost).toBe("4"); // no setup
  });

  it("adds consumables (unit cost × quantity) into production cost", () => {
    const out = computeCosting({
      design: { figureAreaM2: 1, cutLengthMm: 0, pieceCount: 0, yieldPercent: 100 },
      materials: [
        { materialId: null, name: "stone", costPerM2: 100, sharePercent: 100, isMetal: false },
      ],
      consumables: [
        { consumableId: null, name: "Glue", unit: "KG", unitCost: 10, quantity: 2 },
        { consumableId: null, name: "Mesh", unit: "M2", unitCost: 5, quantity: 3 },
      ],
      rates,
    });
    // material 100 + consumables (10×2 + 5×3 = 35) + overhead 5 = 140
    expect(out.consumablesCost).toBe("35");
    expect(out.productionCost).toBe("140");
    expect(out.quotedPrice).toBe("175"); // 140 × 1.25
  });
});
it("separates coverage, yield and piercings from net area and assembly",()=>{
  const out=computeCosting({
    design:{figureAreaM2:1,coverageM2:2,cutLengthMm:0,pieceCount:1,pierceCount:2,yieldPercent:100},
    materials:[50,30,20].map((sharePercent,i)=>({name:String(i),sharePercent,costPerM2:100,isMetal:false,yieldPercent:i===0?50:100})),
    rates, consumables:[]
  });
  expect(out.materialCost).toBe("150");
  expect(out.cutMinutes).toBe("0.2");
  expect(out.labourCost).toBe("0.8");
  expect(Number(out.pricePerM2)).toBeCloseTo(Number(out.quotedPrice)/2,1);
});
