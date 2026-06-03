import { describe, expect, it } from "vitest";
import { assertCostingDesignSavable, isCostingDesignSavable } from "./save-validation";

describe("costing save validation", () => {
  it("rejects zero-area designs", () => {
    expect(isCostingDesignSavable({ figureAreaM2: 0, pieceCount: 1 })).toBe(false);
    expect(() =>
      assertCostingDesignSavable({ figureAreaM2: 0, pieceCount: 1 }),
    ).toThrow("errors.validationError");
  });

  it("rejects zero-piece designs", () => {
    expect(isCostingDesignSavable({ figureAreaM2: 1, pieceCount: 0 })).toBe(false);
    expect(() =>
      assertCostingDesignSavable({ figureAreaM2: 1, pieceCount: 0 }),
    ).toThrow("errors.validationError");
  });

  it("allows positive area and positive integer pieces", () => {
    expect(isCostingDesignSavable({ figureAreaM2: 1.25, pieceCount: 5 })).toBe(true);
  });
});
