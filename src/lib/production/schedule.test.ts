import { describe, it, expect } from "vitest";
import {
  estimateSchedule,
  stageMinutes,
  currentStageKind,
  stageProgress,
  workingDays,
  STAGE_DURATIONS,
} from "./schedule";

const KINDS = [
  "TEMPLATES",
  "MATERIALS",
  "SIZE_DXF_ADJUST",
  "CUTTING",
  "ASSEMBLY",
  "GLUE_CURING",
  "PACKAGING",
  "DELIVERY",
  "INSTALLATION",
];

function defaultStages(status = "PENDING") {
  return KINDS.map((kind, i) => ({ kind, status, sortOrder: i }));
}

// Sum of all stage `base` durations (no drivers).
const BASE_TOTAL = KINDS.reduce((sum, k) => sum + STAGE_DURATIONS[k].base, 0);

describe("stageMinutes", () => {
  it("returns base for a fixed stage", () => {
    expect(stageMinutes("MATERIALS", {})).toBe(240);
    expect(stageMinutes("GLUE_CURING", { tileQuantity: 999 })).toBe(1440);
  });

  it("scales TEMPLATES with template count", () => {
    expect(stageMinutes("TEMPLATES", { templateCount: 0 })).toBe(120);
    expect(stageMinutes("TEMPLATES", { templateCount: 5 })).toBe(270);
  });

  it("scales cutting/assembly/installation with tile quantity", () => {
    expect(stageMinutes("CUTTING", { tileQuantity: 10 })).toBe(210); // 60 + 15*10
    expect(stageMinutes("ASSEMBLY", { tileQuantity: 10 })).toBe(360); // 60 + 30*10
    expect(stageMinutes("INSTALLATION", { tileQuantity: 10 })).toBe(540); // 240 + 30*10
  });

  it("returns 0 for an unknown kind", () => {
    expect(stageMinutes("NONSENSE", { tileQuantity: 5 })).toBe(0);
  });

  it("clamps negative / NaN / Infinity / fractional drivers", () => {
    expect(stageMinutes("TEMPLATES", { templateCount: -3 })).toBe(120);
    expect(stageMinutes("TEMPLATES", { templateCount: Number.NaN })).toBe(120);
    expect(stageMinutes("CUTTING", { tileQuantity: Infinity })).toBe(60);
    expect(stageMinutes("TEMPLATES", { templateCount: 2.9 })).toBe(180); // floor → 2
    expect(stageMinutes("TEMPLATES", { templateCount: null })).toBe(120);
    expect(stageMinutes("TEMPLATES", { templateCount: undefined })).toBe(120);
  });
});

describe("estimateSchedule", () => {
  it("handles an empty stage list", () => {
    expect(estimateSchedule({ stages: [] })).toEqual({
      totalMinutes: 0,
      remainingMinutes: 0,
      perStage: [],
    });
  });

  it("sums all stages when nothing is done and no drivers", () => {
    const r = estimateSchedule({ stages: defaultStages("PENDING") });
    expect(r.totalMinutes).toBe(BASE_TOTAL); // 2880
    expect(r.remainingMinutes).toBe(BASE_TOTAL);
    expect(r.perStage).toHaveLength(9);
    expect(r.perStage.every((s) => s.counted)).toBe(true);
  });

  it("adds driver-scaled minutes", () => {
    const r = estimateSchedule({
      stages: defaultStages("PENDING"),
      templateCount: 5, // +150 on TEMPLATES
      tileQuantity: 10, // +150 cut +300 asm +300 install = +750
    });
    expect(r.totalMinutes).toBe(BASE_TOTAL + 150 + 750); // 3780
    expect(r.remainingMinutes).toBe(BASE_TOTAL + 150 + 750);
  });

  it("excludes DONE stages from remaining but keeps them in total", () => {
    const stages = defaultStages("PENDING");
    stages[0].status = "DONE"; // TEMPLATES (120)
    const r = estimateSchedule({ stages });
    expect(r.totalMinutes).toBe(BASE_TOTAL);
    expect(r.remainingMinutes).toBe(BASE_TOTAL - 120);
  });

  it("excludes SKIPPED stages from both total and remaining", () => {
    const stages = defaultStages("PENDING");
    stages[8].status = "SKIPPED"; // INSTALLATION (240, no tiles)
    const r = estimateSchedule({ stages });
    expect(r.totalMinutes).toBe(BASE_TOTAL - 240);
    expect(r.remainingMinutes).toBe(BASE_TOTAL - 240);
    expect(r.perStage[8]).toMatchObject({ counted: false, minutes: 0 });
  });

  it("counts IN_PROGRESS toward remaining", () => {
    const stages = defaultStages("PENDING");
    stages[3].status = "IN_PROGRESS"; // CUTTING
    const r = estimateSchedule({ stages });
    expect(r.remainingMinutes).toBe(BASE_TOTAL);
  });

  it("is all-done → remaining 0, all-skipped → total 0", () => {
    expect(estimateSchedule({ stages: defaultStages("DONE") })).toMatchObject({
      totalMinutes: BASE_TOTAL,
      remainingMinutes: 0,
    });
    expect(estimateSchedule({ stages: defaultStages("SKIPPED") })).toMatchObject({
      totalMinutes: 0,
      remainingMinutes: 0,
    });
  });

  it("ignores unknown stage kinds in totals", () => {
    const r = estimateSchedule({
      stages: [
        { kind: "TEMPLATES", status: "PENDING" },
        { kind: "MYSTERY", status: "PENDING" },
      ],
    });
    expect(r.totalMinutes).toBe(120);
    expect(r.perStage[1]).toMatchObject({ counted: false, minutes: 0 });
  });
});

describe("currentStageKind", () => {
  it("is the first stage when all pending", () => {
    expect(currentStageKind(defaultStages("PENDING"))).toBe("TEMPLATES");
  });

  it("advances past DONE and SKIPPED stages", () => {
    const stages = defaultStages("PENDING");
    stages[0].status = "DONE"; // TEMPLATES
    stages[1].status = "SKIPPED"; // MATERIALS
    expect(currentStageKind(stages)).toBe("SIZE_DXF_ADJUST");
  });

  it("returns an IN_PROGRESS stage as current", () => {
    const stages = defaultStages("PENDING");
    stages[0].status = "DONE";
    stages[1].status = "IN_PROGRESS";
    expect(currentStageKind(stages)).toBe("MATERIALS");
  });

  it("is null when every stage is resolved or there are none", () => {
    expect(currentStageKind(defaultStages("DONE"))).toBeNull();
    expect(currentStageKind(defaultStages("SKIPPED"))).toBeNull();
    expect(currentStageKind([])).toBeNull();
  });

  it("respects sortOrder regardless of array order", () => {
    const shuffled = [
      { kind: "CUTTING", status: "PENDING", sortOrder: 3 },
      { kind: "TEMPLATES", status: "DONE", sortOrder: 0 },
      { kind: "MATERIALS", status: "PENDING", sortOrder: 1 },
    ];
    expect(currentStageKind(shuffled)).toBe("MATERIALS");
  });
});

describe("stageProgress", () => {
  it("counts DONE and SKIPPED as resolved", () => {
    const stages = defaultStages("PENDING");
    stages[0].status = "DONE";
    stages[1].status = "DONE";
    stages[2].status = "SKIPPED";
    expect(stageProgress(stages)).toEqual({ resolved: 3, total: 9 });
  });

  it("handles empty and fully-resolved lists", () => {
    expect(stageProgress([])).toEqual({ resolved: 0, total: 0 });
    expect(stageProgress(defaultStages("DONE"))).toEqual({ resolved: 9, total: 9 });
  });
});

describe("workingDays", () => {
  it("rounds up to whole working days (8h)", () => {
    expect(workingDays(0)).toBe(0);
    expect(workingDays(480)).toBe(1);
    expect(workingDays(481)).toBe(2);
    expect(workingDays(2880)).toBe(6);
  });

  it("treats negative / non-finite as 0", () => {
    expect(workingDays(-10)).toBe(0);
    expect(workingDays(Number.NaN)).toBe(0);
  });
});
