import { prisma } from "@/lib/db";
import { Decimal, money } from "@/lib/decimal";
import type { StockMovementType } from "@/generated/prisma";

export interface DashboardStats {
  totalSlabs: number;
  inStock: number;
  partlyUsed: number;
  consumed: number;
  totalStockValue: string;
  currency: string;
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const [total, inStock, partlyUsed, consumed, activeSlabs] = await Promise.all([
    prisma.slab.count(),
    prisma.slab.count({ where: { status: "IN_STOCK" } }),
    prisma.slab.count({ where: { status: "PARTLY_USED" } }),
    prisma.slab.count({ where: { status: "CONSUMED" } }),
    prisma.slab.findMany({
      where: { status: { in: ["IN_STOCK", "PARTLY_USED", "RESERVED"] } },
      select: {
        remainingUsableAreaM2: true,
        costPerM2: true,
        currency: true,
      },
    }),
  ]);

  let value = new Decimal(0);
  let currency = "GEL";
  for (const slab of activeSlabs) {
    value = value.add(
      new Decimal(slab.remainingUsableAreaM2.toString()).mul(
        slab.costPerM2.toString(),
      ),
    );
    currency = slab.currency;
  }

  return {
    totalSlabs: total,
    inStock,
    partlyUsed,
    consumed,
    totalStockValue: money(value).toString(),
    currency,
  };
}

export interface LatestMovement {
  id: string;
  movementType: StockMovementType;
  slabCode: string;
  areaChangeM2: string | null;
  areaAfterM2: string | null;
  createdAt: Date;
}

export async function getLatestMovements(limit = 10): Promise<LatestMovement[]> {
  const movements = await prisma.stockMovement.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    include: { slab: { select: { slabCode: true } } },
  });

  return movements.map((m) => ({
    id: m.id,
    movementType: m.movementType,
    slabCode: m.slab.slabCode,
    areaChangeM2: m.areaChangeM2?.toString() ?? null,
    areaAfterM2: m.areaAfterM2?.toString() ?? null,
    createdAt: m.createdAt,
  }));
}
