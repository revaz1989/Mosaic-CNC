import { prisma } from "@/lib/db";
import { Decimal, money } from "@/lib/decimal";
import { computeVatReturn as computeVatPosition, vatOnNet } from "@/lib/tax/vat";
import { computeDividend } from "@/lib/tax/dividend";
import { computeProfitTax } from "@/lib/tax/cit";
import {
  computePropertyTax,
  realEstateMultiplier,
  averageResidualForYear,
} from "@/lib/tax/property";
import { rollToBusinessDay } from "@/lib/tax/due-date";
import { nextDividendNumber } from "@/lib/codes";
import {
  buildDividendPostingLines,
  buildFixedAssetDepreciationPostingLines,
  buildFixedAssetPostingLines,
  buildTaxPaymentPostingLines,
} from "@/lib/accounting/postings";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { getTaxSettings } from "@/server/services/settings.service";
import { getProfitAndLoss } from "@/server/services/finance.service";
import { createSystemJournalEntry } from "@/server/services/accounting.service";
import type {
  RecordDividendInput,
  CreateFixedAssetInput,
  PostFixedAssetDepreciationInput,
} from "@/lib/validation/finance";
import type { Prisma, TaxReturnType } from "@/generated/prisma";

/** First/last instant of a "YYYY-MM" period, plus the 15th-of-next-month deadline. */
function vatMonthRange(period: string) {
  const [y, m] = period.split("-").map(Number);
  return {
    start: new Date(Date.UTC(y, m - 1, 1, 0, 0, 0, 0)),
    end: new Date(Date.UTC(y, m, 0, 23, 59, 59, 999)),
    // month index m === next month (Art. 168); rolled off weekends (Art. 4 §6).
    due: rollToBusinessDay(new Date(Date.UTC(y, m, 15))),
  };
}

export interface VatReturnComputed {
  outputVat: string;
  deductibleInputVat: string;
  vatDue: string;
  refundable: boolean;
  revenueCount: number;
  expenseCount: number;
}

/**
 * Compute the monthly VAT position and persist a TaxReturn snapshot (idempotent
 * per period). Output VAT = VAT on confirmed sales + self-assessed VAT on
 * reverse-charge purchases (Art. 161); input VAT = deductible VAT on confirmed
 * purchases. Recomputing refreshes the figures but preserves a FILED/PAID status.
 */
export async function computeAndSaveVatReturn(period: string) {
  const { start, end, due } = vatMonthRange(period);
  const where = { status: "CONFIRMED" as const, date: { gte: start, lte: end } };

  const [revenues, expenses] = await Promise.all([
    prisma.revenueEntry.findMany({ where, select: { vatAmount: true } }),
    prisma.expenseEntry.findMany({
      where,
      select: { netAmount: true, vatRate: true, inputVatAmount: true, reverseCharge: true },
    }),
  ]);

  let output = new Decimal(0);
  for (const r of revenues) output = output.add(r.vatAmount.toString());

  let deductible = new Decimal(0);
  for (const e of expenses) {
    deductible = deductible.add(e.inputVatAmount.toString());
    if (e.reverseCharge) {
      // self-assessed output VAT on imported services
      output = output.add(vatOnNet(e.netAmount.toString(), e.vatRate.toString()));
    }
  }

  const position = computeVatPosition({
    outputVat: output,
    deductibleInputVat: deductible,
  });
  const amountDue = position.refundable ? "0" : position.vatDue;
  const computed: VatReturnComputed = {
    outputVat: position.outputVat,
    deductibleInputVat: position.deductibleInputVat,
    vatDue: position.vatDue,
    refundable: position.refundable,
    revenueCount: revenues.length,
    expenseCount: expenses.length,
  };

  return prisma.taxReturn.upsert({
    where: { type_period: { type: "VAT", period } },
    create: {
      type: "VAT",
      period,
      status: "DRAFT",
      computed: computed as unknown as Prisma.InputJsonValue,
      amountDue,
      dueDate: due,
    },
    update: {
      computed: computed as unknown as Prisma.InputJsonValue,
      amountDue,
      dueDate: due,
    },
  });
}

export async function listTaxReturns(type?: TaxReturnType) {
  return prisma.taxReturn.findMany({
    where: type ? { type } : {},
    orderBy: { period: "desc" },
    take: 60,
  });
}

export async function markTaxReturnFiled(id: string) {
  return prisma.taxReturn.update({
    where: { id },
    data: { status: "FILED", filedAt: new Date() },
  });
}

function computedRecord(value: Prisma.JsonValue): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export async function markTaxReturnPaid(id: string, actorId?: string) {
  return prisma.$transaction(async (tx) => {
    const now = new Date();
    const ret = await tx.taxReturn.update({
      where: { id },
      data: { status: "PAID", paidAt: now },
    });
    const lines = buildTaxPaymentPostingLines({
      type: ret.type,
      amountDue: ret.amountDue.toString(),
      computed: computedRecord(ret.computed),
    });
    if (lines.length >= 2) {
      await createSystemJournalEntry(
        tx,
        {
          date: now,
          memo: `${ret.type} tax payment ${ret.period}`,
          sourceType: "TAX_RETURN_PAYMENT",
          sourceId: ret.id,
          sourceNumber: `${ret.type}-${ret.period}`,
          lines,
        },
        actorId,
      );
    }
    return ret;
  });
}

// --- Dividends / CIT (the Estonian-model distribution tax) ---------------

function monthPeriod(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}
function monthDateRange(period: string) {
  const [y, m] = period.split("-").map(Number);
  return {
    gte: new Date(Date.UTC(y, m - 1, 1)),
    lte: new Date(Date.UTC(y, m, 0, 23, 59, 59, 999)),
  };
}
/**
 * CIT on a distribution is declared by the 15th of the next month (Art. 153/98),
 * rolled off weekends to the next working day (Art. 4 §6).
 */
function citDueDate(date: Date): Date {
  return rollToBusinessDay(
    new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 15)),
  );
}

/**
 * Record a dividend distribution: company-level CIT (15/85 gross-up) + dividend
 * withholding (5% to individuals/non-residents, 0% to GE companies/State), and
 * accumulate the month's CIT into a TaxReturn so it shows on /finance/taxes.
 */
export async function recordDividend(
  input: RecordDividendInput,
  actorId?: string,
) {
  const settings = await getTaxSettings();
  const result = computeDividend({
    netDividend: input.netDividend,
    recipientType: input.recipientType,
    citRate: settings.citRate,
    grossUpDivisor: settings.citGrossUpDivisor,
    dividendWhtRate: settings.dividendWhtRate,
  });
  const period = monthPeriod(input.date);
  const due = citDueDate(input.date);

  return prisma.$transaction(async (tx) => {
    const docNumber = await nextDividendNumber(tx);
    const dist = await tx.dividendDistribution.create({
      data: {
        docNumber,
        date: input.date,
        recipientType: input.recipientType,
        recipientName: input.recipientName ?? null,
        netDividend: result.netDividend,
        citAmount: result.profitTax,
        withholdingAmount: result.withholdingTax,
        currency: settings.currency,
        status: "CONFIRMED",
        notes: input.notes ?? null,
        createdById: actorId ?? null,
      },
    });

    const monthAgg = await tx.dividendDistribution.aggregate({
      where: { status: "CONFIRMED", date: monthDateRange(period) },
      _sum: { citAmount: true },
    });
    const citTotal = new Decimal(monthAgg._sum.citAmount?.toString() ?? "0");
    const computed = { citAmount: citTotal.toString() };
    await tx.taxReturn.upsert({
      where: { type_period: { type: "CIT", period } },
      create: {
        type: "CIT",
        period,
        status: "DRAFT",
        computed: computed as unknown as Prisma.InputJsonValue,
        amountDue: citTotal.toString(),
        dueDate: due,
      },
      update: {
        computed: computed as unknown as Prisma.InputJsonValue,
        amountDue: citTotal.toString(),
        dueDate: due,
      },
    });

    await createSystemJournalEntry(
      tx,
      {
        date: input.date,
        memo: `Dividend ${dist.docNumber}`,
        sourceType: "DIVIDEND_DISTRIBUTION",
        sourceId: dist.id,
        sourceNumber: dist.docNumber,
        lines: buildDividendPostingLines({
          netDividend: dist.netDividend.toString(),
          withholdingAmount: dist.withholdingAmount.toString(),
          citAmount: dist.citAmount.toString(),
        }),
      },
      actorId,
    );

    return dist;
  });
}

export async function listDividends() {
  return prisma.dividendDistribution.findMany({ orderBy: { date: "desc" }, take: 100 });
}

// --- Fixed assets (property-tax base) ------------------------------------

export const FIXED_ASSET_DEPRECIATION_SOURCE_TYPE = "FIXED_ASSET_DEPRECIATION";

export function fixedAssetDepreciationSourceId(assetId: string, year: number): string {
  return `fixed-asset-depreciation:${assetId}:${year}`;
}

export function computeFixedAssetDepreciationAmount(input: {
  bookValue: Decimal.Value;
  depreciationRatePercent: Decimal.Value;
}): string {
  const bookValue = money(input.bookValue);
  const rate = new Decimal(input.depreciationRatePercent);
  if (bookValue.lessThanOrEqualTo(0) || rate.lessThanOrEqualTo(0)) return "0";
  const depreciation = money(bookValue.mul(rate).div(100));
  return Decimal.min(bookValue, depreciation).toString();
}

export function assertFixedAssetValues(
  input: Pick<CreateFixedAssetInput, "cost" | "bookValue">,
) {
  if (new Decimal(input.bookValue).greaterThan(input.cost)) {
    throw new ValidationError(undefined, "asset.bookValueExceedsCost");
  }
}

export async function createFixedAsset(input: CreateFixedAssetInput, actorId?: string) {
  assertFixedAssetValues(input);
  return prisma.$transaction(async (tx) => {
    const asset = await tx.fixedAsset.create({
      data: {
        name: input.name,
        acquiredAt: input.acquiredAt,
        cost: new Decimal(input.cost).toString(),
        bookValue: new Decimal(input.bookValue).toString(),
        depreciationRatePercent: new Decimal(input.depreciationRatePercent).toString(),
        isRealEstate: input.isRealEstate,
        notes: input.notes ?? null,
      },
    });
    await createSystemJournalEntry(
      tx,
      {
        date: asset.acquiredAt,
        memo: `Fixed asset ${asset.name}`,
        sourceType: "FIXED_ASSET",
        sourceId: asset.id,
        sourceNumber: asset.name,
        lines: buildFixedAssetPostingLines({ cost: asset.cost.toString() }),
      },
      actorId,
    );
    return asset;
  });
}

export async function listFixedAssets() {
  return prisma.fixedAsset.findMany({
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });
}

export async function postFixedAssetDepreciation(
  input: PostFixedAssetDepreciationInput,
  actorId?: string,
) {
  return prisma.$transaction(async (tx) => {
    const asset = await tx.fixedAsset.findUnique({
      where: { id: input.assetId },
    });
    if (!asset) throw new NotFoundError();
    if (!asset.isActive) {
      throw new ValidationError(undefined, "asset.inactive");
    }
    if (asset.acquiredAt.getUTCFullYear() > input.year) {
      throw new ValidationError(undefined, "asset.notAcquiredForYear");
    }

    const sourceId = fixedAssetDepreciationSourceId(asset.id, input.year);
    const existing = await tx.journalEntry.findFirst({
      where: {
        sourceType: FIXED_ASSET_DEPRECIATION_SOURCE_TYPE,
        sourceId,
        status: "POSTED",
      },
      select: { id: true, entryNumber: true },
    });
    if (existing) {
      return {
        asset,
        entry: existing,
        amount: "0",
        alreadyPosted: true,
      };
    }

    const amount = computeFixedAssetDepreciationAmount({
      bookValue: asset.bookValue.toString(),
      depreciationRatePercent: asset.depreciationRatePercent.toString(),
    });
    if (new Decimal(amount).lessThanOrEqualTo(0)) {
      throw new ValidationError(undefined, "asset.noDepreciationToPost");
    }

    const depreciationDate = new Date(Date.UTC(input.year, 11, 31, 12, 0, 0, 0));
    const updatedAsset = await tx.fixedAsset.update({
      where: { id: asset.id },
      data: {
        bookValue: money(new Decimal(asset.bookValue.toString()).minus(amount)).toString(),
        version: { increment: 1 },
      },
    });
    const entry = await createSystemJournalEntry(
      tx,
      {
        date: depreciationDate,
        memo: `Fixed asset depreciation ${input.year} ${asset.name}`,
        sourceType: FIXED_ASSET_DEPRECIATION_SOURCE_TYPE,
        sourceId,
        sourceNumber: `${asset.name}-${input.year}`,
        lines: buildFixedAssetDepreciationPostingLines({ amount }),
      },
      actorId,
    );
    return {
      asset: updatedAsset,
      entry,
      amount,
      alreadyPosted: false,
    };
  });
}

// --- Annual tax summary ("the whole picture") ----------------------------

export interface AnnualSummary {
  year: number;
  revenueNet: string;
  expenseNetBusiness: string;
  grossProfit: string;
  marginPercent: string;
  nonBusinessNet: string;
  deemedCit: string;
  dividendsNet: string;
  dividendCit: string;
  dividendWht: string;
  vatPaid: string;
  payrollPaid: string;
  propertyBase: string;
  propertyTax: string;
  totalTax: string;
  effectiveRatePercent: string;
  reinvested: string;
}

export async function getAnnualSummary(year: number): Promise<AnnualSummary> {
  const from = new Date(Date.UTC(year, 0, 1));
  const to = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));
  const yearStr = String(year);
  const settings = await getTaxSettings();

  const [pl, dividends, vatReturns, payrollAgg, assets] = await Promise.all([
    getProfitAndLoss({ from, to }),
    prisma.dividendDistribution.aggregate({
      where: { status: "CONFIRMED", date: { gte: from, lte: to } },
      _sum: { netDividend: true, citAmount: true, withholdingAmount: true },
    }),
    // VAT: pull each return's computed position so we can net the *signed*
    // monthly vatDue. amountDue floors refundable months to 0, so summing it
    // would overstate annual VAT by discarding input-VAT credit months.
    prisma.taxReturn.findMany({
      where: { type: "VAT", period: { startsWith: yearStr } },
      select: { amountDue: true, computed: true },
    }),
    prisma.taxReturn.aggregate({
      where: { type: "PAYROLL", period: { startsWith: yearStr } },
      _sum: { amountDue: true },
    }),
    prisma.fixedAsset.findMany({
      where: { isActive: true },
      select: {
        bookValue: true,
        cost: true,
        depreciationRatePercent: true,
        isRealEstate: true,
        acquiredAt: true,
      },
    }),
  ]);

  const revenueNet = new Decimal(pl.revenueNet);
  const grossProfit = new Decimal(pl.grossProfit);
  const nonBusinessNet = new Decimal(pl.expenseNetNonBusiness);
  const deemedCit = new Decimal(
    computeProfitTax({
      taxableAmount: nonBusinessNet,
      citRate: settings.citRate,
      grossUpDivisor: settings.citGrossUpDivisor,
    }).tax,
  );
  const dividendsNet = new Decimal(dividends._sum.netDividend?.toString() ?? "0");
  const dividendCit = new Decimal(dividends._sum.citAmount?.toString() ?? "0");
  const dividendWht = new Decimal(dividends._sum.withholdingAmount?.toString() ?? "0");
  const vatPaid = vatReturns.reduce((sum, r) => {
    const c = r.computed as { vatDue?: string | number } | null;
    const signed =
      c && c.vatDue !== undefined && c.vatDue !== null
        ? new Decimal(c.vatDue)
        : new Decimal(r.amountDue);
    return sum.add(signed);
  }, new Decimal(0));
  const payrollPaid = new Decimal(payrollAgg._sum.amountDue?.toString() ?? "0");
  // Base per asset = the year's average residual book value (Art. 202 §1).
  // With a depreciation rate, the residual is derived from cost + acquisition
  // year so it tapers each year; with rate 0 the manual bookValue is used.
  // Real estate then gets the acquisition-era uplift (×3/×2/×1.5).
  const propertyBase = assets.reduce((sum, a) => {
    const acquiredYear = a.acquiredAt.getUTCFullYear();
    const rate = new Decimal(a.depreciationRatePercent.toString());
    const avg = rate.greaterThan(0)
      ? averageResidualForYear({
          cost: a.cost.toString(),
          ratePercent: rate,
          acquiredYear,
          year,
        })
      : new Decimal(a.bookValue.toString());
    const weighted = a.isRealEstate
      ? avg.mul(realEstateMultiplier(acquiredYear))
      : avg;
    return sum.add(weighted);
  }, new Decimal(0));
  const propertyTax = new Decimal(
    computePropertyTax({
      averageAnnualBookValue: propertyBase,
      ratePercent: settings.propertyTaxRate,
    }),
  );

  const totalTax = vatPaid
    .add(payrollPaid)
    .add(dividendCit)
    .add(deemedCit)
    .add(dividendWht)
    .add(propertyTax);
  const effectiveRate = revenueNet.greaterThan(0)
    ? totalTax.div(revenueNet).mul(100)
    : new Decimal(0);

  return {
    year,
    revenueNet: money(revenueNet).toString(),
    expenseNetBusiness: pl.expenseNetBusiness,
    grossProfit: money(grossProfit).toString(),
    marginPercent: pl.marginPercent,
    nonBusinessNet: money(nonBusinessNet).toString(),
    deemedCit: money(deemedCit).toString(),
    dividendsNet: money(dividendsNet).toString(),
    dividendCit: money(dividendCit).toString(),
    dividendWht: money(dividendWht).toString(),
    vatPaid: money(vatPaid).toString(),
    payrollPaid: money(payrollPaid).toString(),
    propertyBase: money(propertyBase).toString(),
    propertyTax: money(propertyTax).toString(),
    totalTax: money(totalTax).toString(),
    effectiveRatePercent: effectiveRate.toDecimalPlaces(2).toString(),
    reinvested: money(grossProfit.minus(dividendsNet)).toString(),
  };
}
