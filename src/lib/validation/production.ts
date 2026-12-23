import { z } from "zod";

export const JOB_STATUSES = [
  "PLANNED",
  "STOCK_CONFIRMED",
  "CUTTING",
  "CUTTING_STOPPED",
  "ASSEMBLY",
  "COMPLETED",
  "CANCELLED",
] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

const hours = z.coerce.number().min(0.25).max(100000);
const tileCount = z.coerce.number().int().positive().max(10_000_000);
export const createJobSchema = z.strictObject({
  patternId: z.string().trim().min(1).optional(),
  tileQuantity: tileCount.optional(),
  plannedDurationHours: hours.optional(),
  notes: z.string().max(2000).nullish(),
});
export type CreateJobInput = z.infer<typeof createJobSchema>;

const checked = z.literal("on");
const count = z
  .union([z.string().trim().min(1), z.number()])
  .transform(Number)
  .pipe(z.number().int().min(0).max(10_000_000));
const command = { version: z.coerce.number().int().positive() };

// Every write has one narrowly scoped intent. There is no general status setter.
export const workflowCommandSchema = z.discriminatedUnion("action", [
  z.strictObject({
    ...command,
    action: z.literal("prepare"),
    templates: count,
    cam: z.string().trim().min(1).max(120),
    verified: checked,
    stock: checked,
    tileQuantity: tileCount.optional(),
    patternId: z.string().trim().min(1).optional(),
    plannedDurationHours: hours.optional(),
    delivery: checked.optional(),
    installation: checked.optional(),
  }),
  z.strictObject({
    ...command,
    action: z.literal("consume"),
    confirmLayout: checked.optional(),
    slabCode: z.string().trim().min(1).max(200),
    areaUsedM2: z.coerce.number().min(0.0001).max(99_999_999.9999),
    notes: z.string().trim().max(500).optional(),
  }),
  z.strictObject({ ...command, action: z.literal("first"), checked }),
  z.strictObject({
    ...command,
    action: z.literal("cure"),
    hours: z
      .union([z.number(), z.string().trim().min(1)])
      .transform(Number)
      .pipe(z.number().min(0).max(8760)),
    checked,
  }),
  z.strictObject({
    ...command,
    action: z.literal("pack"),
    accepted: tileCount,
    recuts: count,
    inspected: checked,
    packed: checked,
  }),
  z.strictObject({
    ...command,
    action: z.literal("cancel"),
    reason: z.string().trim().min(1).max(500),
  }),
  z.strictObject({
    ...command,
    action: z.enum([
      "reserve",
      "cut",
      "pause",
      "resume",
      "assemble",
      "deliver",
      "install",
      "handover",
    ]),
  }),
]);
export type WorkflowCommand = z.infer<typeof workflowCommandSchema>;

// Allowed status transitions. CANCELLED reachable from any non-terminal state.
export const JOB_TRANSITIONS: Record<JobStatus, JobStatus[]> = {
  PLANNED: ["STOCK_CONFIRMED", "CANCELLED"],
  STOCK_CONFIRMED: ["CUTTING", "CANCELLED"],
  CUTTING: ["CUTTING_STOPPED", "ASSEMBLY", "CANCELLED"],
  CUTTING_STOPPED: ["CUTTING", "CANCELLED"],
  ASSEMBLY: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

export function canTransition(from: JobStatus, to: JobStatus): boolean {
  return JOB_TRANSITIONS[from]?.includes(to) ?? false;
}

export function isTerminalJobStatus(status: JobStatus): boolean {
  return status === "COMPLETED" || status === "CANCELLED";
}

// --- Project stages (1.8 / 1.11) ------------------------------------------

export const PROJECT_STAGE_KINDS = [
  "TEMPLATES",
  "MATERIALS",
  "SIZE_DXF_ADJUST",
  "CUTTING",
  "ASSEMBLY",
  "GLUE_CURING",
  "PACKAGING",
  "DELIVERY",
  "INSTALLATION",
] as const;
export type ProjectStageKindValue = (typeof PROJECT_STAGE_KINDS)[number];

export const PROJECT_STAGE_STATUSES = [
  "PENDING",
  "IN_PROGRESS",
  "DONE",
  "SKIPPED",
] as const;
export type ProjectStageStatusValue = (typeof PROJECT_STAGE_STATUSES)[number];

export const updateProjectStageSchema = z.object({
  version: z.coerce.number().int().nonnegative(),
  status: z.enum(PROJECT_STAGE_STATUSES),
  quantity: z
    .preprocess(
      (value) => (value === "" || value == null ? null : value),
      z.coerce.number().int().nonnegative().nullable(),
    )
    .optional(),
  notes: z.string().max(500).nullish(),
});
export type UpdateProjectStageInput = z.infer<typeof updateProjectStageSchema>;

export function isResolvedProjectStageStatus(status: string): boolean {
  return status === "DONE" || status === "SKIPPED";
}

export function areProjectStagesResolved(
  stages: { status: string }[],
): boolean {
  return (
    stages.length > 0 &&
    stages.every((stage) => isResolvedProjectStageStatus(stage.status))
  );
}

export function canUpdateStageInOrder(
  stages: { id: string; sortOrder: number; status: string }[],
  stageId: string,
  nextStatus: ProjectStageStatusValue,
): boolean {
  const ordered = [...stages].sort((a, b) => a.sortOrder - b.sortOrder);
  const index = ordered.findIndex((stage) => stage.id === stageId);
  if (index === -1) return false;

  const previousStagesResolved = ordered
    .slice(0, index)
    .every((stage) => isResolvedProjectStageStatus(stage.status));
  if (nextStatus !== "PENDING" && !previousStagesResolved) return false;

  const laterStagesUntouched = ordered
    .slice(index + 1)
    .every((stage) => stage.status === "PENDING");
  if (!isResolvedProjectStageStatus(nextStatus) && !laterStagesUntouched) {
    return false;
  }

  return true;
}
