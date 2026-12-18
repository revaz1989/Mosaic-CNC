import { prisma } from "@/lib/db";
import { AppError, NotFoundError } from "@/lib/errors";
import type { UserRole } from "@/generated/prisma";

export interface MessagePerson {
  id: string;
  name: string;
  role: UserRole;
}

export interface ConversationSummary {
  id: string;
  other: MessagePerson | null;
  lastMessage: { body: string; createdAt: string; fromMe: boolean } | null;
  unread: number;
}

export interface ThreadMessage {
  id: string;
  body: string;
  fromMe: boolean;
  createdAt: string;
}

/** Active users the current user can start a chat with (everyone but themselves). */
export async function messageableUsers(
  userId: string,
): Promise<MessagePerson[]> {
  return prisma.user.findMany({
    where: { role: { not: "CLIENT" }, isActive: true, id: { not: userId } },
    select: { id: true, name: true, role: true },
    orderBy: { name: "asc" },
  });
}

/**
 * Find the existing 1:1 conversation between two users, or create one. A direct
 * conversation is one whose participant set is exactly {userId, otherUserId}.
 */
export async function getOrCreateDirectConversation(
  userId: string,
  otherUserId: string,
): Promise<string> {
  if (userId === otherUserId) {
    throw new AppError("VALIDATION_ERROR", "errors.validationError", 422);
  }
  const other = await prisma.user.findUnique({
    where: { id: otherUserId, role: { not: "CLIENT" } },
    select: { id: true, isActive: true },
  });
  if (!other || !other.isActive) throw new NotFoundError();

  const existing = await prisma.conversation.findFirst({
    where: {
      participants: { every: { userId: { in: [userId, otherUserId] } } },
      AND: [
        { participants: { some: { userId } } },
        { participants: { some: { userId: otherUserId } } },
      ],
    },
    select: { id: true },
  });
  if (existing) return existing.id;

  const created = await prisma.conversation.create({
    data: { participants: { create: [{ userId }, { userId: otherUserId }] } },
    select: { id: true },
  });
  return created.id;
}

/** The current user's conversations, newest first, with the other person + unread count. */
export async function listConversations(
  userId: string,
): Promise<ConversationSummary[]> {
  const parts = await prisma.conversationParticipant.findMany({
    where: { userId },
    select: { conversationId: true, lastReadAt: true },
  });
  if (parts.length === 0) return [];

  const lastRead = new Map(parts.map((p) => [p.conversationId, p.lastReadAt]));
  const conversations = await prisma.conversation.findMany({
    where: { id: { in: parts.map((p) => p.conversationId) } },
    orderBy: { lastMessageAt: "desc" },
    select: {
      id: true,
      participants: {
        select: {
          userId: true,
          user: { select: { id: true, name: true, role: true } },
        },
      },
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { body: true, createdAt: true, senderId: true },
      },
    },
  });

  const summaries: ConversationSummary[] = [];
  for (const c of conversations) {
    const other = c.participants.find((p) => p.userId !== userId)?.user ?? null;
    const unread = await prisma.message.count({
      where: {
        conversationId: c.id,
        senderId: { not: userId },
        createdAt: { gt: lastRead.get(c.id)! },
      },
    });
    const last = c.messages[0] ?? null;
    summaries.push({
      id: c.id,
      other,
      lastMessage: last
        ? {
            body: last.body,
            createdAt: last.createdAt.toISOString(),
            fromMe: last.senderId === userId,
          }
        : null,
      unread,
    });
  }
  return summaries;
}

/**
 * Fetch a conversation's messages for the current user and mark it read.
 * Throws NotFoundError if the user isn't a participant (so non-members get a 404).
 */
export async function getConversation(conversationId: string, userId: string) {
  const membership = await prisma.conversationParticipant.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
    select: { id: true },
  });
  if (!membership) throw new NotFoundError();

  const convo = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: {
      id: true,
      participants: {
        select: {
          userId: true,
          user: { select: { id: true, name: true, role: true } },
        },
      },
      messages: {
        orderBy: { createdAt: "asc" },
        select: { id: true, body: true, senderId: true, createdAt: true },
      },
    },
  });
  if (!convo) throw new NotFoundError();

  await prisma.conversationParticipant.update({
    where: { conversationId_userId: { conversationId, userId } },
    data: { lastReadAt: new Date() },
  });

  const other =
    convo.participants.find((p) => p.userId !== userId)?.user ?? null;
  const messages: ThreadMessage[] = convo.messages.map((m) => ({
    id: m.id,
    body: m.body,
    fromMe: m.senderId === userId,
    createdAt: m.createdAt.toISOString(),
  }));
  return { id: convo.id, other, messages };
}

/** Messages in a thread (ascending) without marking read — used by the poller. */
export async function getThreadMessages(
  conversationId: string,
  userId: string,
): Promise<ThreadMessage[]> {
  const membership = await prisma.conversationParticipant.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
    select: { id: true },
  });
  if (!membership) throw new NotFoundError();
  const messages = await prisma.message.findMany({
    where: { conversationId },
    orderBy: { createdAt: "asc" },
    select: { id: true, body: true, senderId: true, createdAt: true },
  });
  // Polling keeps the thread marked read while it's open.
  await prisma.conversationParticipant.update({
    where: { conversationId_userId: { conversationId, userId } },
    data: { lastReadAt: new Date() },
  });
  return messages.map((m) => ({
    id: m.id,
    body: m.body,
    fromMe: m.senderId === userId,
    createdAt: m.createdAt.toISOString(),
  }));
}

/** Post a message to a conversation the user belongs to; bumps the conversation. */
export async function sendMessage(
  conversationId: string,
  senderId: string,
  body: string,
) {
  const membership = await prisma.conversationParticipant.findUnique({
    where: { conversationId_userId: { conversationId, userId: senderId } },
    select: { id: true },
  });
  if (!membership) throw new NotFoundError();

  const now = new Date();
  const [message] = await prisma.$transaction([
    prisma.message.create({ data: { conversationId, senderId, body } }),
    prisma.conversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: now },
    }),
    prisma.conversationParticipant.update({
      where: { conversationId_userId: { conversationId, userId: senderId } },
      data: { lastReadAt: now },
    }),
  ]);
  return message;
}

/** Total unread messages across the user's conversations (for the nav badge). */
export async function getUnreadCount(userId: string): Promise<number> {
  const parts = await prisma.conversationParticipant.findMany({
    where: { userId },
    select: { conversationId: true, lastReadAt: true },
  });
  if (parts.length === 0) return 0;
  return prisma.message.count({
    where: {
      senderId: { not: userId },
      OR: parts.map((p) => ({
        conversationId: p.conversationId,
        createdAt: { gt: p.lastReadAt },
      })),
    },
  });
}
