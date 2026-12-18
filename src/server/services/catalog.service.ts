import { AVAILABLE_STOCK } from "./inventory.service";
import { prisma } from "@/lib/db";
import { Decimal, money } from "@/lib/decimal";
import { nextGroupCode } from "@/lib/codes";
import { AppError, NotFoundError } from "@/lib/errors";
import type {
  CreateMaterialInput,
  CreateSupplierInput,
  UpdateSupplierInput,
  CreateGroupInput,
  CreateConsumableInput,
} from "@/lib/validation/catalog";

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

// --- Materials -------------------------------------------------------------

export async function listMaterials() {
  return prisma.material.findMany({
    orderBy: [{ type: "asc" }, { name: "asc" }],
  });
}

export async function materialOptions() {
  return prisma.material.findMany({
    select: { id: true, name: true, type: true, color: true, finish: true },
    orderBy: [{ type: "asc" }, { name: "asc" }],
  });
}

/** Materials with their average cost/m² from current in-stock slabs (for the calculator). */
export async function materialOptionsWithCost() {
  const materials = await prisma.material.findMany({
    select: {
      id: true,
      name: true,
      type: true,
      isMetal: true,
      slabs: {
        where: AVAILABLE_STOCK,
        select: { costPerM2: true },
      },
    },
    orderBy: [{ type: "asc" }, { name: "asc" }],
  });

  return materials.map((m) => {
    // Average the in-stock slabs' cost/m² with Decimal (half-up to the tetri),
    // so the prefilled default matches the Decimal money engine downstream.
    const costs = m.slabs
      .map((s) => new Decimal(s.costPerM2.toString()))
      .filter((c) => c.greaterThan(0));
    const avg = costs.length
      ? money(
          costs
            .reduce((sum, c) => sum.add(c), new Decimal(0))
            .div(costs.length),
        )
      : new Decimal(0);
    return {
      id: m.id,
      name: m.name,
      type: m.type,
      isMetal: m.isMetal,
      costPerM2: avg.toFixed(2),
    };
  });
}

export async function createMaterial(input: CreateMaterialInput) {
  return prisma.material.create({
    data: {
      type: input.type,
      name: input.name,
      color: input.color ?? null,
      finish: input.finish ?? null,
      isMetal: input.isMetal,
      notes: input.notes ?? null,
    },
  });
}

export async function deleteMaterial(id: string) {
  try {
    return await prisma.$transaction(async (tx) => {
      const material = await tx.material.findUnique({
        where: { id },
        select: {
          id: true,
          name: true,
          _count: { select: { slabs: true } },
        },
      });
      if (!material) throw new NotFoundError();
      if (material._count.slabs > 0) {
        throw new AppError("CONFLICT", "errors.deleteBlocked", 409);
      }
      await tx.material.delete({ where: { id } });
      return material;
    });
  } catch (error) {
    translateDeleteError(error);
  }
}

// --- Suppliers -------------------------------------------------------------

export async function listSuppliers() {
  return prisma.supplier.findMany({ orderBy: { name: "asc" } });
}

export async function supplierOptions() {
  return prisma.supplier.findMany({
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}

export async function createSupplier(input: CreateSupplierInput) {
  return prisma.supplier.create({
    data: {
      name: input.name,
      phone: input.phone ?? null,
      email: input.email ?? null,
      address: input.address ?? null,
      notes: input.notes ?? null,
    },
  });
}

export async function updateSupplier(id: string, input: UpdateSupplierInput) {
  try {
    return await prisma.supplier.update({
      where: { id },
      data: {
        name: input.name,
        phone: input.phone ?? null,
        email: input.email ?? null,
        address: input.address ?? null,
        notes: input.notes ?? null,
        isEdited: true,
        editNote: input.editNote,
      },
      select: { id: true, name: true },
    });
  } catch (error) {
    translateDeleteError(error);
  }
}

export function assertSupplierDeleteAllowed(counts: {
  slabs: number;
  expenses: number;
}) {
  if (counts.slabs > 0 || counts.expenses > 0) {
    throw new AppError("CONFLICT", "errors.deleteBlocked", 409);
  }
}

export async function deleteSupplier(id: string) {
  try {
    return await prisma.$transaction(async (tx) => {
      const supplier = await tx.supplier.findUnique({
        where: { id },
        select: {
          id: true,
          name: true,
          _count: { select: { slabs: true, expenses: true } },
        },
      });
      if (!supplier) throw new NotFoundError();
      assertSupplierDeleteAllowed(supplier._count);
      return tx.supplier.delete({
        where: { id },
        select: { id: true, name: true },
      });
    });
  } catch (error) {
    translateDeleteError(error);
  }
}

// --- Groups ----------------------------------------------------------------

export async function listGroups() {
  return prisma.slabGroup.findMany({
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { slabs: true } } },
  });
}

export async function groupOptions() {
  return prisma.slabGroup.findMany({
    select: { id: true, groupCode: true, name: true },
    orderBy: { createdAt: "desc" },
  });
}

export async function createGroup(input: CreateGroupInput) {
  return prisma.$transaction(async (tx) => {
    const groupCode = await nextGroupCode(tx);
    return tx.slabGroup.create({
      data: {
        groupCode,
        name: input.name ?? null,
        materialId: input.materialId ?? null,
        supplierId: input.supplierId ?? null,
        batchCode: input.batchCode ?? null,
        notes: input.notes ?? null,
      },
    });
  });
}

export function assertGroupDeleteAllowed(counts: { slabs: number }) {
  if (counts.slabs > 0) {
    throw new AppError("CONFLICT", "errors.deleteBlocked", 409);
  }
}

export async function deleteGroup(id: string) {
  try {
    return await prisma.$transaction(async (tx) => {
      const group = await tx.slabGroup.findUnique({
        where: { id },
        select: {
          id: true,
          groupCode: true,
          _count: { select: { slabs: true } },
        },
      });
      if (!group) throw new NotFoundError();
      assertGroupDeleteAllowed(group._count);
      return tx.slabGroup.delete({
        where: { id },
        select: { id: true, groupCode: true },
      });
    });
  } catch (error) {
    translateDeleteError(error);
  }
}

export async function getGroup(id: string) {
  return prisma.slabGroup.findUnique({
    where: { id },
    include: {
      slabs: {
        select: {
          id: true,
          slabCode: true,
          status: true,
          remainingUsableAreaM2: true,
          material: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });
}

// --- Consumables -----------------------------------------------------------

export async function listConsumables() {
  return prisma.consumable.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
  });
}

/** Active consumables for the calculator (unit cost as a string). */
export async function consumableOptions() {
  const rows = await prisma.consumable.findMany({
    where: { isActive: true },
    select: { id: true, name: true, unit: true, unitCost: true },
    orderBy: { name: "asc" },
  });
  return rows.map((c) => ({
    id: c.id,
    name: c.name,
    unit: String(c.unit),
    unitCost: c.unitCost.toString(),
  }));
}

export async function createConsumable(input: CreateConsumableInput) {
  return prisma.consumable.create({
    data: {
      name: input.name,
      unit: input.unit,
      unitCost: input.unitCost,
      currency: input.currency,
      notes: input.notes ?? null,
    },
  });
}

export async function deleteConsumable(id: string) {
  try {
    return await prisma.consumable.delete({
      where: { id },
      select: { id: true, name: true },
    });
  } catch (error) {
    translateDeleteError(error);
  }
}
