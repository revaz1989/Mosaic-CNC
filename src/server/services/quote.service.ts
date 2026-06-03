import { prisma } from "@/lib/db";
import { nextQuoteNumber } from "@/lib/codes";
import { computeCosting } from "@/lib/costing/costing-engine";
import type { CostingInput } from "@/lib/costing/costing-input.schema";
import { AppError, NotFoundError } from "@/lib/errors";
import type { Prisma, QuoteStatus } from "@/generated/prisma";

const TERMINAL_QUOTE_STATUSES: readonly QuoteStatus[] = [
  "ACCEPTED",
  "REJECTED",
  "EXPIRED",
  "CANCELLED",
];

export function assertQuoteStatusTransition({
  current,
  next,
  orderCount,
}: {
  current: QuoteStatus;
  next: QuoteStatus;
  orderCount: number;
}) {
  if (next === "ACCEPTED") {
    throw new AppError("VALIDATION_ERROR", "production.invalidTransition", 422);
  }
  if (TERMINAL_QUOTE_STATUSES.includes(current) || orderCount > 0) {
    if (next !== current) {
      throw new AppError("VALIDATION_ERROR", "production.invalidTransition", 422);
    }
  }
}

export async function createQuoteDraft(
  args: { title?: string | null; customerId?: string | null; input: CostingInput },
  actorId: string,
) {
  const output = computeCosting(args.input);
  return prisma.$transaction(async (tx) => {
    const quoteNumber = await nextQuoteNumber(tx);
    return tx.quote.create({
      data: {
        quoteNumber,
        status: "DRAFT",
        currency: args.input.rates.currency,
        title: args.title ?? null,
        customerId: args.customerId ?? null,
        materialCost: output.materialCost,
        machineCost: output.cuttingCost,
        labourCost: output.labourCost,
        overheadCost: output.overheadCost,
        consumablesCost: output.consumablesCost,
        productionCost: output.productionCost,
        markupPercent: output.marginPercent,
        quotedPrice: output.quotedPrice,
        calculationInput: args.input as unknown as Prisma.InputJsonValue,
        calculationOutput: output as unknown as Prisma.InputJsonValue,
        createdById: actorId,
      },
    });
  });
}

export async function listQuotes() {
  return prisma.quote.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      quoteNumber: true,
      title: true,
      status: true,
      quotedPrice: true,
      currency: true,
      createdAt: true,
      customer: { select: { displayName: true } },
    },
  });
}

export async function getQuote(id: string) {
  const quote = await prisma.quote.findUnique({
    where: { id },
    include: {
      customer: {
        select: {
          id: true,
          displayName: true,
          contactName: true,
          phone: true,
          email: true,
          address: true,
        },
      },
    },
  });
  if (!quote) return null;

  const orderCount = await prisma.order.count({ where: { quoteId: id } });
  return { ...quote, orderCount };
}

export async function updateQuoteStatus(id: string, status: QuoteStatus) {
  const quote = await prisma.quote.findUnique({
    where: { id },
    select: { id: true, status: true },
  });
  if (!quote) throw new NotFoundError();

  const orderCount = await prisma.order.count({ where: { quoteId: id } });
  assertQuoteStatusTransition({ current: quote.status, next: status, orderCount });

  return prisma.quote.update({
    where: { id },
    data: { status },
    select: { id: true, status: true },
  });
}
