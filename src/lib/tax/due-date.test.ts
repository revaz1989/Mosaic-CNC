import { describe, it, expect } from "vitest";
import { filingDueDate, rollToBusinessDay } from "./due-date";

const iso = (d: Date) => d.toISOString().slice(0, 10);

describe("filingDueDate (Art. 4 §6 weekend roll-forward)", () => {
  it("rolls a Sunday 15th to Monday 16th", () => {
    // Period 2026-02 → 15 Mar 2026 is a Sunday → 16 Mar 2026 (Mon).
    expect(iso(filingDueDate("2026-02"))).toBe("2026-03-16");
  });

  it("rolls a Saturday 15th to Monday 17th", () => {
    // Period 2024-05 → 15 Jun 2024 is a Saturday → 17 Jun 2024 (Mon).
    expect(iso(filingDueDate("2024-05"))).toBe("2024-06-17");
  });

  it("leaves a weekday 15th unchanged", () => {
    // Period 2026-03 → 15 Apr 2026 is a Wednesday.
    expect(iso(filingDueDate("2026-03"))).toBe("2026-04-15");
  });

  it("rollToBusinessDay is a no-op on a weekday", () => {
    const wed = new Date(Date.UTC(2026, 3, 15)); // Wed 15 Apr 2026
    expect(iso(rollToBusinessDay(wed))).toBe("2026-04-15");
  });
});
