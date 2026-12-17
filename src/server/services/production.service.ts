import { prisma } from "@/lib/db";
import { snapshotInfo } from "@/lib/studio/price";
import { Decimal, area } from "@/lib/decimal";
import { nextJobNumber } from "@/lib/codes";
import { AppError, ConflictError, NotFoundError } from "@/lib/errors";
import {
  areProjectStagesResolved,
  canUpdateStageInOrder,
  canTransition,
  isTerminalJobStatus,
  type CreateJobInput,
  type JobConsumeInput,
  type JobStatus,
  type UpdateJobStatusInput,
  type UpdateProjectStageInput,
} from "@/lib/validation/production";
import type { Prisma, SlabStatus } from "@/generated/prisma";

function statusForRemaining(remaining: Decimal): SlabStatus {
  return remaining.lessThanOrEqualTo(0) ? "CONSUMED" : "PARTLY_USED";
}

function hoursToMinutes(hours: number | null | undefined): number | null {
  if (hours == null || !Number.isFinite(hours) || hours <= 0) return null;
  return Math.round(hours * 60);
}

// Default project lifecycle (1.8 / 1.11), seeded in order on every new project.
const DEFAULT_PROJECT_STAGES = [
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

/** Seed the default lifecycle stages for a project (idempotent via @@unique). */
export async function seedProjectStages(
  tx: Prisma.TransactionClient,
  jobId: string,
) {
  await tx.projectStage.createMany({
    data: DEFAULT_PROJECT_STAGES.map((kind, i) => ({ jobId, kind, sortOrder: i })),
    skipDuplicates: true,
  });
}

/** One production project per order, with seeded stages (idempotent). */
export async function createProjectForOrder(
  tx: Prisma.TransactionClient,
  args: { orderId: string; quoteId?: string | null },
): Promise<{ id: string }> {
  const existing = await tx.productionJob.findFirst({
    where: { orderId: args.orderId },
    select: { id: true },
  });
  if (existing) return existing;
  const jobNumber = await nextJobNumber(tx);
  const snapshot = args.quoteId ? snapshotInfo((await tx.quote.findUnique({
    where: {id:args.quoteId},select:{calculationInput:true}
  }))?.calculationInput) : null;
  const job = await tx.productionJob.create({
    data: {
      jobNumber,
      orderId: args.orderId,
      quoteId: args.quoteId ?? null,
      ...(snapshot ? {tileQuantity:snapshot.quantity,patternId:snapshot.patternId??null} : {}),
      status: "PLANNED",
    },
    select: { id: true },
  });
  await seedProjectStages(tx, job.id);
  return job;
}

export async function createJob(input: CreateJobInput, _actorId: string) {
  if (input.quoteId) {
    const quote = await prisma.quote.findUnique({
      where: { id: input.quoteId },
      select: { id: true },
    });
    if (!quote) throw new NotFoundError();
  }
  return prisma.$transaction(async (tx) => {
    const jobNumber = await nextJobNumber(tx);
    const job = await tx.productionJob.create({
      data: {
        jobNumber,
        quoteId: input.quoteId ?? null,
        status: "PLANNED",
        plannedDurationMinutes: hoursToMinutes(input.plannedDurationHours),
        notes: input.notes ?? null,
      },
    });
    await seedProjectStages(tx, job.id);
    return job;
  });
}

export async function listJobs() {
  return prisma.productionJob.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      _count: { select: { consumptions: true } },
      stages: { select: { kind: true, status: true, sortOrder: true } },
    },
  });
}

export async function getJob(id: string) {
  const job = await prisma.productionJob.findUnique({
    where: { id },
    include: {
      consumptions: {
        orderBy: { createdAt: "desc" },
        include: { slab: { select: { slabCode: true, material: { select: { name: true } } } } },
      },
      stages: { orderBy: { sortOrder: "asc" } },
      pattern: {
        select: {
          id: true,
          code: true,
          name: true,
          figureAreaM2: true,
          cutLengthMm: true,
          pieceCount: true,
          geometry: true,
        },
      },
    },
  });
  if (!job) return null;

  const quote = job.quoteId
    ? await prisma.quote.findUnique({
        where: { id: job.quoteId },
        select: { quoteNumber: true, title: true, quotedPrice: true, currency: true, calculationInput:true },
      })
    : null;

  return { ...job, quote:quote?{quoteNumber:quote.quoteNumber,title:quote.title,quotedPrice:quote.quotedPrice,currency:quote.currency,studioQuantity:snapshotInfo(quote.calculationInput)?.quantity}:null };
}

export async function updateJobStatus(
  id: string,
  input: UpdateJobStatusInput,
  _actorId: string,
) {
  const job = await prisma.productionJob.findUnique({
    where: { id },
    include: { stages: { select: { status: true } } },
  });
  if (!job) throw new NotFoundError();

  if (job.status !== input.status && !canTransition(job.status as JobStatus, input.status)) {
    throw new AppError("VALIDATION_ERROR", "production.invalidTransition", 422);
  }
  if (input.status === "COMPLETED" && !areProjectStagesResolved(job.stages)) {
    throw new AppError("VALIDATION_ERROR", "production.stagesIncomplete", 422);
  }

  const result = await prisma.productionJob.updateMany({
    where: { id, version: input.version },
    data: { status: input.status, version: { increment: 1 } },
  });
  if (result.count === 0) throw new ConflictError();

  return prisma.productionJob.findUniqueOrThrow({ where: { id } });
}

/** Consume slab area against a job: updates slab, writes CONSUMED_BY_JOB movement + JobConsumption. */
export async function consumeForJob(
  jobId: string,
  input: JobConsumeInput,
  actorId: string,
) {
  return prisma.$transaction(async (tx) => {
    const job = await tx.productionJob.findUnique({ where: { id: jobId } });
    if (!job) throw new NotFoundError();
    if (isTerminalJobStatus(job.status as JobStatus)) {
      throw new AppError("VALIDATION_ERROR", "production.jobClosed", 422);
    }

    const slab = await tx.slab.findUnique({ where: { id: input.slabId } });
    if (!slab) throw new NotFoundError();

    const remaining = new Decimal(slab.remainingUsableAreaM2.toString());
    const requested = area(input.areaUsedM2);
    if (requested.greaterThan(remaining)) {
      throw new AppError("VALIDATION_ERROR", "errors.notEnoughArea", 422);
    }

    const newRemaining = remaining.minus(requested);
    const updated = await tx.slab.updateMany({
      where: { id: input.slabId, version: input.slabVersion },
      data: {
        remainingUsableAreaM2: newRemaining.toString(),
        status: statusForRemaining(newRemaining),
        version: { increment: 1 },
      },
    });
    if (updated.count === 0) throw new ConflictError();

    const costImpact = new Decimal(slab.costPerM2.toString()).mul(requested);
    await tx.stockMovement.create({
      data: {
        movementType: "CONSUMED_BY_JOB",
        slabId: input.slabId,
        jobId,
        actorId,
        areaBeforeM2: remaining.toString(),
        areaChangeM2: requested.negated().toString(),
        areaAfterM2: newRemaining.toString(),
        costImpact: costImpact.negated().toDecimalPlaces(2).toString(),
        reason: `Consumed by job ${job.jobNumber}`,
      },
    });

    await tx.jobConsumption.create({
      data: {
        jobId,
        slabId: input.slabId,
        areaUsedM2: requested.toString(),
        notes: input.notes ?? null,
      },
    });

    return tx.slab.findUniqueOrThrow({ where: { id: input.slabId } });
  });
}

export interface RemnantMatch {
  id: string;
  slabCode: string;
  materialName: string;
  remainingUsableAreaM2: string;
  leftoverM2: string;
}

/** Find in-stock slabs/offcuts that can supply a required area (least leftover first). */
export async function findRemnantMatches(params: {
  materialId?: string | null;
  requiredAreaM2: number;
  wasteFactorPercent?: number;
}): Promise<RemnantMatch[]> {
  const waste = new Decimal(params.wasteFactorPercent ?? 0).div(100).add(1);
  const required = area(params.requiredAreaM2).mul(waste);

  const slabs = await prisma.slab.findMany({
    where: {
      status: { in: ["IN_STOCK", "PARTLY_USED"] },
      ...(params.materialId ? { materialId: params.materialId } : {}),
      remainingUsableAreaM2: { gte: required.toString() },
    },
    select: {
      id: true,
      slabCode: true,
      remainingUsableAreaM2: true,
      material: { select: { name: true } },
    },
    orderBy: { remainingUsableAreaM2: "asc" },
    take: 10,
  });

  return slabs.map((s) => {
    const remaining = new Decimal(s.remainingUsableAreaM2.toString());
    return {
      id: s.id,
      slabCode: s.slabCode,
      materialName: s.material.name,
      remainingUsableAreaM2: remaining.toString(),
      leftoverM2: remaining.minus(required).toDecimalPlaces(4).toString(),
    };
  });
}

/** Advance a project stage (sets started/completed timestamps; optimistic lock). */
export async function advanceStage(
  stageId: string,
  input: UpdateProjectStageInput,
  _actorId: string,
) {
  const stage = await prisma.projectStage.findUnique({
    where: { id: stageId },
    include: { job: { select: { status: true } } },
  });
  if (!stage) throw new NotFoundError();
  if (isTerminalJobStatus(stage.job.status as JobStatus)) {
    throw new AppError("VALIDATION_ERROR", "production.jobClosed", 422);
  }

  const stages = await prisma.projectStage.findMany({
    where: { jobId: stage.jobId },
    select: { id: true, sortOrder: true, status: true },
  });
  if (!canUpdateStageInOrder(stages, stageId, input.status)) {
    throw new AppError("VALIDATION_ERROR", "production.invalidStageOrder", 422);
  }

  const now = new Date();
  const data: Prisma.ProjectStageUpdateManyMutationInput = {
    status: input.status,
    version: { increment: 1 },
  };
  if (input.quantity !== undefined) data.quantity = input.quantity;
  if (input.notes !== undefined) data.notes = input.notes ?? null;
  if (input.status === "IN_PROGRESS" && !stage.startedAt) data.startedAt = now;
  if (input.status === "DONE") {
    data.completedAt = now;
    if (!stage.startedAt) data.startedAt = now;
  }

  const result = await prisma.projectStage.updateMany({
    where: { id: stageId, version: input.version },
    data,
  });
  if (result.count === 0) throw new ConflictError();
  return prisma.projectStage.findUniqueOrThrow({ where: { id: stageId } });
}

/** Set a project's tile quantity and/or linked design pattern. */
export async function updateProject(
  id: string,
  data: {
    tileQuantity?: number | null;
    patternId?: string | null;
    plannedDurationMinutes?: number | null;
  },
) {
  const job = await prisma.productionJob.findUnique({
    where: { id },
    select: { status: true },
  });
  if (!job) throw new NotFoundError();
  if (isTerminalJobStatus(job.status as JobStatus)) {
    throw new AppError("VALIDATION_ERROR", "production.jobClosed", 422);
  }

  return prisma.productionJob.update({
    where: { id },
    data,
    select: { id: true },
  });
}
