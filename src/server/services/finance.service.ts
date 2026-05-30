import { prisma } from "@/lib/db";
import { Decimal, money } from "@/lib/decimal";
import { nextRevenueNumber, nextExpenseNumber } from "@/lib/codes";
import { NotFoundError } from "@/lib/errors";
import { vatOnNet } from "@/lib/tax/vat";
import { computeManagementProfit } from "@/lib/tax/profit";
import { getTaxSettings } from "@/server/services/settings.service";
import type {
  CreateRevenueInput,
  CreateExpenseInput,
} from "@/lib/validation/finance";

function dateWhere(range?: { from?: Date; to?: Date }) {
  const date: { gte?: Date; lte?: Date } = {};
  if (range?.from) date.gte = range.from;
  if (range?.to) date.lte = range.to;
  return Object.keys(date).length > 0 ? { date } : {};
}

// --- Revenue -------------------------------------------------------------

/** Create a confirmed revenue entry; derives VAT + gross from net. */
export async function createRevenue(
  input: CreateRevenueInput,
  actorId?: string,
) {
  const net = new Decimal(input.netAmount);
  const zeroRated = input.isVatExempt || input.isExport; // exempt (Art.170+) or export 0%
  const vat = zeroRated ? new Decimal(0) : new Decimal(vatOnNet(net, input.vatRate));
  const gross = net.add(vat);
  return prisma.$transaction(async (tx) => {
    const docNumber = await nextRevenueNumber(tx);
    return tx.revenueEntry.create({
      data: {
        docNumber,
        date: input.date,
        customerId: input.customerId ?? null,
        orderId: input.orderId ?? null,
        description: input.description ?? null,
        netAmount: money(net).toString(),
        vatRate: new Decimal(input.vatRate).toString(),
        vatAmount: money(vat).toString(),
        grossAmount: money(gross).toString(),
        isVatExempt: input.isVatExempt,
        isExport: input.isExport,
        status: "CONFIRMED",
        createdById: actorId ?? null,
      },
    });
  });
}

export async function listRevenue(range?: { from?: Date; to?: Date }) {
  return prisma.revenueEntry.findMany({
    where: dateWhere(range),
    orderBy: { date: "desc" },
    take: 200,
    include: {
      customer: { select: { displayName: true } },
      order: { select: { orderNumber: true } },
    },
  });
}

// --- Expense -------------------------------------------------------------

/** Create a confirmed expense entry; derives input VAT + gross from net. */
export async function createExpense(
  input: CreateExpenseInput,
  actorId?: string,
) {
  const net = new Decimal(input.netAmount);
  const vat = new Decimal(vatOnNet(net, input.vatRate)); // VAT shown on the invoice
  const inputVat = input.vatDeductible ? vat : new Decimal(0);
  // Reverse-charge (Art.161): a non-resident supplier doesn't add VAT to the
  // price you pay — you self-assess it — so the cash gross equals net here.
  const gross = input.reverseCharge ? net : net.add(vat);
  return prisma.$transaction(async (tx) => {
    const docNumber = await nextExpenseNumber(tx);
    return tx.expenseEntry.create({
      data: {
        docNumber,
        date: input.date,
        supplierId: input.supplierId ?? null,
        slabId: input.slabId ?? null,
        category: input.category,
        description: input.description ?? null,
        netAmount: money(net).toString(),
        vatRate: new Decimal(input.vatRate).toString(),
        inputVatAmount: money(inputVat).toString(),
        grossAmount: money(gross).toString(),
        vatDeductible: input.vatDeductible,
        isBusinessRelated: input.isBusinessRelated,
        reverseCharge: input.reverseCharge,
        documentRef: input.documentRef ?? null,
        status: "CONFIRMED",
        createdById: actorId ?? null,
      },
    });
  });
}

export async function listExpenses(range?: { from?: Date; to?: Date }) {
  return prisma.expenseEntry.findMany({
    where: dateWhere(range),
    orderBy: { date: "desc" },
    take: 200,
    include: {
      supplier: { select: { name: true } },
      slab: { select: { slabCode: true } },
    },
  });
}

// --- P&L ("total profit") -----------------------------------------------

export interface ProfitAndLossResult {
  revenueNet: string;
  revenueGross: string;
  outputVat: string;
  expenseNetBusiness: string;
  expenseNetTotal: string;
  expenseNetNonBusiness: string;
  inputVat: string;
  grossProfit: string;
  marginPercent: string;
  revenueCount: number;
  expenseCount: number;
}

/**
 * Management P&L for a period: confirmed revenue (net) − confirmed
 * business-related expenses (net). VAT is shown separately as a pass-through;
 * non-business expenses are excluded from profit (and flagged — they trigger
 * deemed-distribution CIT, handled in a later phase).
 */
export async function getProfitAndLoss(range?: {
  from?: Date;
  to?: Date;
}): Promise<ProfitAndLossResult> {
  const where = { status: "CONFIRMED" as const, ...dateWhere(range) };
  const [rev, expAll, expBusiness] = await Promise.all([
    prisma.revenueEntry.aggregate({
      where,
      _sum: { netAmount: true, vatAmount: true, grossAmount: true },
      _count: true,
    }),
    prisma.expenseEntry.aggregate({
      where,
      _sum: { netAmount: true, inputVatAmount: true },
      _count: true,
    }),
    prisma.expenseEntry.aggregate({
      where: { ...where, isBusinessRelated: true },
      _sum: { netAmount: true },
    }),
  ]);

  const revenueNet = new Decimal(rev._sum.netAmount?.toString() ?? "0");
  const expenseNetBusiness = new Decimal(
    expBusiness._sum.netAmount?.toString() ?? "0",
  );
  const expenseNetTotal = new Decimal(expAll._sum.netAmount?.toString() ?? "0");
  const pl = computeManagementProfit({
    revenueNet,
    expenseNet: expenseNetBusiness,
  });

  return {
    revenueNet: pl.revenueNet,
    revenueGross: money(new Decimal(rev._sum.grossAmount?.toString() ?? "0")).toString(),
    outputVat: money(new Decimal(rev._sum.vatAmount?.toString() ?? "0")).toString(),
    expenseNetBusiness: pl.expenseNet,
    expenseNetTotal: money(expenseNetTotal).toString(),
    expenseNetNonBusiness: money(expenseNetTotal.minus(expenseNetBusiness)).toString(),
    inputVat: money(new Decimal(expAll._sum.inputVatAmount?.toString() ?? "0")).toString(),
    grossProfit: pl.grossProfit,
    marginPercent: pl.marginPercent,
    revenueCount: rev._count,
    expenseCount: expAll._count,
  };
}

// --- Prefill helpers (1.8 integration) -----------------------------------

/** Pre-fill a revenue entry from an existing order (net = the quote price). */
export async function orderRevenuePrefill(orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true, orderNumber: true, customerId: true, quoteId: true },
  });
  if (!order) throw new NotFoundError();
  let netAmount = "";
  if (order.quoteId) {
    const quote = await prisma.quote.findUnique({
      where: { id: order.quoteId },
      select: { quotedPrice: true },
    });
    if (quote) netAmount = quote.quotedPrice.toString();
  }
  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    customerId: order.customerId,
    netAmount,
  };
}

/** Pre-fill a MATERIAL expense from a received slab (net = its cost). */
export async function slabExpensePrefill(slabId: string) {
  const slab = await prisma.slab.findUnique({
    where: { id: slabId },
    select: { id: true, slabCode: true, supplierId: true, costAmount: true },
  });
  if (!slab) throw new NotFoundError();
  return {
    slabId: slab.id,
    slabCode: slab.slabCode,
    supplierId: slab.supplierId,
    netAmount: slab.costAmount.toString(),
  };
}

// --- VAT registration threshold (Art. 165) -------------------------------

export interface VatThresholdStatus {
  turnover: string; // rolling 12-month taxable turnover (net)
  threshold: number;
  percent: string;
  status: "ok" | "near" | "over";
}

/** Rolling 12-month taxable turnover vs the mandatory-registration threshold. */
export async function getVatThresholdStatus(): Promise<VatThresholdStatus> {
  // Art. 165 ties registration to taxable turnover over any continuous 12
  // *calendar* months. Use whole-month boundaries: the first day of the month
  // 11 months back, so the window spans the trailing 12 calendar months
  // (current month inclusive) rather than a day-precise 365-day slice.
  const now = new Date();
  const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
  const [agg, settings] = await Promise.all([
    prisma.revenueEntry.aggregate({
      // taxable turnover excludes VAT-exempt sales; zero-rated exports still count
      where: { status: "CONFIRMED", isVatExempt: false, date: { gte: since } },
      _sum: { netAmount: true },
    }),
    getTaxSettings(),
  ]);
  const turnover = new Decimal(agg._sum.netAmount?.toString() ?? "0");
  const threshold = settings.vatThreshold;
  const percent =
    threshold > 0 ? turnover.div(threshold).mul(100) : new Decimal(0);
  // Registration is mandatory only once turnover *exceeds* the threshold
  // (Art. 165 — strictly greater than, not equal to).
  const status: VatThresholdStatus["status"] =
    threshold > 0 && turnover.greaterThan(threshold)
      ? "over"
      : percent.greaterThanOrEqualTo(80)
        ? "near"
        : "ok";
  return {
    turnover: money(turnover).toString(),
    threshold,
    percent: percent.toDecimalPlaces(0).toString(),
    status,
  };
}
