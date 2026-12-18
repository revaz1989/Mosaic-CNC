import { prisma } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { NotFoundError, ValidationError } from "@/lib/errors";
import type { UserRole } from "@/generated/prisma";

export async function listUsers() {
  return prisma.user.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      isActive: true,
      portalCustomer: {
        select: {
          id: true,
          referenceId: true,
          displayName: true,
          phone: true,
          email: true,
          contactName: true,
        },
      },
      lastLoginAt: true,
      createdAt: true,
    },
  });
}

export interface CreateUserInput {
  email: string;
  name: string;
  role: UserRole;
  password: string;
  customerId?: string;
}

export async function createUser(input: CreateUserInput) {
  const email = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new ValidationError(undefined, "settings.emailTaken");
  }

  if (
    input.role === "CLIENT" &&
    (!input.customerId ||
      !(await prisma.customer.findUnique({
        where: { id: input.customerId },
        select: { id: true },
      })))
  )
    throw new ValidationError();
  const passwordHash = await hashPassword(input.password);
  return prisma.user.create({
    data: {
      email,
      name: input.name.trim(),
      role: input.role,
      customerId: input.role === "CLIENT" ? input.customerId : null,
      passwordHash,
      isActive: true,
      mustChangePassword: true,
    },
    select: { id: true, email: true },
  });
}

export async function updateOwnEmail(
  id: string,
  email: string,
  currentPassword: string,
) {
  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, email: true, passwordHash: true },
  });
  if (!user) {
    throw new NotFoundError();
  }

  const valid = await verifyPassword(user.passwordHash, currentPassword);
  if (!valid) {
    throw new ValidationError(undefined, "auth.invalidCredentials");
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (normalizedEmail === user.email) {
    return { id: user.id, email: user.email };
  }

  const existing = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });
  if (existing && existing.id !== id) {
    throw new ValidationError(undefined, "settings.emailTaken");
  }

  return prisma.user.update({
    where: { id },
    data: { email: normalizedEmail },
    select: { id: true, email: true },
  });
}

export async function updateOwnPassword(
  id: string,
  currentPassword: string,
  newPassword: string,
) {
  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, passwordHash: true },
  });
  if (!user) {
    throw new NotFoundError();
  }

  const valid = await verifyPassword(user.passwordHash, currentPassword);
  if (!valid) {
    throw new ValidationError(undefined, "auth.invalidCredentials");
  }

  const passwordHash = await hashPassword(newPassword);
  return prisma.user.update({
    where: { id },
    data: { passwordHash, mustChangePassword: false },
    select: { id: true },
  });
}

export async function setUserActive(id: string, isActive: boolean) {
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id },
      data: { isActive },
      select: { id: true, isActive: true },
    });
    if (!isActive) await tx.session.deleteMany({ where: { userId: id } });
    return user;
  });
}

export async function setUserRole(id: string, role: UserRole) {
  if (role === "CLIENT") throw new ValidationError();
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id, role: { not: "CLIENT" } },
      data: { role },
      select: { id: true, role: true },
    });
    await tx.session.deleteMany({ where: { userId: id } });
    return user;
  });
}

export async function deleteUser(id: string) {
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id },
      select: { id: true, email: true, name: true },
    });
    if (!user) {
      throw new NotFoundError();
    }

    const conversations = await tx.conversationParticipant.findMany({
      where: { userId: id },
      select: { conversationId: true },
    });
    const conversationIds = [
      ...new Set(conversations.map((row) => row.conversationId)),
    ];

    if (conversationIds.length > 0) {
      await tx.conversation.deleteMany({
        where: { id: { in: conversationIds } },
      });
    }

    await tx.user.delete({ where: { id } });
    return user;
  });
}
