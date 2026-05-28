import { z } from "zod";

/**
 * Machine profile — the workshop's waterjet envelope, process defaults, and a
 * material×thickness cutting table. Stored as one `AppSetting` row (key
 * "machineProfile"), read/written like costingRates. Pure module: no I/O, safe
 * on client and server. Costs live in costingRates; this holds physics + limits.
 */

// Material types mirror the inventory catalog (catalog-forms.tsx).
export const MACHINE_MATERIAL_TYPES = [
  "Marble",
  "Granite",
  "Travertine",
  "Onyx",
  "Limestone",
  "Metal",
  "Other",
] as const;
export type MachineMaterialType = (typeof MACHINE_MATERIAL_TYPES)[number];

export const cutRateRowSchema = z.object({
  id: z.string().optional(),
  materialType: z.string().min(1).default("Marble"),
  thicknessMm: z.coerce.number().positive().default(10),
  feedRateMmMin: z.coerce.number().positive().default(120),
  pierceSeconds: z.coerce.number().nonnegative().default(5),
});
export type CutRateRow = z.infer<typeof cutRateRowSchema>;

function seedRow(
  materialType: MachineMaterialType,
  thicknessMm: number,
  feedRateMmMin: number,
  pierceSeconds: number,
): CutRateRow {
  return {
    id: `${materialType.toLowerCase()}-${thicknessMm}`,
    materialType,
    thicknessMm,
    feedRateMmMin,
    pierceSeconds,
  };
}

// Seeded cutting table — estimates anchored to the supplied WAMIT docs
// (granite ~120 mm/min thin, dropping with thickness; steel 40 mm ~20 mm/min).
// Editable in Settings → Machine profile.
export const DEFAULT_CUT_RATES: CutRateRow[] = [
  seedRow("Marble", 10, 180, 4),
  seedRow("Marble", 20, 110, 6),
  seedRow("Marble", 30, 70, 9),
  seedRow("Marble", 40, 45, 12),
  seedRow("Granite", 10, 120, 5),
  seedRow("Granite", 20, 75, 8),
  seedRow("Granite", 30, 48, 12),
  seedRow("Granite", 40, 30, 16),
  seedRow("Travertine", 10, 200, 4),
  seedRow("Travertine", 20, 120, 6),
  seedRow("Travertine", 30, 80, 8),
  seedRow("Travertine", 40, 50, 11),
  seedRow("Limestone", 10, 210, 3),
  seedRow("Limestone", 20, 130, 5),
  seedRow("Limestone", 30, 85, 8),
  seedRow("Limestone", 40, 55, 10),
  seedRow("Onyx", 10, 170, 4),
  seedRow("Onyx", 20, 105, 6),
  seedRow("Onyx", 30, 68, 9),
  seedRow("Onyx", 40, 43, 12),
  seedRow("Metal", 10, 55, 6),
  seedRow("Metal", 20, 32, 12),
  seedRow("Metal", 40, 20, 22),
];

export const machineProfileSchema = z.object({
  // Envelope / feasibility limits
  bedWidthMm: z.coerce.number().positive().default(3000), // X travel
  bedHeightMm: z.coerce.number().positive().default(2000), // Y travel
  maxThicknessMm: z.coerce.number().positive().default(200),
  minHoleMm: z.coerce.number().nonnegative().default(1.5),
  minInternalRadiusMm: z.coerce.number().nonnegative().default(0.8),
  minPartMm: z.coerce.number().nonnegative().default(10),
  edgeMarginMm: z.coerce.number().nonnegative().default(10),
  // Jet / process
  pressureMpa: z.coerce.number().nonnegative().default(380),
  orificeMm: z.coerce.number().positive().default(0.3),
  mixingTubeMm: z.coerce.number().positive().default(1.0),
  abrasiveMesh: z.coerce.number().nonnegative().default(80),
  kerfWidthMm: z.coerce.number().nonnegative().default(1.1),
  standoffMm: z.coerce.number().nonnegative().default(3),
  // Time model
  rapidSpeedMmMin: z.coerce.number().positive().default(6000),
  setupMinutes: z.coerce.number().nonnegative().default(20),
  pierceSecondsDefault: z.coerce.number().nonnegative().default(5),
  cutSpeedDefaultMmMin: z.coerce.number().positive().default(180),
  // Material × thickness cutting table
  cutRates: z.array(cutRateRowSchema).default(DEFAULT_CUT_RATES),
});
export type MachineProfile = z.infer<typeof machineProfileSchema>;

/** A parsed profile filled entirely with defaults (incl. the seeded cut table). */
export const DEFAULT_MACHINE_PROFILE: MachineProfile =
  machineProfileSchema.parse({});

// ---------------------------------------------------------------------------
// Cut-rate resolution
// ---------------------------------------------------------------------------

export type CutRateSource = "table" | "interpolated" | "fallback";

export interface ResolvedCutRate {
  feedRateMmMin: number;
  pierceSeconds: number;
  source: CutRateSource;
}

function sameMaterial(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * Resolve the feed rate + pierce time for a material at a given thickness:
 *  - exact thickness band  -> "table"
 *  - between/outside bands  -> linear interpolation / nearest band ("interpolated")
 *  - no rows for material   -> profile fallbacks ("fallback")
 */
export function resolveCutRate(
  profile: MachineProfile,
  materialType: string | null | undefined,
  thicknessMm: number | null | undefined,
): ResolvedCutRate {
  const fallback: ResolvedCutRate = {
    feedRateMmMin: profile.cutSpeedDefaultMmMin,
    pierceSeconds: profile.pierceSecondsDefault,
    source: "fallback",
  };
  if (!materialType || thicknessMm == null || !(thicknessMm > 0)) {
    return fallback;
  }

  const rows = profile.cutRates
    .filter((r) => sameMaterial(r.materialType, materialType))
    .slice()
    .sort((a, b) => a.thicknessMm - b.thicknessMm);
  if (rows.length === 0) return fallback;

  // Exact match.
  const exact = rows.find((r) => r.thicknessMm === thicknessMm);
  if (exact) {
    return {
      feedRateMmMin: exact.feedRateMmMin,
      pierceSeconds: exact.pierceSeconds,
      source: "table",
    };
  }

  // Below the thinnest / above the thickest band -> nearest band.
  if (thicknessMm <= rows[0].thicknessMm) {
    return {
      feedRateMmMin: rows[0].feedRateMmMin,
      pierceSeconds: rows[0].pierceSeconds,
      source: "interpolated",
    };
  }
  const last = rows[rows.length - 1];
  if (thicknessMm >= last.thicknessMm) {
    return {
      feedRateMmMin: last.feedRateMmMin,
      pierceSeconds: last.pierceSeconds,
      source: "interpolated",
    };
  }

  // Between two bands -> linear interpolation.
  let lo = rows[0];
  let hi = rows[rows.length - 1];
  for (let i = 0; i < rows.length - 1; i++) {
    if (rows[i].thicknessMm <= thicknessMm && thicknessMm <= rows[i + 1].thicknessMm) {
      lo = rows[i];
      hi = rows[i + 1];
      break;
    }
  }
  const span = hi.thicknessMm - lo.thicknessMm;
  const f = span === 0 ? 0 : (thicknessMm - lo.thicknessMm) / span;
  return {
    feedRateMmMin: lo.feedRateMmMin + (hi.feedRateMmMin - lo.feedRateMmMin) * f,
    pierceSeconds: lo.pierceSeconds + (hi.pierceSeconds - lo.pierceSeconds) * f,
    source: "interpolated",
  };
}

// ---------------------------------------------------------------------------
// Feasibility
// ---------------------------------------------------------------------------

export interface FeasibilityGeometry {
  widthMm?: number | null;
  heightMm?: number | null;
  thicknessMm?: number | null;
  materialType?: string | null;
  /** Optional, hand-entered feature minimums (DXF doesn't classify these yet). */
  smallestHoleMm?: number | null;
  smallestPartMm?: number | null;
  minInternalRadiusMm?: number | null;
}

export interface FeasibilityIssue {
  level: "error" | "warning";
  /** i18n key, e.g. "feas.exceedsBed". */
  code: string;
  params?: Record<string, string | number>;
}

export interface FeasibilityResult {
  ok: boolean; // false when any error-level issue is present
  issues: FeasibilityIssue[];
}

function num(v: number | null | undefined): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/** Round for display in warning messages (keeps params tidy). */
function r1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function checkFeasibility(
  profile: MachineProfile,
  geom: FeasibilityGeometry,
): FeasibilityResult {
  const issues: FeasibilityIssue[] = [];

  const w = num(geom.widthMm);
  const h = num(geom.heightMm);
  const thickness = num(geom.thicknessMm);

  // 1. Bed fit (try both orientations against the usable area).
  if (w != null && h != null && w > 0 && h > 0) {
    const usableW = Math.max(0, profile.bedWidthMm - 2 * profile.edgeMarginMm);
    const usableH = Math.max(0, profile.bedHeightMm - 2 * profile.edgeMarginMm);
    const fitsNormal = w <= usableW && h <= usableH;
    const fitsRotated = w <= usableH && h <= usableW;
    if (!fitsNormal && !fitsRotated) {
      issues.push({
        level: "error",
        code: "feas.exceedsBed",
        params: { w: r1(w), h: r1(h), bedW: r1(usableW), bedH: r1(usableH) },
      });
    }
  }

  // 2/3. Thickness vs machine max and vs cut-table coverage.
  if (thickness != null && thickness > 0) {
    if (thickness > profile.maxThicknessMm) {
      issues.push({
        level: "error",
        code: "feas.tooThick",
        params: { thickness: r1(thickness), max: profile.maxThicknessMm },
      });
    } else if (geom.materialType) {
      const bands = profile.cutRates.filter((rr) =>
        sameMaterial(rr.materialType, geom.materialType as string),
      );
      const maxBand = bands.reduce((m, rr) => Math.max(m, rr.thicknessMm), 0);
      if (bands.length > 0 && thickness > maxBand) {
        issues.push({
          level: "warning",
          code: "feas.thicknessExtrapolated",
          params: { thickness: r1(thickness), max: maxBand },
        });
      }
    }
  }

  // 7. Material with no cut data.
  if (geom.materialType) {
    const bands = profile.cutRates.filter((rr) =>
      sameMaterial(rr.materialType, geom.materialType as string),
    );
    if (bands.length === 0) {
      issues.push({ level: "warning", code: "feas.noCutData" });
    }
  }

  // 4. Smallest hole.
  const hole = num(geom.smallestHoleMm);
  if (hole != null && hole > 0 && hole < profile.minHoleMm) {
    issues.push({
      level: "warning",
      code: "feas.holeTooSmall",
      params: { hole: r1(hole), min: profile.minHoleMm },
    });
  }

  // 5. Smallest internal radius.
  const radius = num(geom.minInternalRadiusMm);
  if (radius != null && radius > 0 && radius < profile.minInternalRadiusMm) {
    issues.push({
      level: "warning",
      code: "feas.radiusTooSmall",
      params: { radius: r1(radius), min: profile.minInternalRadiusMm },
    });
  }

  // 6. Smallest part (may fall through the support slats).
  const part = num(geom.smallestPartMm);
  if (part != null && part > 0 && part < profile.minPartMm) {
    issues.push({
      level: "warning",
      code: "feas.partTooSmall",
      params: { part: r1(part), min: profile.minPartMm },
    });
  }

  return { ok: !issues.some((i) => i.level === "error"), issues };
}
