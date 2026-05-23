import { prisma } from "@/lib/db";
import type { CreateCustomerInput } from "@/lib/validation/crm";

export async function listCustomers() {
  return prisma.customer.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { _count: { select: { quotes: true, orders: true } } },
  });
}

export async function customerOptions() {
  return prisma.customer.findMany({
    select: { id: true, displayName: true },
    orderBy: { displayName: "asc" },
  });
}

export async function createCustomer(input: CreateCustomerInput) {
  return prisma.customer.create({
    data: {
      displayName: input.displayName,
      contactName: input.contactName ?? null,
      phone: input.phone ?? null,
      email: input.email ?? null,
      address: input.address ?? null,
      notes: input.notes ?? null,
    },
  });
}

export async function getCustomer(id: string) {
  return prisma.customer.findUnique({
    where: { id },
    include: {
      quotes: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          quoteNumber: true,
          title: true,
          status: true,
          quotedPrice: true,
          currency: true,
          createdAt: true,
        },
      },
      orders: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          orderNumber: true,
          status: true,
          createdAt: true,
        },
      },
    },
  });
}
