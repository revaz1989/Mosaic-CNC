import { describe, it, expect } from "vitest";
import { areaM2, costPerM2, money } from "@/lib/decimal";

describe("areaM2", () => {
  it("converts mm dimensions to square meters (4 dp)", () => {
    // 1000mm x 1000mm = 1 m²
    expect(areaM2(1000, 1000).toString()).toBe("1");
    // 2400mm x 1200mm = 2.88 m²
    expect(areaM2(2400, 1200).toString()).toBe("2.88");
    // 1234mm x 567mm = 0.699678 -> rounded to 4dp
    expect(areaM2(1234, 567).toString()).toBe("0.6997");
  });

  it("handles zero", () => {
    expect(areaM2(0, 1000).toString()).toBe("0");
  });
});

describe("costPerM2", () => {
  it("divides cost by area", () => {
    // 288 cost over 2.88 m² = 100 / m²
    expect(costPerM2(288, 2.88).toString()).toBe("100");
  });

  it("returns 0 when area is zero (no division by zero)", () => {
    expect(costPerM2(500, 0).toString()).toBe("0");
  });

  it("rounds to 2 decimal places", () => {
    expect(costPerM2(100, 3).toString()).toBe("33.33");
  });
});

describe("money", () => {
  it("rounds to 2 decimal places", () => {
    expect(money("12.345").toString()).toBe("12.35");
  });
});
