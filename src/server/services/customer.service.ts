import { prisma } from "@/lib/db";
import { AppError, NotFoundError } from "@/lib/errors";
import type {
  CreateCustomerInput,
  UpdateCustomerInput,
} from "@/lib/validation/crm";

function isPrismaError(
  error: unknown,
  code: string,
): error is { code: string } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === code
  );
}

function translateDeleteError(error: unknown): never {
  if (isPrismaError(error, "P2025")) throw new NotFoundError();
  if (isPrismaError(error, "P2003")) {
    throw new AppError("CONFLICT", "errors.deleteBlocked", 409);
  }
  throw error;
}

export function assertCustomerDeleteAllowed(counts: {
  quotes: number;
  orders: number;
  revenues: number;
}) {
  if (counts.quotes > 0 || counts.orders > 0 || counts.revenues > 0) {
    throw new AppError("CONFLICT", "errors.deleteBlocked", 409);
  }
}

export async function listCustomers() {
  return prisma.customer.findMany({
    orderBy: { createdAt: "desc" },

    include: { _count: { select: { quotes: true, orders: true } } },
  });
}

export async function customerOptions() {
  return prisma.customer.findMany({
    select: {
      id: true,
      displayName: true,
      referenceId: true,
      contactName: true,
      email: true,
      phone: true,
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function createCustomer(input: CreateCustomerInput) {
  try {
    return await prisma.customer.create({
      data: {
        referenceId: input.referenceId,
        displayName: input.displayName,
        contactName: input.contactName ?? null,
        phone: input.phone ?? null,
        email: input.email ?? null,
        address: input.address ?? null,
        notes: input.notes ?? null,
      },
    });
  } catch (error) {
    if (isPrismaError(error, "P2002"))
      throw new AppError("CONFLICT", "crm.duplicateCustomerId", 409);
    throw error;
  }
}

export async function updateCustomer(id: string, input: UpdateCustomerInput) {
  try {
    return await prisma.customer.update({
      where: { id },
      data: {
        referenceId: input.referenceId,
        displayName: input.displayName,
        contactName: input.contactName ?? null,
        phone: input.phone ?? null,
        email: input.email ?? null,
        address: input.address ?? null,
        notes: input.notes ?? null,
        isEdited: true,
        editNote: input.editNote,
      },
      select: { id: true, displayName: true },
    });
  } catch (error) {
    if (isPrismaError(error, "P2002"))
      throw new AppError("CONFLICT", "crm.duplicateCustomerId", 409);
    translateDeleteError(error);
  }
}

export async function deleteCustomer(id: string) {
  try {
    const customer = await prisma.customer.findUnique({
      where: { id },
      select: {
        _count: { select: { quotes: true, orders: true, revenues: true } },
      },
    });
    if (!customer) throw new NotFoundError();
    assertCustomerDeleteAllowed(customer._count);

    return await prisma.customer.delete({
      where: { id },
      select: { id: true, displayName: true },
    });
  } catch (error) {
    translateDeleteError(error);
  }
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
          revision: true,
          calculationOutput: true,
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
