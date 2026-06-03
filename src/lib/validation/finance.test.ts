import { describe, expect, it } from "vitest";
import {
  createExpenseSchema,
  createFixedAssetSchema,
} from "@/lib/validation/finance";

describe("finance validation", () => {
  it("rejects deductible VAT on non-business expenses", () => {
    const parsed = createExpenseSchema.safeParse({
      date: "2026-06-03",
      category: "REPRESENTATION",
      netAmount: 100,
      vatRate: 18,
      vatDeductible: true,
      isBusinessRelated: false,
      reverseCharge: false,
    });

    expect(parsed.success).toBe(false);
  });

  it("rejects reverse charge unless the category is non-resident services", () => {
    const parsed = createExpenseSchema.safeParse({
      date: "2026-06-03",
      category: "RENT",
      netAmount: 100,
      vatRate: 18,
      vatDeductible: true,
      isBusinessRelated: true,
      reverseCharge: true,
    });

    expect(parsed.success).toBe(false);
  });

  it("allows reverse charge for non-resident services", () => {
    const parsed = createExpenseSchema.safeParse({
      date: "2026-06-03",
      category: "SERVICES_NONRES",
      netAmount: 100,
      vatRate: 18,
      vatDeductible: true,
      isBusinessRelated: true,
      reverseCharge: true,
    });

    expect(parsed.success).toBe(true);
  });

  it("rejects fixed assets whose book value exceeds cost", () => {
    const parsed = createFixedAssetSchema.safeParse({
      name: "Impossible asset",
      acquiredAt: "2026-06-03",
      cost: 100,
      bookValue: 1000,
      depreciationRatePercent: 10,
      isRealEstate: false,
    });

    expect(parsed.success).toBe(false);
  });
});
