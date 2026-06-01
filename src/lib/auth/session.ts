import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import type { Session, User } from "@/generated/prisma";

function ttlDays(): number {
  const parsed = Number(process.env.SESSION_TTL_DAYS ?? "14");
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 14;
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

/** Only the SHA-256 hash of the token is ever stored in the database. */
export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export interface SessionContext {
  ipAddress?: string | null;
  userAgent?: string | null;
}

export async function createSession(
  userId: string,
  ctx: SessionContext = {},
): Promise<{ token: string; expiresAt: Date }> {
  const token = generateSessionToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + ttlDays() * 24 * 60 * 60 * 1000);

  await prisma.session.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
      ipAddress: ctx.ipAddress ?? null,
      userAgent: ctx.userAgent ?? null,
    },
  });

  return { token, expiresAt };
}

export type ValidatedSession = Session & { user: User };

export async function validateSessionToken(
  token: string,
): Promise<ValidatedSession | null> {
  const tokenHash = hashToken(token);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!session) return null;

  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.session
      .delete({ where: { id: session.id } })
      .catch(() => undefined);
    return null;
  }

  // Best-effort sliding "last seen" update (throttled to once per hour).
  const hourAgo = Date.now() - 60 * 60 * 1000;
  if (session.lastSeenAt.getTime() < hourAgo) {
    await prisma.session
      .update({ where: { id: session.id }, data: { lastSeenAt: new Date() } })
      .catch(() => undefined);
  }

  return session;
}

export async function invalidateSessionToken(token: string): Promise<void> {
  const tokenHash = hashToken(token);
  await prisma.session.deleteMany({ where: { tokenHash } });
}

export async function invalidateAllUserSessions(userId: string): Promise<void> {
  await prisma.session.deleteMany({ where: { userId } });
}

export async function invalidateOtherUserSessions(
  userId: string,
  currentToken: string,
): Promise<void> {
  await prisma.session.deleteMany({
    where: {
      userId,
      tokenHash: { not: hashToken(currentToken) },
    },
  });
}
