import type { Prisma, UserRole } from "@/generated/prisma";
import { prisma } from "@/lib/db";
import { hasPermission } from "@/lib/permissions";
import { nextStep, readWorkflow } from "@/lib/production/workflow";
import { reservedForJob } from "./reservations";
import { getVatThresholdStatus } from "./finance.service";
import { AVAILABLE_STOCK, getStockSummary } from "./inventory.service";

const jobFields = {
  id: true,
  jobNumber: true,
  pendingQuoteId: true,
  status: true,
  order: { select: { orderNumber: true } },
  workflow: true,
  quoteId: true,
} satisfies Prisma.ProductionJobSelect;

async function productionWork() {
  // Fetch blockers separately so an older queue of routine work cannot bury them.
  const blocked = {
    OR: [{ status: "CUTTING_STOPPED" }, { pendingQuoteId: { not: null } }],
  } satisfies Prisma.ProductionJobWhereInput;
  const active = {
    status: { notIn: ["COMPLETED", "CANCELLED"] },
  } satisfies Prisma.ProductionJobWhereInput;
  const [stalled, next, count] = await Promise.all([
    prisma.productionJob.findMany({
      where: { ...active, ...blocked },
      orderBy: { updatedAt: "asc" },
      select: jobFields,
    }),
    prisma.productionJob.findMany({
      where: { ...active, NOT: blocked },
      orderBy: { updatedAt: "asc" },
      select: jobFields,
      take: 5,
    }),
    prisma.productionJob.count({ where: active }),
  ]);
  // Reuse the same reservation check as the workshop. Limit these checks to
  // the displayed queue and only steps where an allocation is required.
  const queue = await Promise.all(
    next.map(async (job) => {
      const flow = readWorkflow(job.workflow);
      const step = nextStep(job.status, flow);
      const shortage =
        !!job.quoteId &&
        (step === "prepare" || step === "cut") &&
        !(await reservedForJob(prisma, job.id, job.quoteId));
      return { ...job, step, shortage, cureUntil: flow.cureUntil } as const;
    }),
  );
  return { stalled, next: queue, count };
}

async function clientResponses() {
  const rows = await prisma.quote.findMany({
    where: { status: "SENT", clientReply: { not: null } },
    orderBy: { repliedAt: "asc" },
    select: {
      id: true,
      quoteNumber: true,
      clientReply: true,
      customer: { select: { displayName: true } },
    },
  });
  if (!rows.length) return [];
  const replaced = new Set(
    (
      await prisma.quote.findMany({
        where: { previousQuoteId: { in: rows.map((q) => q.id) } },
        select: { previousQuoteId: true },
      })
    ).map((q) => q.previousQuoteId),
  );
  return rows.filter((q) => !replaced.has(q.id));
}
async function salesWork(role: UserRole) {
  const [ready, count, replies] = await Promise.all([
    prisma.order.findMany({
      where: { status: "READY" },
      orderBy: { updatedAt: "asc" },
      select: {
        id: true,
        orderNumber: true,
        customer: { select: { displayName: true } },
      },
    }),
    prisma.order.count({
      where: { status: { in: ["NEW", "IN_PRODUCTION", "READY"] } },
    }),
    hasPermission(role, "QUOTES_CREATE") ? clientResponses() : [],
  ]);
  return { ready, count, replies };
}

async function stockWork() {
  const [summary, unavailable] = await Promise.all([
    getStockSummary(),
    prisma.material.findMany({
      where: { slabs: { none: AVAILABLE_STOCK } },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);
  return { ...summary, unavailable };
}

async function taxWork() {
  const [threshold, returns] = await Promise.all([
    getVatThresholdStatus(),
    prisma.taxReturn.findMany({
      where: { status: { not: "PAID" } },
      select: { id: true, type: true, period: true, dueDate: true },
      orderBy: { dueDate: "asc" },
      take: 6,
    }),
  ]);
  return { threshold, returns };
}

export async function getToday(role: UserRole) {
  // Gate before querying so restricted users never fetch another team's data.
  const [production, sales, stock, tax] = await Promise.all([
    hasPermission(role, "JOBS_VIEW") ? productionWork() : null,
    hasPermission(role, "QUOTES_VIEW") ? salesWork(role) : null,
    hasPermission(role, "SLABS_VIEW") ? stockWork() : null,
    hasPermission(role, "TAX_VIEW") ? taxWork() : null,
  ]);
  return { production, sales, stock, tax };
}
