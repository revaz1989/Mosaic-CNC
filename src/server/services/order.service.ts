import { prisma } from "@/lib/db";
import { nextOrderNumber, nextJobNumber } from "@/lib/codes";
import { NotFoundError } from "@/lib/errors";
import type { OrderStatusValue } from "@/lib/validation/crm";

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
  const order = await prisma.order.findUnique({ where: { id }, select: { id: true } });
  if (!order) throw new NotFoundError();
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

    await tx.quote.update({ where: { id: quoteId }, data: { status: "ACCEPTED" } });

    const existing = await tx.order.findFirst({ where: { quoteId } });
    if (existing) return existing;

    const orderNumber = await nextOrderNumber(tx);
    return tx.order.create({
      data: {
        orderNumber,
        customerId: quote.customerId,
        quoteId,
        status: "NEW",
      },
    });
  });
}

/** Create a production job linked to an order (carries the order's quote). */
export async function createJobForOrder(orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true, quoteId: true },
  });
  if (!order) throw new NotFoundError();

  return prisma.$transaction(async (tx) => {
    const jobNumber = await nextJobNumber(tx);
    return tx.productionJob.create({
      data: {
        jobNumber,
        orderId: order.id,
        quoteId: order.quoteId,
        status: "PLANNED",
      },
    });
  });
}
