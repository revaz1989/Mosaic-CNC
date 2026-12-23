import { assertPermission } from "@/lib/permissions";
import { readWorkflow } from "@/lib/production/workflow";
import { Prisma } from "@/generated/prisma";
import { snapshotInfo } from "@/lib/studio/price";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { releaseJob, reserveJob } from "./reservations";
type Tx = Prisma.TransactionClient;
export async function latestQuote(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM "Quote" WHERE id = ${id} FOR UPDATE`;
  const q = await tx.quote.findUnique({ where: { id } });
  if (!q) throw new NotFoundError();
  if (
    await tx.quote.findUnique({
      where: { previousQuoteId: id },
      select: { id: true },
    })
  )
    throw new ConflictError();
  return q;
}
async function lockOrder(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${id} FOR UPDATE`;
  const order = await tx.order.findUnique({ where: { id } });
  if (!order || ["COMPLETED", "CANCELLED"].includes(order.status))
    throw new ValidationError();
  await tx.$queryRaw`SELECT id FROM "ProductionJob" WHERE "orderId"=${id} ORDER BY id FOR UPDATE`;
  const jobs = await tx.productionJob.findMany({
    where: { orderId: id },
    include: { stages: { orderBy: { sortOrder: "asc" } } },
  });
  if (
    jobs.length !== 1 ||
    readWorkflow(jobs[0].workflow).archivedAt ||
    ["COMPLETED", "CANCELLED"].includes(jobs[0].status)
  )
    throw new ConflictError();
  return { order, job: jobs[0] };
}
// The draft is created in this same transaction. Never mutate the signed-off geometry or price.
export async function linkRevision(
  tx: Tx,
  previousQuoteId: string,
  newId: string,
) {
  if (!previousQuoteId || previousQuoteId === newId)
    throw new ValidationError();
  const old = await latestQuote(tx, previousQuoteId);
  const draft = await tx.quote.findUniqueOrThrow({ where: { id: newId } });
  if (
    !snapshotInfo(old.calculationInput) ||
    !snapshotInfo(draft.calculationInput) ||
    draft.status !== "DRAFT" ||
    (old.customerId && old.customerId !== draft.customerId) ||
    old.currency !== draft.currency ||
    (!old.amendmentOrderId &&
      !["DRAFT", "SENT", "ACCEPTED"].includes(old.status))
  )
    throw new ValidationError();
  const orderId =
    old.status === "ACCEPTED"
      ? (
          await tx.order.findFirst({
            where: { quoteId: old.id },
            select: { id: true },
          })
        )?.id
      : old.amendmentOrderId;
  if (old.status === "ACCEPTED" && !orderId) throw new ConflictError();
  if (orderId) {
    if (!draft.createdById) throw new ConflictError();
    const author = await tx.user.findUniqueOrThrow({
      where: { id: draft.createdById },
      select: { role: true },
    });
    assertPermission(author.role, "JOBS_MANAGE");
    const { job, order } = await lockOrder(tx, orderId);
    if (order.customerId && order.customerId !== draft.customerId)
      throw new ConflictError();
    if (
      old.status === "ACCEPTED"
        ? job.pendingQuoteId || job.quoteId !== old.id
        : job.pendingQuoteId !== old.id
    )
      throw new ConflictError();
    await tx.productionJob.update({
      where: { id: job.id },
      data: { pendingQuoteId: newId, version: { increment: 1 } },
    });
  }
  await tx.quote.update({
    where: { id: newId },
    data: {
      previousQuoteId: old.id,
      revision: old.revision + 1,
      seriesId: old.seriesId ?? old.id,
      amendmentOrderId: orderId ?? null,
    },
  });
  await tx.auditLog.create({
    data: {
      action: "quote.revise",
      entityType: "Quote",
      entityId: newId,
      actorId: draft.createdById,
      metadata: { previousQuoteId, orderId: orderId ?? null },
    },
  });
}
export async function approveAmendment(
  tx: Tx,
  quote: Awaited<ReturnType<typeof latestQuote>>,
  actorId?: string,
) {
  const snapshot = snapshotInfo(quote.calculationInput);
  if (!quote.amendmentOrderId || !snapshot) throw new ValidationError();
  const { order, job } = await lockOrder(tx, quote.amendmentOrderId);
  if (
    job.pendingQuoteId !== quote.id ||
    job.quoteId !== order.quoteId ||
    (order.customerId && quote.customerId !== order.customerId)
  )
    throw new ConflictError();
  // Keep signed-off checklists and actual stock usage for previous revisions.
  await tx.auditLog.create({
    data: {
      entityId: job.id,
      entityType: "ProductionJob",
      actorId,
      action: "job.revision",
      metadata: JSON.parse(
        JSON.stringify({
          orderId: order.id,
          quoteId: job.quoteId,
          approvedQuoteId: quote.id,
          stages: job.stages,
          workflow: job.workflow,
          status: job.status,
          tileQuantity: job.tileQuantity,
          approvedAt: job.approvedAt,
        }),
      ),
    },
  });
  await releaseJob(tx, job.id);
  await tx.projectStage.updateMany({
    where: { jobId: job.id },
    data: {
      status: "PENDING",
      startedAt: null,
      completedAt: null,
      quantity: null,
      notes: null,
      version: { increment: 1 },
    },
  });
  await tx.productionJob.update({
    where: { id: job.id },
    data: {
      status: "PLANNED",
      patternId: snapshot.patternId,
      tileQuantity: snapshot.quantity,
      quoteId: quote.id,
      pendingQuoteId: null,
      approvedAt: new Date(),
      workflow: Prisma.DbNull,
      version: { increment: 1 },
    },
  });
  const updated = await tx.order.update({
    where: { id: order.id },
    data: { quoteId: quote.id, customerId: quote.customerId, status: "NEW" },
  });
  await reserveJob(tx, job.id, quote.id, true);
  return updated;
}
