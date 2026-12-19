import { z } from "zod";
import { prisma } from "@/lib/db";
import type { User, Prisma } from "@/generated/prisma";
import { ConflictError, ForbiddenError, ValidationError } from "@/lib/errors";
import { assertPermission } from "@/lib/permissions";
import {
  linkable,
  readWorkflow,
  referenceDrawing,
  type ReferenceDrawing,
} from "@/lib/production/workflow";
import { builtInId, type Design } from "@/lib/studio/model";
import { designs, ensureReferencePattern } from "./studio.service";

const identity = {
  jobId: z.string().min(1).max(128),
  version: z.number().int().positive(),
  patternId: z.string().min(1).max(128),
  patternVersion: z.number().int().positive(),
};
const command = z.discriminatedUnion("action", [
  z.strictObject({ ...identity, action: z.literal("request") }),
  z.strictObject({ ...identity, action: z.literal("reject") }),
  z.strictObject({
    ...identity,
    action: z.literal("approve"),
    confirmed: z.literal(true),
  }),
]);
export type DesignCommand = z.infer<typeof command>;

// Store the reviewed paths, never catalog rates, material selections or source files.
export function projectDrawing(d: Design): ReferenceDrawing | null {
  const { id, code, name, version } = d;
  const shape = referenceDrawing.safeParse({
    id,
    code,
    name,
    version,
    box: d.box,
    parts: d.parts,
  });
  if (
    shape.success &&
    shape.data.parts.length &&
    shape.data.parts.every((p) => p.paths.some((path) => path.trim()))
  )
    return shape.data;
  if (typeof d.legacyImage === "string" && d.legacyImage.trim())
    return { id, code, name, version, parts: [], svg: d.legacyImage };
  return null;
}
export async function drawingOptions(
  ids?: string[],
  db: Pick<Prisma.TransactionClient, "pattern"> = prisma,
) {
  const options = (await designs(ids, db))
    .map(projectDrawing)
    .filter((d): d is ReferenceDrawing => !!d);
  if (options.some((d) => d.id === builtInId)) {
    const saved = await db.pattern.findUnique({
      where: { id: builtInId },
      select: { isActive: true },
    });
    if (saved && !saved.isActive)
      return options.filter((d) => d.id !== builtInId);
  }
  return options;
}

export async function changeDesignLink(
  raw: unknown,
  actor: Pick<User, "role" | "id">,
) {
  assertPermission(actor.role, "JOBS_MANAGE");
  const parsed = command.safeParse(raw);
  if (!parsed.success) throw new ValidationError();
  const { jobId, version, patternId, patternVersion, action } = parsed.data;
  if (action !== "request" && actor.role !== "ADMIN")
    throw new ForbiddenError();
  return prisma.$transaction(
    async (tx) => {
      const job = await tx.productionJob.findUnique({
        where: { id: jobId },
        select: {
          patternId: true,
          pendingQuoteId: true,
          quoteId: true,
          version: true,
          workflow: true,
          order: { select: { quoteId: true } },
        },
      });
      if (!job || job.version !== version) throw new ConflictError();
      const quote = job.quoteId
        ? await tx.quote.findUnique({
            where: { id: job.quoteId },
            select: { calculationInput: true },
          })
        : null;
      const { designRequest: request, linkedDesign } = readWorkflow(
        job.workflow,
      );
      if (!linkable(job, quote) || linkedDesign) throw new ConflictError();
      if (
        request &&
        (request.id !== patternId ||
          request.version !== patternVersion ||
          action === "request")
      )
        throw new ConflictError();
      if (!request && action === "reject") throw new ConflictError();
      const workflow = { ...(job.workflow as Prisma.JsonObject | null) };
      const audit = { by: actor.id, at: new Date().toISOString() };
      if (action === "reject") {
        delete workflow.designRequest;
      } else {
        const [drawing] = await drawingOptions([patternId], tx);
        if (
          !drawing ||
          drawing.id !== patternId ||
          drawing.version !== patternVersion
        )
          throw new ConflictError();
        if (action === "request") {
          workflow.designRequest = {
            ...audit,
            id: patternId,
            version: patternVersion,
            name: drawing.name,
            code: drawing.code,
          };
        } else {
          if (patternId === builtInId) await ensureReferencePattern(tx);
          delete workflow.designRequest;
          workflow.linkedDesign = { ...drawing, ...audit };
        }
      }
      const changed = await tx.productionJob.updateMany({
        where: {
          id: jobId,
          version,
          patternId: null,
          pendingQuoteId: null,
          quoteId: job.quoteId,
        },
        data: {
          workflow,
          version: { increment: 1 },
          ...(action === "approve" ? { patternId } : {}),
        },
      });
      if (changed.count !== 1) throw new ConflictError();
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          entityType: "ProductionJob",
          entityId: jobId,
          action: "production.design." + action,
          metadata: {
            patternId,
            patternVersion,
            version,
            requestedBy: request?.by ?? null,
            quoteId: job.quoteId,
          },
        },
      });
    },
    { isolationLevel: "Serializable", timeout: 15000 },
  );
}
