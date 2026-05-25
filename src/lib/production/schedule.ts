/**
 * Project scheduling estimator (1.11).
 *
 * Pure, dependency-free, deterministic — no `Date.now()`, no I/O — so it is
 * safe on client and server and trivially unit-testable. The display layer
 * turns the returned minutes into hours / working days / a finish date.
 *
 * Model: every stage has a fixed `base` effort plus optional drivers that scale
 * with the project — the number of TEMPLATES (1.11: "the number of templates
 * affects production speed") and the tile quantity (more tiles = more cutting,
 * assembly, installation). Durations are whole minutes so arithmetic is exact.
 */

/** Per-stage effort, in minutes. `base` is fixed setup; the rest scale with a driver. */
interface StageDuration {
  base: number;
  /** extra minutes per template (TEMPLATES stage only). */
  perTemplate?: number;
  /** extra minutes per tile produced. */
  perTile?: number;
}

/**
 * Default effort model. Hard-coded for now (like a sensible default before the
 * owner tunes it); can later move to costing/settings without touching callers.
 */
export const STAGE_DURATIONS: Record<string, StageDuration> = {
  TEMPLATES: { base: 120, perTemplate: 30 },
  MATERIALS: { base: 240 },
  SIZE_DXF_ADJUST: { base: 120 },
  CUTTING: { base: 60, perTile: 15 },
  ASSEMBLY: { base: 60, perTile: 30 },
  GLUE_CURING: { base: 1440 },
  PACKAGING: { base: 120 },
  DELIVERY: { base: 480 },
  INSTALLATION: { base: 240, perTile: 30 },
};

/** Minutes treated as one working day for day-count display. */
export const WORKING_MINUTES_PER_DAY = 8 * 60;

export interface ScheduleStageInput {
  kind: string;
  status: string;
}

export interface ScheduleStageEstimate {
  kind: string;
  status: string;
  minutes: number;
  /** false for SKIPPED stages or unknown kinds — excluded from the totals. */
  counted: boolean;
}

export interface ScheduleEstimate {
  /** effort of every non-skipped stage. */
  totalMinutes: number;
  /** effort of stages not yet DONE (and not skipped) — what's left to do. */
  remainingMinutes: number;
  perStage: ScheduleStageEstimate[];
}

/** Coerce a driver count to a safe non-negative integer (handles null/NaN/Infinity/negatives). */
function clampCount(n: number | null | undefined): number {
  if (n == null || !Number.isFinite(n) || n <= 0) return 0;
  return Math.floor(n);
}

/** Estimated effort (minutes) for one stage given the project drivers. */
export function stageMinutes(
  kind: string,
  drivers: { templateCount?: number | null; tileQuantity?: number | null },
): number {
  const cfg = STAGE_DURATIONS[kind];
  if (!cfg) return 0;
  let minutes = cfg.base;
  if (cfg.perTemplate) minutes += cfg.perTemplate * clampCount(drivers.templateCount);
  if (cfg.perTile) minutes += cfg.perTile * clampCount(drivers.tileQuantity);
  return minutes;
}

/**
 * Estimate total and remaining effort for a project.
 * SKIPPED stages (and unknown kinds) contribute nothing; DONE stages count
 * toward the total but not toward the remaining work.
 */
export function estimateSchedule(params: {
  stages: ScheduleStageInput[];
  templateCount?: number | null;
  tileQuantity?: number | null;
}): ScheduleEstimate {
  const drivers = {
    templateCount: params.templateCount,
    tileQuantity: params.tileQuantity,
  };
  let totalMinutes = 0;
  let remainingMinutes = 0;
  const perStage = params.stages.map<ScheduleStageEstimate>((s) => {
    const counted = s.status !== "SKIPPED" && STAGE_DURATIONS[s.kind] != null;
    const minutes = counted ? stageMinutes(s.kind, drivers) : 0;
    if (counted) {
      totalMinutes += minutes;
      if (s.status !== "DONE") remainingMinutes += minutes;
    }
    return { kind: s.kind, status: s.status, minutes, counted };
  });
  return { totalMinutes, remainingMinutes, perStage };
}

/** Whole working days for a minute total (rounds up; 0 stays 0). */
export function workingDays(minutes: number): number {
  if (!Number.isFinite(minutes) || minutes <= 0) return 0;
  return Math.ceil(minutes / WORKING_MINUTES_PER_DAY);
}

/**
 * The project's current stage = the first stage (by sortOrder) that is neither
 * DONE nor SKIPPED. Returns null when every stage is resolved (i.e. complete)
 * or when there are no stages.
 */
export function currentStageKind(
  stages: { kind: string; status: string; sortOrder: number }[],
): string | null {
  const next = [...stages]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .find((s) => s.status !== "DONE" && s.status !== "SKIPPED");
  return next ? next.kind : null;
}

/** Resolved (DONE or SKIPPED) vs total stage counts, for a progress indicator. */
export function stageProgress(stages: { status: string }[]): {
  resolved: number;
  total: number;
} {
  const resolved = stages.filter(
    (s) => s.status === "DONE" || s.status === "SKIPPED",
  ).length;
  return { resolved, total: stages.length };
}
