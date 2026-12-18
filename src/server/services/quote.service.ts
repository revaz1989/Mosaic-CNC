import { latestQuote } from "./revisions";
import { prisma } from "@/lib/db";
import { nextQuoteNumber } from "@/lib/codes";
import { computeCosting } from "@/lib/costing/costing-engine";
import type { CostingInput } from "@/lib/costing/costing-input.schema";
import { AppError, ForbiddenError, NotFoundError } from "@/lib/errors";
import type { Prisma, QuoteStatus, UserRole } from "@/generated/prisma";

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
      throw new AppError(
        "VALIDATION_ERROR",
        "production.invalidTransition",
        422,
      );
    }
  }
}

export async function createQuoteDraft(
  args: {
    title?: string | null;
    customerId?: string | null;
    input: CostingInput;
  },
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
      clientReply: true,
      status: true,
      quotedPrice: true,
      revision: true,
      calculationOutput: true,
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
          portalUsers: {
            where: { isActive: true, role: "CLIENT" },
            select: { id: true },
            take: 1,
          },
          contactName: true,
          phone: true,
          email: true,
          address: true,
        },
      },
    },
  });
  if (!quote) return null;

  const order = await prisma.order.findFirst({
    where: quote.amendmentOrderId
      ? { id: quote.amendmentOrderId }
      : {
          OR: [
            { quoteId: id },
            {
              quoteId: {
                in: (
                  await prisma.quote.findMany({
                    where: { seriesId: quote.seriesId ?? id },
                    select: { id: true },
                  })
                ).map((q) => q.id),
              },
            },
          ],
        },
    select: {
      id: true,
      quoteId: true,
      status: true,
      jobs: { select: { id: true }, take: 1 },
    },
  });
  const nextQuote = await prisma.quote.findUnique({
    where: { previousQuoteId: id },
    select: { id: true, status: true, revision: true },
  });
  const history = await prisma.quote.findMany({
    where: {
      OR: [{ id: quote.seriesId ?? id }, { seriesId: quote.seriesId ?? id }],
    },
    orderBy: { revision: "asc" },
    select: {
      id: true,
      quoteNumber: true,
      status: true,
      revision: true,
      currency: true,
      quotedPrice: true,
      calculationOutput: true,
    },
  });
  return {
    ...quote,
    history,
    nextQuote,
    orderCount: order?.quoteId === id ? 1 : 0,
    orderId: order?.id,
    orderStatus: order?.status,
    orderJobId: order?.jobs[0]?.id,
  };
}
export async function updateQuoteStatus(
  id: string,
  status: QuoteStatus,
  role: UserRole,
) {
  return prisma.$transaction(async (tx) => {
    const quote = await latestQuote(tx, id);
    if (quote.clientReply && (role !== "ADMIN" || status === "DRAFT"))
      throw new ForbiddenError();
    const orderCount = await tx.order.count({ where: { quoteId: id } });
    assertQuoteStatusTransition({
      current: quote.status,
      next: status,
      orderCount,
    });
    return tx.quote.update({
      where: { id },
      data: { status },
      select: { id: true, status: true },
    });
  });
}
