import { matchesStudioQuote } from "@/lib/studio/price";
import { prisma } from "@/lib/db";
import { nextOrderNumber } from "@/lib/codes";
import { AppError, NotFoundError } from "@/lib/errors";
import { createProjectForOrder } from "@/server/services/production.service";
import { canTransitionOrderStatus, type OrderStatusValue } from "@/lib/validation/crm";
import type { QuoteStatus } from "@/generated/prisma";

export function assertQuoteCanBeAccepted(status: QuoteStatus) {
  if (status !== "DRAFT" && status !== "SENT" && status !== "ACCEPTED") {
    throw new AppError("VALIDATION_ERROR", "production.invalidTransition", 422);
  }
}

export function assertOrderStatusTransition(current: OrderStatusValue, next: OrderStatusValue) {
  if (!canTransitionOrderStatus(current, next)) {
    throw new AppError("VALIDATION_ERROR", "production.invalidTransition", 422);
  }
}

export async function listOrders() {
  return prisma.order.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    include: {
      customer: { select: { displayName: true } },
      _count: { select: { jobs: true } },
    },
  });
}

export async function getOrder(id: string) {
  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      customer: { select: { id: true, displayName: true } },
      jobs: {
        orderBy: { createdAt: "desc" },
        select: { id: true, jobNumber: true, status: true, createdAt: true },
      },
      revenues: {
        where: { status: { not: "CANCELLED" } },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          docNumber: true,
          date: true,
          grossAmount: true,
          currency: true,
        },
      },
    },
  });
  if (!order) return null;

  const quote = order.quoteId
    ? await prisma.quote.findUnique({
        where: { id: order.quoteId },
        select: { quoteNumber: true, quotedPrice: true, currency: true },
      })
    : null;

  return { ...order, quote };
}

export async function updateOrderStatus(id: string, status: OrderStatusValue) {
  const order = await prisma.order.findUnique({ where: { id }, select: { id: true, status: true } });
  if (!order) throw new NotFoundError();
  assertOrderStatusTransition(order.status as OrderStatusValue, status);
  return prisma.order.update({
    where: { id },
    data: { status },
    select: { id: true, status: true },
  });
}

/** Accept a quote: mark it ACCEPTED and create an order (idempotent per quote). */
export async function acceptQuoteCreateOrder(quoteId: string) {
  return prisma.$transaction(async (tx) => {
    const quote = await tx.quote.findUnique({ where: { id: quoteId } });
    if (!quote) throw new NotFoundError();
    assertQuoteCanBeAccepted(quote.status);
    if (!matchesStudioQuote(quote)) {
      throw new AppError("VALIDATION_ERROR", "production.invalidTransition", 422);
    }

    await tx.quote.update({ where: { id: quoteId }, data: { status: "ACCEPTED" } });

    let order = await tx.order.findFirst({ where: { quoteId } });
    if (!order) {
      const orderNumber = await nextOrderNumber(tx);
      order = await tx.order.create({
        data: {
          orderNumber,
          customerId: quote.customerId,
          quoteId,
          status: "NEW",
        },
      });
    }

    // Placing an order auto-creates its production project (idempotent + seeds stages).
    await createProjectForOrder(tx, { orderId: order.id, quoteId });
    return order;
  });
}

/** Create a production job linked to an order (carries the order's quote). */
export async function createJobForOrder(orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true, quoteId: true },
  });
  if (!order) throw new NotFoundError();

  return prisma.$transaction((tx) =>
    createProjectForOrder(tx, { orderId: order.id, quoteId: order.quoteId }),
  );
}
