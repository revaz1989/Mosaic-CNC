import { prisma } from "@/lib/db";
import { Decimal, money } from "@/lib/decimal";
import type {
  StockMovementType,
  TaxReturnType,
  TaxReturnStatus,
} from "@/generated/prisma";
import {
  getProfitAndLoss,
  getVatThresholdStatus,
  type VatThresholdStatus,
} from "@/server/services/finance.service";
import { getTaxSettings } from "@/server/services/settings.service";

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

// ---------------------------------------------------------------------------
// Money pulse — this calendar month's confirmed P&L (FINANCE_VIEW only)
// ---------------------------------------------------------------------------

export interface MoneyPulse {
  revenueNet: string;
  expenseNet: string;
  grossProfit: string;
  marginPercent: string;
  revenueCount: number;
  currency: string;
}

export async function getMoneyPulse(): Promise<MoneyPulse> {
  const now = new Date();
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const [pl, settings] = await Promise.all([
    getProfitAndLoss({ from, to: now }),
    getTaxSettings(),
  ]);
  return {
    revenueNet: pl.revenueNet,
    expenseNet: pl.expenseNetBusiness,
    grossProfit: pl.grossProfit,
    marginPercent: pl.marginPercent,
    revenueCount: pl.revenueCount,
    currency: settings.currency,
  };
}

// ---------------------------------------------------------------------------
// Tax alerts — VAT threshold + unpaid/overdue returns (TAX_VIEW only)
// ---------------------------------------------------------------------------

export interface TaxAlertReturn {
  id: string;
  type: TaxReturnType;
  period: string;
  status: TaxReturnStatus;
  amountDue: string;
  dueDate: string;
  overdue: boolean;
}

export interface TaxAlerts {
  threshold: VatThresholdStatus;
  returns: TaxAlertReturn[];
  currency: string;
}

export async function getTaxAlerts(): Promise<TaxAlerts> {
  const now = new Date();
  const [threshold, rows, settings] = await Promise.all([
    getVatThresholdStatus(),
    prisma.taxReturn.findMany({
      where: { status: { not: "PAID" } },
      orderBy: { dueDate: "asc" },
      take: 6,
    }),
    getTaxSettings(),
  ]);
  return {
    threshold,
    currency: settings.currency,
    returns: rows.map((r) => ({
      id: r.id,
      type: r.type,
      period: r.period,
      status: r.status,
      amountDue: r.amountDue.toString(),
      dueDate: r.dueDate.toISOString(),
      overdue: r.dueDate.getTime() < now.getTime(),
    })),
  };
}

// ---------------------------------------------------------------------------
// Inventory health — actionable stock signals (SLABS_VIEW)
// ---------------------------------------------------------------------------

export interface LowStockMaterial {
  id: string;
  name: string;
  remainingM2: string;
}

export interface InventoryHealth {
  remnantAreaM2: string;
  remnantCount: number;
  reservedCount: number;
  outOfStockCount: number;
  lowStock: LowStockMaterial[];
}

const ACTIVE_STATUSES = ["IN_STOCK", "PARTLY_USED", "RESERVED"] as const;

export async function getInventoryHealth(): Promise<InventoryHealth> {
  const [materials, grouped, remnantAgg, reservedCount] = await Promise.all([
    prisma.material.findMany({ select: { id: true, name: true } }),
    prisma.slab.groupBy({
      by: ["materialId"],
      where: { status: { in: [...ACTIVE_STATUSES] } },
      _sum: { remainingUsableAreaM2: true },
    }),
    prisma.slab.aggregate({
      where: {
        parentSlabId: { not: null },
        status: { in: ["IN_STOCK", "PARTLY_USED"] },
      },
      _sum: { remainingUsableAreaM2: true },
      _count: true,
    }),
    prisma.slab.count({ where: { status: "RESERVED" } }),
  ]);

  const sums = new Map(
    grouped.map((g) => [
      g.materialId,
      new Decimal(g._sum.remainingUsableAreaM2?.toString() ?? "0"),
    ]),
  );
  const withAreas = materials.map((m) => ({
    id: m.id,
    name: m.name,
    area: sums.get(m.id) ?? new Decimal(0),
  }));

  const lowStock = withAreas
    .slice()
    .sort((a, b) => a.area.comparedTo(b.area))
    .slice(0, 5)
    .map((m) => ({
      id: m.id,
      name: m.name,
      remainingM2: m.area.toDecimalPlaces(2).toString(),
    }));
  const outOfStockCount = withAreas.filter((m) =>
    m.area.lessThanOrEqualTo(0),
  ).length;

  return {
    remnantAreaM2: new Decimal(
      remnantAgg._sum.remainingUsableAreaM2?.toString() ?? "0",
    )
      .toDecimalPlaces(2)
      .toString(),
    remnantCount: remnantAgg._count,
    reservedCount,
    outOfStockCount,
    lowStock,
  };
}

function monthStart(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

// ---------------------------------------------------------------------------
// Sales pipeline — open quotes + orders (QUOTES_VIEW)
// ---------------------------------------------------------------------------

export interface StatusCount {
  status: string;
  count: number;
}

export interface SalesPipeline {
  openQuotes: number;
  pipelineValue: string;
  acceptedThisMonth: number;
  openOrders: number;
  ordersByStatus: StatusCount[];
  currency: string;
}

const OPEN_ORDER_STATUSES = ["NEW", "IN_PRODUCTION", "READY"] as const;

export async function getSalesPipeline(): Promise<SalesPipeline> {
  const [openQ, acceptedThisMonth, ordersGrouped, settings] = await Promise.all([
    prisma.quote.aggregate({
      where: { status: { in: ["DRAFT", "SENT"] } },
      _count: true,
      _sum: { quotedPrice: true },
    }),
    prisma.quote.count({
      where: { status: "ACCEPTED", updatedAt: { gte: monthStart() } },
    }),
    prisma.order.groupBy({ by: ["status"], _count: true }),
    getTaxSettings(),
  ]);

  const counts = new Map(ordersGrouped.map((g) => [g.status, g._count]));
  const ordersByStatus = OPEN_ORDER_STATUSES.map((s) => ({
    status: s,
    count: counts.get(s) ?? 0,
  }));
  return {
    openQuotes: openQ._count,
    pipelineValue: money(
      new Decimal(openQ._sum.quotedPrice?.toString() ?? "0"),
    ).toString(),
    acceptedThisMonth,
    openOrders: ordersByStatus.reduce((n, s) => n + s.count, 0),
    ordersByStatus,
    currency: settings.currency,
  };
}

// ---------------------------------------------------------------------------
// Production summary — active jobs by stage (JOBS_VIEW)
// ---------------------------------------------------------------------------

export interface ProductionSummary {
  activeJobs: number;
  needsAttention: number;
  completedThisMonth: number;
  byStatus: StatusCount[];
}

const ACTIVE_JOB_STATUSES = [
  "PLANNED",
  "STOCK_CONFIRMED",
  "CUTTING",
  "CUTTING_STOPPED",
  "ASSEMBLY",
] as const;

export async function getProductionSummary(): Promise<ProductionSummary> {
  const [grouped, completedThisMonth] = await Promise.all([
    prisma.productionJob.groupBy({ by: ["status"], _count: true }),
    prisma.productionJob.count({
      where: { status: "COMPLETED", updatedAt: { gte: monthStart() } },
    }),
  ]);

  const counts = new Map(grouped.map((g) => [g.status, g._count]));
  const byStatus = ACTIVE_JOB_STATUSES.map((s) => ({
    status: s,
    count: counts.get(s) ?? 0,
  })).filter((s) => s.count > 0);
  const activeJobs = ACTIVE_JOB_STATUSES.reduce(
    (n, s) => n + (counts.get(s) ?? 0),
    0,
  );

  return {
    activeJobs,
    needsAttention: counts.get("CUTTING_STOPPED") ?? 0,
    completedThisMonth,
    byStatus,
  };
}
