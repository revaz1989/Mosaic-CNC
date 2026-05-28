import { describe, it, expect } from "vitest";
import {
  DEFAULT_MACHINE_PROFILE,
  machineProfileSchema,
  resolveCutRate,
  checkFeasibility,
  type MachineProfile,
} from "./machine";

const profile = DEFAULT_MACHINE_PROFILE;

describe("machineProfileSchema", () => {
  it("fills defaults incl. the seeded cut table", () => {
    expect(profile.bedWidthMm).toBe(3000);
    expect(profile.maxThicknessMm).toBe(200);
    expect(profile.cutRates.length).toBeGreaterThan(10);
    expect(profile.cutRates.some((r) => r.materialType === "Granite")).toBe(true);
  });

  it("respects an explicitly empty cut table (no re-seed)", () => {
    const p = machineProfileSchema.parse({ cutRates: [] });
    expect(p.cutRates).toEqual([]);
  });

  it("coerces numeric strings from form input", () => {
    const p = machineProfileSchema.parse({ bedWidthMm: "2500", maxThicknessMm: "120" });
    expect(p.bedWidthMm).toBe(2500);
    expect(p.maxThicknessMm).toBe(120);
  });
});

describe("resolveCutRate", () => {
  it("returns an exact band as 'table'", () => {
    const r = resolveCutRate(profile, "Granite", 20);
    expect(r).toEqual({ feedRateMmMin: 75, pierceSeconds: 8, source: "table" });
  });

  it("is case-insensitive on material type", () => {
    expect(resolveCutRate(profile, "granite", 20).feedRateMmMin).toBe(75);
    expect(resolveCutRate(profile, "  MARBLE ", 10).feedRateMmMin).toBe(180);
  });

  it("linearly interpolates between bands", () => {
    // Granite 20mm=75, 30mm=48 -> 25mm = midpoint 61.5
    const r = resolveCutRate(profile, "Granite", 25);
    expect(r.source).toBe("interpolated");
    expect(r.feedRateMmMin).toBeCloseTo(61.5, 5);
    expect(r.pierceSeconds).toBeCloseTo(10, 5); // 8..12 midpoint
  });

  it("clamps to the nearest band below the thinnest / above the thickest", () => {
    const thin = resolveCutRate(profile, "Granite", 5); // < 10mm
    expect(thin).toMatchObject({ feedRateMmMin: 120, source: "interpolated" });
    const thick = resolveCutRate(profile, "Granite", 80); // > 40mm
    expect(thick).toMatchObject({ feedRateMmMin: 30, source: "interpolated" });
  });

  it("falls back when material has no rows or inputs are missing", () => {
    expect(resolveCutRate(profile, "Wood", 10)).toEqual({
      feedRateMmMin: profile.cutSpeedDefaultMmMin,
      pierceSeconds: profile.pierceSecondsDefault,
      source: "fallback",
    });
    expect(resolveCutRate(profile, null, 10).source).toBe("fallback");
    expect(resolveCutRate(profile, "Granite", 0).source).toBe("fallback");
    expect(resolveCutRate(profile, "Granite", null).source).toBe("fallback");
  });

  it("handles a Metal gap (20mm and 40mm exist, 30mm interpolates)", () => {
    // Metal 20=32, 40=20 -> 30mm = 26
    const r = resolveCutRate(profile, "Metal", 30);
    expect(r.feedRateMmMin).toBeCloseTo(26, 5);
    expect(r.source).toBe("interpolated");
  });
});

describe("checkFeasibility", () => {
  it("passes a normal part", () => {
    const res = checkFeasibility(profile, {
      widthMm: 1000,
      heightMm: 800,
      thicknessMm: 20,
      materialType: "Marble",
    });
    expect(res.ok).toBe(true);
    expect(res.issues).toEqual([]);
  });

  it("errors when the part exceeds the bed in both orientations", () => {
    const res = checkFeasibility(profile, {
      widthMm: 3500,
      heightMm: 2500,
      thicknessMm: 20,
      materialType: "Marble",
    });
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === "feas.exceedsBed" && i.level === "error")).toBe(true);
  });

  it("accepts a part that only fits when rotated", () => {
    // usable = 2980 x 1980. 1900x2900 doesn't fit normally but fits rotated.
    const res = checkFeasibility(profile, {
      widthMm: 1900,
      heightMm: 2900,
      thicknessMm: 20,
      materialType: "Marble",
    });
    expect(res.issues.some((i) => i.code === "feas.exceedsBed")).toBe(false);
  });

  it("errors when thickness exceeds the machine max", () => {
    const res = checkFeasibility(profile, { thicknessMm: 250, materialType: "Marble" });
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === "feas.tooThick")).toBe(true);
  });

  it("warns (not errors) when thickness is beyond the cut-table coverage", () => {
    const res = checkFeasibility(profile, { thicknessMm: 60, materialType: "Marble" });
    expect(res.ok).toBe(true);
    expect(res.issues.some((i) => i.code === "feas.thicknessExtrapolated" && i.level === "warning")).toBe(true);
  });

  it("warns when the material has no cut data", () => {
    const res = checkFeasibility(profile, { thicknessMm: 20, materialType: "Other" });
    expect(res.issues.some((i) => i.code === "feas.noCutData")).toBe(true);
    expect(res.ok).toBe(true);
  });

  it("warns on too-small hole, part and radius", () => {
    const res = checkFeasibility(profile, {
      materialType: "Marble",
      thicknessMm: 20,
      smallestHoleMm: 1.0, // < 1.5
      smallestPartMm: 5, // < 10
      minInternalRadiusMm: 0.3, // < 0.8
    });
    const codes = res.issues.map((i) => i.code);
    expect(codes).toContain("feas.holeTooSmall");
    expect(codes).toContain("feas.partTooSmall");
    expect(codes).toContain("feas.radiusTooSmall");
    expect(res.ok).toBe(true); // all warnings
  });

  it("ignores optional minimums when not provided", () => {
    const res = checkFeasibility(profile, { widthMm: 500, heightMm: 500, thicknessMm: 15, materialType: "Granite" });
    expect(res.issues).toEqual([]);
  });

  it("respects a customised profile envelope", () => {
    const small: MachineProfile = { ...profile, bedWidthMm: 1000, bedHeightMm: 1000, edgeMarginMm: 0 };
    const res = checkFeasibility(small, { widthMm: 1200, heightMm: 200, thicknessMm: 10, materialType: "Marble" });
    expect(res.ok).toBe(false);
  });
});
