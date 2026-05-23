import { prisma } from "@/lib/db";
import { Decimal, area } from "@/lib/decimal";
import { nextJobNumber } from "@/lib/codes";
import { AppError, ConflictError, NotFoundError } from "@/lib/errors";
import {
  canTransition,
  isTerminalJobStatus,
  type CreateJobInput,
  type JobConsumeInput,
  type JobStatus,
  type UpdateJobStatusInput,
} from "@/lib/validation/production";
import type { SlabStatus } from "@/generated/prisma";

function statusForRemaining(remaining: Decimal): SlabStatus {
  return remaining.lessThanOrEqualTo(0) ? "CONSUMED" : "PARTLY_USED";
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
    return tx.productionJob.create({
      data: {
        jobNumber,
        quoteId: input.quoteId ?? null,
        status: "PLANNED",
        notes: input.notes ?? null,
      },
    });
  });
}

export async function listJobs() {
  return prisma.productionJob.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { _count: { select: { consumptions: true } } },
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
    },
  });
  if (!job) return null;

  const quote = job.quoteId
    ? await prisma.quote.findUnique({
        where: { id: job.quoteId },
        select: { quoteNumber: true, title: true },
      })
    : null;

  return { ...job, quote };
}

export async function updateJobStatus(
  id: string,
  input: UpdateJobStatusInput,
  _actorId: string,
) {
  const job = await prisma.productionJob.findUnique({ where: { id } });
  if (!job) throw new NotFoundError();

  if (job.status !== input.status && !canTransition(job.status as JobStatus, input.status)) {
    throw new AppError("VALIDATION_ERROR", "production.invalidTransition", 422);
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
