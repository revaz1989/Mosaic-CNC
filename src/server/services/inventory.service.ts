import { latestAreaChange } from "./remnant";
import { prisma } from "@/lib/db";
import { Decimal, areaM2, costPerM2, money, area } from "@/lib/decimal";
import { nextSlabCode } from "@/lib/codes";
import { ConflictError, NotFoundError, AppError } from "@/lib/errors";
import type {
  CreateSlabInput,
  UpdateSlabInput,
  ConsumeSlabInput,
  SplitOffcutInput,
  SlabFilterInput,
} from "@/lib/validation/slab";
import type { Prisma, SlabStatus } from "@/generated/prisma";
import type { SlabCsvRow } from "@/lib/csv/slabs";

// Reservations belong to production. Check both representations while reading
// older records, and repeat the check atomically on every inventory write.
export const RESERVED_STOCK = {
  OR: [{ status: "RESERVED" }, { reservedJobId: { not: null } }],
} satisfies Prisma.SlabWhereInput;

const UNRESERVED_STOCK = {
  reservedJobId: null,
  status: { not: "RESERVED" },
} satisfies Prisma.SlabWhereInput;

export const AVAILABLE_STOCK = {
  reservedJobId: null,
  status: { in: ["IN_STOCK", "PARTLY_USED"] },
  remainingUsableAreaM2: { gt: 0 },
} satisfies Prisma.SlabWhereInput;

type Reservation = { status: SlabStatus; reservedJobId: string | null };

export function isReserved(slab: Reservation) {
  return slab.reservedJobId != null || slab.status === "RESERVED";
}

function assertUnreserved(slab: Reservation) {
  if (isReserved(slab)) throw new ConflictError("slabStatus.RESERVED");
}

function statusForRemaining(remaining: Decimal): SlabStatus {
  return remaining.lessThanOrEqualTo(0) ? "CONSUMED" : "PARTLY_USED";
}

function isPrismaError(
  error: unknown,
  code: string,
): error is { code: string } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === code
  );
}

function translateDeleteError(error: unknown): never {
  if (isPrismaError(error, "P2025")) throw new NotFoundError();
  if (isPrismaError(error, "P2003")) {
    throw new AppError("CONFLICT", "errors.deleteBlocked", 409);
  }
  throw error;
}

// ---------------------------------------------------------------------------
// Create (receive) a slab
// ---------------------------------------------------------------------------

export async function createSlab(
  input: CreateSlabInput,
  actorId: string,
  image?: { data: Uint8Array<ArrayBuffer>; mimeType: string },
) {
  const originalArea = areaM2(input.widthMm, input.heightMm);
  const cost = money(input.costAmount);
  const perM2 = costPerM2(cost, originalArea);

  return prisma.$transaction(async (tx) => {
    const slabCode = await nextSlabCode(tx);

    const slab = await tx.slab.create({
      data: {
        slabCode,
        barcodeValue: slabCode,
        materialId: input.materialId,
        supplierId: input.supplierId ?? null,
        groupId: input.groupId ?? null,
        widthMm: input.widthMm.toString(),
        heightMm: input.heightMm.toString(),
        thicknessMm:
          input.thicknessMm != null ? input.thicknessMm.toString() : null,
        originalAreaM2: originalArea.toString(),
        remainingUsableAreaM2: originalArea.toString(),
        costAmount: cost.toString(),
        currency: input.currency,
        costPerM2: perM2.toString(),
        status: "IN_STOCK",
        location: input.location ?? null,
        batchCode: input.batchCode ?? null,
        veiningNotes: input.veiningNotes ?? null,
        notes: input.notes ?? null,
        createdById: actorId,
      },
    });

    await tx.stockMovement.create({
      data: {
        movementType: "RECEIVED",
        slabId: slab.id,
        actorId,
        areaBeforeM2: "0",
        areaChangeM2: originalArea.toString(),
        areaAfterM2: originalArea.toString(),
        costImpact: cost.toString(),
        reason: "Slab received",
      },
    });

    if (image) {
      await tx.slabImage.create({
        data: { slabId: slab.id, data: image.data, mimeType: image.mimeType },
      });
    }

    return slab;
  });
}

// ---------------------------------------------------------------------------
// Edit slab metadata (optimistic concurrency). Dimensions/cost are immutable.
// ---------------------------------------------------------------------------

export async function updateSlab(
  id: string,
  input: UpdateSlabInput,
  actorId: string,
) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.slab.findUnique({ where: { id } });
    if (!current) throw new NotFoundError();
    assertUnreserved(current);

    const result = await tx.slab.updateMany({
      where: { id, version: input.version, ...UNRESERVED_STOCK },
      data: {
        materialId: input.materialId,
        supplierId: input.supplierId ?? null,
        groupId: input.groupId ?? null,
        location: input.location ?? null,
        batchCode: input.batchCode ?? null,
        veiningNotes: input.veiningNotes ?? null,
        notes: input.notes ?? null,
        version: { increment: 1 },
      },
    });
    if (result.count === 0) throw new ConflictError();

    const remaining = current.remainingUsableAreaM2.toString();
    await tx.stockMovement.create({
      data: {
        movementType: "EDITED",
        slabId: id,
        actorId,
        areaBeforeM2: remaining,
        areaChangeM2: "0",
        areaAfterM2: remaining,
        reason: "Slab details edited",
      },
    });

    // Record group assignment changes explicitly in the movement log.
    const oldGroup = current.groupId ?? null;
    const newGroup = input.groupId ?? null;
    if (oldGroup !== newGroup) {
      await tx.stockMovement.create({
        data: {
          movementType: newGroup ? "GROUP_ASSIGNED" : "GROUP_REMOVED",
          slabId: id,
          actorId,
          areaBeforeM2: remaining,
          areaChangeM2: "0",
          areaAfterM2: remaining,
          reason: newGroup ? "Assigned to group" : "Removed from group",
          metadata: { from: oldGroup, to: newGroup },
        },
      });
    }

    return tx.slab.findUniqueOrThrow({ where: { id } });
  });
}

// ---------------------------------------------------------------------------
// Consume area (manual). Strict: cannot exceed remaining usable area.
// ---------------------------------------------------------------------------

export async function consumeArea(
  id: string,
  input: ConsumeSlabInput,
  actorId: string,
) {
  return prisma.$transaction(async (tx) => {
    const slab = await tx.slab.findUnique({ where: { id } });
    if (!slab) throw new NotFoundError();
    assertUnreserved(slab);

    const remaining = new Decimal(slab.remainingUsableAreaM2.toString());
    const requested = area(input.areaUsedM2);

    if (requested.greaterThan(remaining)) {
      throw new AppError("VALIDATION_ERROR", "errors.notEnoughArea", 422);
    }

    const newRemaining = remaining.minus(requested);
    const newStatus = statusForRemaining(newRemaining);

    const result = await tx.slab.updateMany({
      where: { id, version: input.version, ...AVAILABLE_STOCK },
      data: {
        remainingUsableAreaM2: newRemaining.toString(),
        status: newStatus,
        version: { increment: 1 },
      },
    });
    if (result.count === 0) throw new ConflictError();

    // Value from the unrounded cost/area ratio (costAmount / originalArea), not
    // the 2dp-rounded costPerM2, so consumption cost ties back to the slab's
    // cost of record instead of drifting by the per-m² rounding error.
    const origArea = new Decimal(slab.originalAreaM2.toString());
    const costImpact = origArea.greaterThan(0)
      ? new Decimal(slab.costAmount.toString()).mul(requested).div(origArea)
      : new Decimal(0);
    await tx.stockMovement.create({
      data: {
        movementType: "MANUAL_CONSUMPTION",
        slabId: id,
        actorId,
        areaBeforeM2: remaining.toString(),
        areaChangeM2: requested.negated().toString(),
        areaAfterM2: newRemaining.toString(),
        costImpact: money(costImpact).negated().toString(),
        reason: input.reason ?? null,
      },
    });

    return tx.slab.findUniqueOrThrow({ where: { id } });
  });
}

// ---------------------------------------------------------------------------
// Split an offcut into its own slab record.
// ---------------------------------------------------------------------------

export async function splitOffcut(
  id: string,
  input: SplitOffcutInput,
  actorId: string,
) {
  const offcutArea = areaM2(input.widthMm, input.heightMm);

  return prisma.$transaction(async (tx) => {
    const parent = await tx.slab.findUnique({ where: { id } });
    if (!parent) throw new NotFoundError();
    assertUnreserved(parent);

    const remaining = new Decimal(parent.remainingUsableAreaM2.toString());
    if (offcutArea.greaterThan(remaining)) {
      throw new AppError("VALIDATION_ERROR", "errors.notEnoughArea", 422);
    }

    const newParentRemaining = remaining.minus(offcutArea);
    const result = await tx.slab.updateMany({
      where: { id, version: input.version, ...AVAILABLE_STOCK },
      data: {
        remainingUsableAreaM2: newParentRemaining.toString(),
        status: statusForRemaining(newParentRemaining),
        version: { increment: 1 },
      },
    });
    if (result.count === 0) throw new ConflictError();

    // Value the offcut from the parent's unrounded cost/area ratio (costAmount /
    // originalArea), rounded once, so children + remainder reconcile to the
    // parent's cost of record instead of drifting by the 2dp costPerM2 rounding.
    const perM2 = new Decimal(parent.costPerM2.toString()); // 2dp, for display only
    const parentOrigArea = new Decimal(parent.originalAreaM2.toString());
    const childCost = parentOrigArea.greaterThan(0)
      ? money(
          new Decimal(parent.costAmount.toString())
            .mul(offcutArea)
            .div(parentOrigArea),
        )
      : new Decimal(0);
    const childCode = await nextSlabCode(tx);

    const child = await tx.slab.create({
      data: {
        slabCode: childCode,
        barcodeValue: childCode,
        materialId: parent.materialId,
        supplierId: parent.supplierId,
        groupId: null,
        parentSlabId: parent.id,
        rootSlabId: parent.rootSlabId ?? parent.id,
        widthMm: input.widthMm.toString(),
        heightMm: input.heightMm.toString(),
        thicknessMm: parent.thicknessMm ? parent.thicknessMm.toString() : null,
        originalAreaM2: offcutArea.toString(),
        remainingUsableAreaM2: offcutArea.toString(),
        costAmount: childCost.toString(),
        currency: parent.currency,
        costPerM2: perM2.toString(),
        status: "IN_STOCK",
        batchCode: parent.batchCode,
        notes: input.notes ?? null,
        createdById: actorId,
      },
    });

    await tx.stockMovement.create({
      data: {
        movementType: "OFFCUT_CREATED",
        slabId: parent.id,
        actorId,
        areaBeforeM2: remaining.toString(),
        areaChangeM2: offcutArea.negated().toString(),
        areaAfterM2: newParentRemaining.toString(),
        reason: `Offcut ${childCode} created`,
        metadata: { childSlabId: child.id, childSlabCode: childCode },
      },
    });

    await tx.stockMovement.create({
      data: {
        movementType: "RECEIVED",
        slabId: child.id,
        actorId,
        areaBeforeM2: "0",
        areaChangeM2: offcutArea.toString(),
        areaAfterM2: offcutArea.toString(),
        costImpact: childCost.toString(),
        reason: `Offcut from ${parent.slabCode}`,
        metadata: { parentSlabId: parent.id, parentSlabCode: parent.slabCode },
      },
    });

    return { child, parentRemaining: newParentRemaining.toString() };
  });
}

// ---------------------------------------------------------------------------
// Delete a slab when it has not been consumed by production and has no offcuts.
// Stock movements are owned by the slab and are removed with it.
// ---------------------------------------------------------------------------

export async function deleteSlab(id: string) {
  try {
    return await prisma.$transaction(async (tx) => {
      const slab = await tx.slab.findUnique({
        where: { id },
        select: {
          id: true,
          slabCode: true,
          reservedJobId: true,
          status: true,
          version: true,
          _count: { select: { consumptions: true, offcuts: true } },
        },
      });
      if (!slab) throw new NotFoundError();
      assertUnreserved(slab);
      if (slab._count.consumptions > 0 || slab._count.offcuts > 0) {
        throw new AppError("CONFLICT", "errors.deleteBlocked", 409);
      }

      await tx.stockMovement.deleteMany({ where: { slabId: id } });
      const result = await tx.slab.deleteMany({
        where: { id, version: slab.version, ...UNRESERVED_STOCK },
      });
      if (!result.count) throw new ConflictError();
      return slab;
    });
  } catch (error) {
    translateDeleteError(error);
  }
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

function buildWhere(filter: SlabFilterInput): Prisma.SlabWhereInput {
  const where: Prisma.SlabWhereInput = {};
  if (filter.status === "RESERVED") where.AND = [RESERVED_STOCK];
  else if (filter.status) {
    where.reservedJobId = null;
    where.status = filter.status;
  }
  // Remnants (offcuts) are slabs with a parent; purchased slabs have none.
  if (filter.kind === "reuse" && !filter.status)
    where.AND = [
      AVAILABLE_STOCK,
      { OR: [{ parentSlabId: { not: null } }, { status: "PARTLY_USED" }] },
    ];
  else if (filter.kind === "remnant") where.parentSlabId = { not: null };
  else if (filter.kind === "purchased") where.parentSlabId = null;
  if (filter.materialId) where.materialId = filter.materialId;
  if (filter.supplierId) where.supplierId = filter.supplierId;
  if (filter.groupId) where.groupId = filter.groupId;
  if (filter.batch)
    where.batchCode = { contains: filter.batch, mode: "insensitive" };
  if (filter.q) {
    where.OR = [
      { slabCode: { contains: filter.q, mode: "insensitive" } },
      { barcodeValue: { contains: filter.q, mode: "insensitive" } },
      { location: { contains: filter.q, mode: "insensitive" } },
      { notes: { contains: filter.q, mode: "insensitive" } },
      { batchCode: { contains: filter.q, mode: "insensitive" } },
      { material: { name: { contains: filter.q, mode: "insensitive" } } },
      { supplier: { name: { contains: filter.q, mode: "insensitive" } } },
    ];
  }
  return where;
}

const slabListInclude = {
  material: { select: { name: true, color: true, finish: true } },
  supplier: { select: { name: true } },
  group: { select: { groupCode: true } },
  image: { select: { id: true } },
  parentSlab: { select: { id: true, slabCode: true } },
} satisfies Prisma.SlabInclude;

export async function listSlabs(filter: SlabFilterInput) {
  const where = buildWhere(filter);
  const [rows, total] = await Promise.all([
    prisma.slab.findMany({
      where,
      include: { ...slabListInclude, movements: latestAreaChange },
      orderBy: { createdAt: "desc" },
      skip: (filter.page - 1) * filter.pageSize,
      take: filter.pageSize,
    }),
    prisma.slab.count({ where }),
  ]);
  return { rows, total, page: filter.page, pageSize: filter.pageSize };
}

export async function getSlab(id: string) {
  return prisma.slab.findUnique({
    where: { id },
    include: {
      material: true,
      supplier: true,
      group: true,
      parentSlab: { select: { id: true, slabCode: true } },
      offcuts: { select: { id: true, slabCode: true, status: true } },
      movements: { orderBy: { createdAt: "desc" }, take: 100 },
    },
  });
}

export async function getSlabImage(slabId: string) {
  return prisma.slabImage.findUnique({
    where: { slabId },
    select: { data: true, mimeType: true },
  });
}

export async function getSlabIdByBarcode(
  barcode: string,
): Promise<string | null> {
  const slab = await prisma.slab.findFirst({
    where: {
      OR: [{ barcodeValue: barcode }, { slabCode: barcode }],
    },
    select: { id: true },
  });
  return slab?.id ?? null;
}

export async function getSlabsForLabels(ids: string[] | null) {
  return prisma.slab.findMany({
    where: ids && ids.length > 0 ? { id: { in: ids } } : undefined,
    select: {
      id: true,
      slabCode: true,
      barcodeValue: true,
      heightMm: true,
      widthMm: true,
      material: { select: { name: true, color: true, finish: true } },
    },
    orderBy: { createdAt: "desc" },
    take: ids && ids.length > 0 ? ids.length : 30,
  });
}

export async function getSlabsForExport(
  filter: SlabFilterInput,
): Promise<SlabCsvRow[]> {
  const slabs = await prisma.slab.findMany({
    where: buildWhere(filter),
    include: slabListInclude,
    orderBy: { createdAt: "desc" },
    take: 5000,
  });

  return slabs.map((s) => ({
    slabCode: s.slabCode,
    barcodeValue: s.barcodeValue,
    material: s.material.name,
    color: s.material.color ?? "",
    finish: s.material.finish ?? "",
    supplier: s.supplier?.name ?? "",
    group: s.group?.groupCode ?? "",
    status: isReserved(s) ? "RESERVED" : s.status,
    widthMm: s.widthMm.toString(),
    heightMm: s.heightMm.toString(),
    thicknessMm: s.thicknessMm?.toString() ?? "",
    originalAreaM2: s.originalAreaM2.toString(),
    remainingUsableAreaM2: s.remainingUsableAreaM2.toString(),
    costAmount: s.costAmount.toString(),
    currency: s.currency,
    costPerM2: s.costPerM2.toString(),
    location: s.location ?? "",
    batchCode: s.batchCode ?? "",
    notes: s.notes ?? "",
    createdAt: s.createdAt.toISOString(),
  }));
}

export async function getStockSummary() {
  const totals = {
    _sum: { remainingUsableAreaM2: true },
    _count: true,
  } as const;
  const [available, reserved, remnants] = await Promise.all([
    prisma.slab.aggregate({ where: AVAILABLE_STOCK, ...totals }),
    prisma.slab.aggregate({ where: RESERVED_STOCK, ...totals }),
    prisma.slab.aggregate({
      where: {
        ...AVAILABLE_STOCK,
        OR: [{ parentSlabId: { not: null } }, { status: "PARTLY_USED" }],
      },
      ...totals,
    }),
  ]);
  return { available, reserved, remnants };
}

export async function getLatestMovements() {
  return prisma.stockMovement.findMany({
    orderBy: { createdAt: "desc" },
    take: 10,
    select: {
      id: true,
      createdAt: true,
      movementType: true,
      areaAfterM2: true,
      slab: { select: { id: true, slabCode: true } },
    },
  });
}
import { exclusions } from "@/lib/studio/remnant-outline";
import { z } from "zod";
export async function confirmOutline(
  id: string,
  version: number,
  points: unknown,
  actorId: string,
) {
  const ring = z
    .array(z.tuple([z.number().finite(), z.number().finite()]))
    .min(3)
    .max(512)
    .parse(points);
  return prisma.$transaction(async (tx) => {
    const slab = await tx.slab.findFirst({
      where: { id, version, ...AVAILABLE_STOCK },
    });
    if (!slab || (!slab.parentSlabId && slab.status !== "PARTLY_USED"))
      throw new ConflictError();
    const width = Number(slab.widthMm),
      height = Number(slab.heightMm),
      area = Number(slab.remainingUsableAreaM2);
    const holes = exclusions(ring, width, height, area);
    const updated = await tx.slab.updateMany({
      where: { id, version, ...AVAILABLE_STOCK },
      data: { version: { increment: 1 } },
    });
    if (updated.count !== 1) throw new ConflictError();
    await tx.stockMovement.create({
      data: {
        movementType: "EDITED",
        slabId: id,
        actorId,
        areaBeforeM2: slab.remainingUsableAreaM2,
        areaAfterM2: slab.remainingUsableAreaM2,
        areaChangeM2: 0,
        reason: "Remnant outline confirmed",
        metadata: {
          outlineConfirmed: true,
          ring,
          remnant: { width, height, area, holes },
        },
      },
    });
  });
}
