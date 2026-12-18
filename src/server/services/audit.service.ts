import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma";

export interface AuditEntry {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Prisma.InputJsonValue;
}

/**
 * Append an audit-log entry. Best-effort: auditing must never break the
 * business action that triggered it, so failures are swallowed.
 */
export async function recordAudit(entry: AuditEntry): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: entry.actorId ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        metadata: entry.metadata,
      },
    });
  } catch {
    // ignore — audit logging is non-critical
  }
}

export interface AuditListResult {
  rows: {
    id: string;
    action: string;
    entityType: string;
    entityId: string | null;
    actorId: string | null;
    actorEmail: string | null;
    metadata: unknown;
    createdAt: Date;
  }[];
  total: number;
  page: number;
  pageSize: number;
}

export async function listAuditLogs(
  page = 1,
  pageSize = 50,
  technicalOnly = false,
): Promise<AuditListResult> {
  const where = technicalOnly
    ? { entityType: { in: ["User", "Session", "System", "Settings"] } }
    : {};
  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.auditLog.count({ where }),
  ]);

  const actorIds = [
    ...new Set(logs.map((l) => l.actorId).filter(Boolean)),
  ] as string[];
  const actors =
    !technicalOnly && actorIds.length
      ? await prisma.user.findMany({
          where: { id: { in: actorIds } },
          select: { id: true, email: true },
        })
      : [];
  const emailById = new Map(actors.map((a) => [a.id, a.email]));

  return {
    rows: logs.map((l) => ({
      id: l.id,
      action: l.action,
      entityType: l.entityType,
      entityId: l.entityId,
      actorId: l.actorId,
      actorEmail: l.actorId ? (emailById.get(l.actorId) ?? null) : null,
      metadata: technicalOnly ? null : l.metadata,
      createdAt: l.createdAt,
    })),
    total,
    page,
    pageSize,
  };
}
