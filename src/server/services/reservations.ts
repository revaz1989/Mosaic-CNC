import { latestAreaChange } from "./remnant";
import { approvedFiles } from "./cnc";
import { readWorkflow } from "@/lib/production/workflow";
import { AppError } from "@/lib/errors";
import type { Prisma } from "@/generated/prisma";
import { ConflictError } from "@/lib/errors";
import { snapshotInfo, type Price } from "@/lib/studio/price";
import type { Design } from "@/lib/studio/model";

type Tx = Prisma.TransactionClient;
type Need = {
  id: string;
  required: number;
  mm: number;
  remnant: boolean;
  parts: [number, number][];
};
type Stock = {
  id: string;
  materialId: string;
  area: number;
  mm: number;
  width: number;
  height: number;
  offcut: boolean;
  held: boolean;
};
// Whole slabs are exclusive to a job. Area is tracked in database units (0.0001 m²).
// Physical nesting, veining, damage and kerf must still be verified at CAM review.
export function planStock(needs: Need[], stock: Stock[]) {
  const selected: string[] = [];
  const missing: string[] = [];
  for (const need of needs) {
    let remaining = Math.ceil(need.required * 10000 - 1e-8);
    const candidates = stock.filter(
      (s) =>
        s.materialId === need.id &&
        s.mm === need.mm &&
        s.area > 0 &&
        (need.remnant || !s.offcut || s.held) &&
        need.parts.every(
          ([w, h]) =>
            (w <= s.width && h <= s.height) || (w <= s.height && h <= s.width),
        ),
    );
    while (remaining > 0 && candidates.length) {
      // Use current allocations first. Then prefer the smallest sufficient slab or largest partial.
      const score = (s: Stock) => {
        const n = Math.round(s.area * 10000);
        return n >= remaining ? n : -n + 1e15;
      };
      candidates.sort(
        (a, b) =>
          Number(b.held) - Number(a.held) ||
          score(a) - score(b) ||
          a.id.localeCompare(b.id),
      );
      const next = candidates.shift()!;
      remaining -= Math.round(next.area * 10000);
      if (!next.held) selected.push(next.id);
    }
    if (remaining > 0) missing.push(need.id);
  }
  return { selected, missing };
}
export function stockNeeds(
  snap: NonNullable<ReturnType<typeof snapshotInfo>>,
  result: Price,
  design: Design,
  used: { slab: { materialId: string }; areaUsedM2: { toString(): string } }[],
): Need[] {
  const c = snap.config;
  return result.consumption.map((line) => ({
    id: line.id,
    mm: c.mm,
    required: Math.max(
      0,
      line.required -
        used
          .filter((u) => u.slab.materialId === line.id)
          .reduce((s, u) => s + Number(u.areaUsedM2), 0),
    ),
    remnant: c.items.filter((v) => v.id === line.id).every((v) => v.remnant),
    parts: design.parts.flatMap((p, i) =>
      c.items[i]?.id === line.id && p.count === 1
        ? [[p.box[2] * c.scale, p.box[3] * c.scale] as [number, number]]
        : [],
    ),
  }));
}
async function allocation(
  tx: Tx,
  jobId: string,
  quoteId: string | null | undefined,
  write: boolean,
  approval = false,
) {
  if (!quoteId) return true;
  const quote = await tx.quote.findUnique({
    where: { id: quoteId },
    select: { calculationInput: true, calculationOutput: true },
  });
  if (!quote) return false;
  const snap = snapshotInfo(quote.calculationInput);
  if (!snap) return true;
  const result = quote.calculationOutput as unknown as Price;
  const design = (quote.calculationInput as unknown as { design: Design })
    .design;
  if (!result?.valid || !result.consumption?.length || !design?.parts)
    return false;
  const job = await tx.productionJob.findUnique({
    where: { id: jobId },
    select: {
      workflow: true,
      approvedAt: true,
      pendingQuoteId: true,
      quoteId: true,
      status: true,
    },
  });
  if (
    !job ||
    job.pendingQuoteId ||
    job.quoteId !== quoteId ||
    ["COMPLETED", "CANCELLED"].includes(job.status)
  )
    return false;
  const used = await tx.jobConsumption.findMany({
    where: {
      jobId,
      ...(job.approvedAt ? { createdAt: { gte: job.approvedAt } } : {}),
    },
    select: {
      areaUsedM2: true,
      slab: { select: { materialId: true, slabCode: true } },
    },
  });
  const c = snap.config;
  const needs = stockNeeds(snap, result, design, used);
  const rows = await tx.slab.findMany({
    where: {
      materialId: { in: needs.map((n) => n.id) },
      thicknessMm: c.mm,
      remainingUsableAreaM2: { gt: 0 },
      OR: [
        { status: "RESERVED", reservedJobId: jobId },
        ...(write
          ? [
              {
                status: {
                  in: ["IN_STOCK", "PARTLY_USED"] as (
                    | "IN_STOCK"
                    | "PARTLY_USED"
                  )[],
                },
                reservedJobId: null,
              },
            ]
          : []),
      ],
    },
    include: { movements: latestAreaChange },
    orderBy: { id: "asc" },
  });

  const flow = readWorkflow(job.workflow);
  const files =
    approval && c.nesting?.length
      ? approvedFiles(quoteId, design, c, snap.quantity, snap.materials, rows)
      : (flow.cnc ?? []);
  const nested = new Set(files.map((f) => f.materialId));
  const { selected, missing } = planStock(
    needs.filter((n) => !nested.has(n.id)),
    rows.map((s) => ({
      id: s.id,
      materialId: s.materialId,
      area: Number(s.remainingUsableAreaM2),
      mm: Number(s.thicknessMm),
      width: Number(s.widthMm),
      height: Number(s.heightMm),
      offcut: !!s.parentSlabId || s.remainingUsableAreaM2.lt(s.originalAreaM2),
      held: s.reservedJobId === jobId,
    })),
  );

  const codes = new Set<string>();
  for (const file of files) {
    if (file.quoteId !== quoteId) throw new ConflictError();
    if (!file.code) {
      missing.push(file.materialId);
      continue;
    }
    if (codes.has(file.code)) throw new ConflictError();
    codes.add(file.code);
    const slab = rows.find(
      (s) => s.slabCode === file.code && s.materialId === file.materialId,
    );
    const spent = used.some((u) => u.slab.slabCode === file.code);
    if (!approval && spent) continue;
    if (
      !slab ||
      (file.slabId && file.slabId !== slab.id) ||
      Number(slab.widthMm) < file.width ||
      Number(slab.heightMm) < file.height ||
      Number(slab.remainingUsableAreaM2) !== file.area
    ) {
      if (approval) throw new AppError("CONFLICT", "crm.nestingStock", 409);
      missing.push(file.materialId);
      continue;
    }
    if (approval) file.slabId = slab.id;
    if (!slab.reservedJobId) selected.push(slab.id);
  }
  if (approval && files.length)
    await tx.productionJob.update({
      where: { id: jobId },
      data: { workflow: { ...flow, cnc: files } },
    });
  if (write)
    for (const row of rows.filter((r) => selected.includes(r.id))) {
      const updated = await tx.slab.updateMany({
        where: {
          id: row.id,
          version: row.version,
          reservedJobId: null,
          status: { in: ["IN_STOCK", "PARTLY_USED"] },
        },
        data: {
          status: "RESERVED",
          reservedJobId: jobId,
          version: { increment: 1 },
        },
      });
      if (updated.count !== 1) throw new ConflictError();
      await tx.stockMovement.create({
        data: {
          movementType: "RESERVED",
          slabId: row.id,
          jobId,
          areaBeforeM2: row.remainingUsableAreaM2,
          areaAfterM2: row.remainingUsableAreaM2,
          areaChangeM2: 0,
          metadata: { quoteId },
        },
      });
    }
  return missing.length === 0;
}
export const reserveJob = (
  tx: Tx,
  jobId: string,
  quoteId?: string | null,
  approval = false,
) => allocation(tx, jobId, quoteId, true, approval);
export const reservedForJob = (
  tx: Tx,
  jobId: string,
  quoteId?: string | null,
) => allocation(tx, jobId, quoteId, false);
export async function releaseJob(tx: Tx, jobId: string) {
  const rows = await tx.slab.findMany({
    where: { reservedJobId: jobId },
    orderBy: { id: "asc" },
  });
  for (const row of rows) {
    const n = row.remainingUsableAreaM2;
    const result = await tx.slab.updateMany({
      where: { id: row.id, version: row.version, reservedJobId: jobId },
      data: {
        reservedJobId: null,
        status: n.lte(0)
          ? "CONSUMED"
          : n.lt(row.originalAreaM2)
            ? "PARTLY_USED"
            : "IN_STOCK",
        version: { increment: 1 },
      },
    });
    if (result.count !== 1) throw new ConflictError();
    await tx.stockMovement.create({
      data: {
        movementType: "UNRESERVED",
        slabId: row.id,
        jobId,
        areaBeforeM2: n,
        areaAfterM2: n,
        areaChangeM2: 0,
      },
    });
  }
}
