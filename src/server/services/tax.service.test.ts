import { describe, expect, it, vi } from "vitest";
import {
  assertFixedAssetValues,
  computeFixedAssetDepreciationAmount,
  fixedAssetDepreciationSourceId,
} from "@/server/services/tax.service";

vi.mock("@/lib/db", () => ({ prisma: {} }));

describe("fixed asset depreciation helpers", () => {
  it("uses a stable source id per asset and year", () => {
    expect(fixedAssetDepreciationSourceId("asset_1", 2026)).toBe(
      "fixed-asset-depreciation:asset_1:2026",
    );
  });

  it("calculates annual depreciation from current book value", () => {
    expect(
      computeFixedAssetDepreciationAmount({
        bookValue: "2500",
        depreciationRatePercent: "20",
      }),
    ).toBe("500");
  });

  it("does not depreciate zero-rate or fully depreciated assets", () => {
    expect(
      computeFixedAssetDepreciationAmount({
        bookValue: "2500",
        depreciationRatePercent: "0",
      }),
    ).toBe("0");
    expect(
      computeFixedAssetDepreciationAmount({
        bookValue: "0",
        depreciationRatePercent: "20",
      }),
    ).toBe("0");
  });

  it("does not post more than the remaining book value", () => {
    expect(
      computeFixedAssetDepreciationAmount({
        bookValue: "50",
        depreciationRatePercent: "150",
      }),
    ).toBe("50");
  });

  it("rejects fixed assets with book value greater than cost", () => {
    expect(() =>
      assertFixedAssetValues({
        cost: 100,
        bookValue: 1000,
      }),
    ).toThrow("asset.bookValueExceedsCost");
  });
});
