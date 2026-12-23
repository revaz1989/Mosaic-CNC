import { latestQuote, approveAmendment } from "./revisions";
import { reserveJob } from "./reservations";
import { matchesStudioQuote } from "@/lib/studio/price";
import { prisma } from "@/lib/db";
import { nextOrderNumber } from "@/lib/codes";
import { AppError, NotFoundError } from "@/lib/errors";
import { createProjectForOrder } from "@/server/services/production.service";
import {
  canTransitionOrderStatus,
  type OrderStatusValue,
} from "@/lib/validation/crm";
import { assertPermission } from "@/lib/permissions";
import { readyForApproval } from "@/lib/client-reply";
import type { QuoteStatus, User } from "@/generated/prisma";

export function assertQuoteCanBeAccepted(status: QuoteStatus) {
  if (status !== "DRAFT" && status !== "SENT" && status !== "ACCEPTED") {
    throw new AppError("VALIDATION_ERROR", "production.invalidTransition", 422);
  }
}

export function assertOrderStatusTransition(
  current: OrderStatusValue,
  next: OrderStatusValue,
) {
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
        select: {
          id: true,
          jobNumber: true,
          status: true,
          createdAt: true,
          pendingQuoteId: true,
          tileQuantity: true,
          workflow: true,
        },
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
        select: {
          id: true,
          quoteNumber: true,
          quotedPrice: true,
          currency: true,
          calculationInput: true,
          calculationOutput: true,
          revision: true,
          seriesId: true,
          title: true,
        },
      })
    : null;

  const history = quote
    ? await prisma.quote.findMany({
        where: {
          OR: [
            { id: quote.seriesId ?? quote.id },
            { seriesId: quote.seriesId ?? quote.id },
          ],
        },
        select: {
          id: true,
          revision: true,
          quoteNumber: true,
          status: true,
          quotedPrice: true,
          currency: true,
          calculationOutput: true,
        },
        orderBy: { revision: "asc" },
      })
    : [];
  return { ...order, quote, history };
}

export async function updateOrderStatus(id: string, status: OrderStatusValue) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Order" WHERE id=${id} FOR UPDATE`;
    const order = await tx.order.findUnique({
      where: { id },
      select: { status: true, _count: { select: { jobs: true } } },
    });
    if (!order) throw new NotFoundError();
    if (order._count.jobs)
      throw new AppError(
        "VALIDATION_ERROR",
        "production.invalidTransition",
        422,
      );
    assertOrderStatusTransition(order.status as OrderStatusValue, status);
    return tx.order.update({
      where: { id },
      data: { status },
      select: { id: true, status: true },
    });
  });
}
export async function acceptQuoteCreateOrder(
  quoteId: string,
  actor: Pick<User, "id" | "role">,
) {
  assertPermission(actor.role, "QUOTES_ACCEPT");
  const actorId = actor.id;
  return prisma.$transaction(
    async (tx) => {
      const quote = await latestQuote(tx, quoteId);
      if (quote.status === "ACCEPTED") {
        const existing = await tx.order.findFirst({ where: { quoteId } });
        if (existing) return existing;
      }
      assertQuoteCanBeAccepted(quote.status);
      const hasPortal =
        !!quote.customerId &&
        !!(await tx.user.findFirst({
          where: {
            customerId: quote.customerId,
            isActive: true,
            role: "CLIENT",
          },
          select: { id: true },
        }));
      if (!readyForApproval(quote.clientReply, hasPortal))
        throw new AppError("CONFLICT", "crm.clientConsentRequired", 409);
      if (!matchesStudioQuote(quote))
        throw new AppError(
          "VALIDATION_ERROR",
          "production.invalidTransition",
          422,
        );
      await tx.quote.update({
        where: { id: quoteId },
        data: { status: "ACCEPTED" },
      });
      if (quote.amendmentOrderId) return approveAmendment(tx, quote, actorId);
      const order =
        (await tx.order.findFirst({ where: { quoteId } })) ??
        (await tx.order.create({
          data: {
            orderNumber: await nextOrderNumber(tx),
            customerId: quote.customerId,
            quoteId,
            status: "NEW",
          },
        }));
      const job = await createProjectForOrder(tx, {
        orderId: order.id,
        quoteId,
      });
      await reserveJob(tx, job.id, quoteId, true);
      return order;
    },
    { timeout: 15000 },
  );
}
export async function createJobForOrder(orderId: string) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Order" WHERE id=${orderId} FOR UPDATE`;
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundError();
    if (["CANCELLED", "COMPLETED"].includes(order.status))
      throw new AppError(
        "VALIDATION_ERROR",
        "production.invalidTransition",
        422,
      );
    const existing = await tx.productionJob.findFirst({
      where: { orderId },
      select: { id: true },
    });
    if (existing) return existing;
    const job = await createProjectForOrder(tx, {
      orderId,
      quoteId: order.quoteId,
    });
    await reserveJob(tx, job.id, order.quoteId, true);
    return job;
  });
}
