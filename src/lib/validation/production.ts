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

export const createJobSchema = z.object({
  quoteId: z.string().min(1).nullish(),
  plannedDurationHours: z.coerce.number().min(0.25).optional(),
  notes: z.string().max(2000).nullish(),
});
export type CreateJobInput = z.infer<typeof createJobSchema>;

export const updateJobStatusSchema = z.object({
  version: z.coerce.number().int().nonnegative(),
  status: z.enum(JOB_STATUSES),
});
export type UpdateJobStatusInput = z.infer<typeof updateJobStatusSchema>;

export const jobConsumeSchema = z.object({
  slabId: z.string().min(1),
  slabVersion: z.coerce.number().int().nonnegative(),
  areaUsedM2: z.coerce.number().positive(),
  notes: z.string().max(500).nullish(),
});
export type JobConsumeInput = z.infer<typeof jobConsumeSchema>;

// Allowed status transitions. CANCELLED reachable from any non-terminal state.
export const JOB_TRANSITIONS: Record<JobStatus, JobStatus[]> = {
  PLANNED: ["STOCK_CONFIRMED", "CANCELLED"],
  STOCK_CONFIRMED: ["CUTTING", "CANCELLED"],
  CUTTING: ["CUTTING_STOPPED", "ASSEMBLY", "CANCELLED"],
  CUTTING_STOPPED: ["CUTTING", "ASSEMBLY", "CANCELLED"],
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
