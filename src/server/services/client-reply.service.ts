import { prisma } from "@/lib/db";
import { ConflictError, ForbiddenError, ValidationError } from "@/lib/errors";
import { responseSchema } from "@/lib/client-reply";
import { latestQuote } from "./revisions";
import type { User } from "@/generated/prisma";

export async function recordClientReply(
  user: Pick<User, "id" | "role" | "customerId">,
  input: unknown,
) {
  const { customerId } = user;
  if (user.role !== "CLIENT" || !customerId) throw new ForbiddenError();
  const parsed = responseSchema.safeParse(input);
  if (!parsed.success) throw new ValidationError();
  const { id, reply, note } = parsed.data;
  return prisma.$transaction(async (tx) => {
    // Fail closed before locking another customer's quote. Approval and revisions take the same lock.
    const owned = await tx.quote.findFirst({
      where: {
        id,
        customerId,
        status: "SENT",
        customer: {
          portalUsers: {
            some: {
              id: user.id,
              isActive: true,
              role: "CLIENT",
              mustChangePassword: false,
            },
          },
        },
      },
      select: { id: true },
    });
    if (!owned) throw new ForbiddenError();
    const quote = await latestQuote(tx, id);
    if (
      quote.customerId !== customerId ||
      quote.status !== "SENT" ||
      quote.clientReply
    )
      throw new ConflictError();
    if (
      quote.amendmentOrderId &&
      !(await tx.order.findFirst({
        where: {
          id: quote.amendmentOrderId,
          status: { notIn: ["CANCELLED", "COMPLETED"] },
          jobs: {
            some: {
              pendingQuoteId: id,
              status: { notIn: ["COMPLETED", "CANCELLED"] },
            },
          },
        },
        select: { id: true },
      }))
    )
      throw new ConflictError();
    await tx.quote.update({
      where: { id },
      data: {
        clientReply: reply,
        clientNote: note || null,
        repliedAt: new Date(),
        repliedById: user.id,
      },
      select: { id: true },
    });
    await tx.auditLog.create({
      data: {
        actorId: user.id,
        entityType: "Quote",
        entityId: id,
        action: "quote.clientReply",
        metadata: { reply, revision: quote.revision },
      },
    });
  });
}
