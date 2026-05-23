import { describe, it, expect } from "vitest";
import { formatSlabCode, formatGroupCode } from "@/lib/codes";

describe("formatSlabCode", () => {
  it("formats year + zero-padded sequence", () => {
    expect(formatSlabCode(2026, 1)).toBe("SLB-26-000001");
    expect(formatSlabCode(2026, 42)).toBe("SLB-26-000042");
    expect(formatSlabCode(2030, 123456)).toBe("SLB-30-123456");
  });
});

describe("formatGroupCode", () => {
  it("formats year + zero-padded sequence", () => {
    expect(formatGroupCode(2026, 1)).toBe("GRP-26-000001");
    expect(formatGroupCode(2027, 7)).toBe("GRP-27-000007");
  });
});
