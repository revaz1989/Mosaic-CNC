import { prisma } from "@/lib/db";
import { nextQuoteNumber } from "@/lib/codes";
import { computeCosting } from "@/lib/costing/costing-engine";
import type { CostingInput } from "@/lib/costing/costing-input.schema";
import type { Prisma } from "@/generated/prisma";

export async function createQuoteDraft(
  args: { title?: string | null; input: CostingInput },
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
        materialCost: output.materialCost,
        machineCost: output.cuttingCost,
        labourCost: output.labourCost,
        overheadCost: output.overheadCost,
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
    },
  });
}

export async function getQuote(id: string) {
  return prisma.quote.findUnique({ where: { id } });
}
