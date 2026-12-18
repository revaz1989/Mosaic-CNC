import { prisma } from "@/lib/db";
import { hasPermission } from "@/lib/permissions";
import { publicDesign, payable } from "@/lib/commercial";
import type { User } from "@/generated/prisma";

// Only a staff administrator may select the account to preview.
export function portalCustomer(
  user: Pick<User, "role" | "customerId">,
  requested?: string,
) {
  if (!hasPermission(user.role, "CLIENT_PORTAL")) return null;
  return user.role === "ADMIN" ? requested || null : user.customerId || null;
}
export async function portalData(
  user: Pick<User, "role" | "customerId">,
  requested?: string,
) {
  const id = portalCustomer(user, requested);
  if (!id) return null;
  const customer = await prisma.customer.findUnique({
    where: { id },
    select: {
      displayName: true,
      quotes: {
        where: { status: { in: ["SENT", "ACCEPTED"] } },
        select: {
          id: true,
          quoteNumber: true,
          title: true,
          status: true,
          clientReply: true,
          clientNote: true,
          repliedAt: true,
          revision: true,
          currency: true,
          quotedPrice: true,
          calculationInput: true,
          calculationOutput: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
      },
      orders: {
        select: {
          orderNumber: true,
          status: true,
          quoteId: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });
  if (!customer) return null;
  const superseded = new Set(
    (
      await prisma.quote.findMany({
        where: { previousQuoteId: { in: customer.quotes.map((q) => q.id) } },
        select: { previousQuoteId: true },
      })
    ).map((q) => q.previousQuoteId),
  );
  return {
    name: customer.displayName,
    quotes: customer.quotes
      .filter((q) => !superseded.has(q.id) || q.status === "ACCEPTED")
      .map((q) => ({
        id: q.id,
        clientReply: q.clientReply,
        clientNote: q.clientNote,
        repliedAt: q.repliedAt,
        number: q.quoteNumber,
        title: q.title,
        status: q.status,
        revision: q.revision,
        created: q.createdAt,
        currency: q.currency,
        ...payable(q),
        design: publicDesign(q.calculationInput, q.calculationOutput),
        order: customer.orders.find((o) => o.quoteId === q.id)?.orderNumber,
      })),
    orders: customer.orders.map((o) => ({
      number: o.orderNumber,
      status: o.status,
      created: o.createdAt,
      quote: customer.quotes.find((q) => q.id === o.quoteId)?.quoteNumber,
    })),
  };
}
