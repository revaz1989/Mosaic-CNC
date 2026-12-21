import { z } from "zod";
import { prisma } from "@/lib/db";
import type { User, Prisma } from "@/generated/prisma";
import { ConflictError, ForbiddenError, ValidationError } from "@/lib/errors";
import { assertPermission } from "@/lib/permissions";
import {
  allowsReferenceDesign,
  readWorkflow,
  referenceDrawing,
  type ReferenceDrawing,
} from "@/lib/production/workflow";
import { historyDrawing } from "@/lib/production/restore-design";
import { builtInId, type Design } from "@/lib/studio/model";
import { designs, ensureReferencePattern } from "./studio.service";

const jobIdentity = {
  jobId: z.string().min(1).max(128),
  version: z.number().int().positive(),
};
const identity = {
  ...jobIdentity,
  patternId: z.string().min(1).max(128),
  patternVersion: z.number().int().positive(),
};
const edit = {
  currentId: identity.patternId,
  currentVersion: identity.patternVersion,
  reason: z.string().trim().max(400).optional(),
  confirmed: z.literal(true),
};
const command = z.discriminatedUnion("action", [
  z.strictObject({
    ...identity,
    action: z.literal("restore"),
    sourceId: z.string().min(1).max(128),
    side: z.enum(["before", "after"]),
    confirmed: z.literal(true),
    reason: edit.reason,
  }),
  z.strictObject({ ...identity, ...edit, action: z.literal("replace") }),
  z.strictObject({ ...jobIdentity, ...edit, action: z.literal("unlink") }),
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
  const input = parsed.data;
  const { jobId, version, action } = input;
  const editing = input.action === "replace" || input.action === "unlink";
  const patternId =
    input.action === "unlink" ? input.currentId : input.patternId;
  const patternVersion =
    input.action === "unlink" ? input.currentVersion : input.patternVersion;
  if (action !== "request" && actor.role !== "ADMIN")
    throw new ForbiddenError();
  return prisma.$transaction(
    async (tx) => {
      const job = await tx.productionJob.findUnique({
        where: { id: jobId },
        select: {
          patternId: true,
          pattern: {
            select: { id: true, code: true, name: true, version: true },
          },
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
      const {
        designRequest: request,
        linkedDesign,
        archivedAt,
      } = readWorkflow(job.workflow);
      if (archivedAt || !allowsReferenceDesign(job, quote))
        throw new ConflictError();
      const current = linkedDesign ?? job.pattern;
      if (input.action === "restore") {
        if (
          request ||
          (current?.id ?? null) !== job.patternId ||
          (current?.id === patternId && current.version === patternVersion)
        )
          throw new ConflictError();
      } else if (editing) {
        if (
          request ||
          !current ||
          job.patternId !== input.currentId ||
          current.id !== input.currentId ||
          current.version !== input.currentVersion ||
          (input.action === "replace" &&
            patternId === current.id &&
            patternVersion === current.version)
        )
          throw new ConflictError();
      } else if (job.patternId || linkedDesign) throw new ConflictError();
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
      let reviewed: ReferenceDrawing | undefined;
      if (input.action === "restore") {
        // Read inside the job transaction: the browser supplies an event key, never geometry.
        const source = await tx.auditLog.findFirst({
          where: {
            id: input.sourceId,
            entityId: jobId,
            entityType: "ProductionJob",
          },
          select: { action: true, before: true, after: true, metadata: true },
        });
        if (!source) throw new ConflictError();
        const archived = historyDrawing(source, input.side, job.quoteId);
        const drawing =
          archived ??
          historyDrawing(
            source,
            input.side,
            job.quoteId,
            await drawingOptions([patternId], tx),
          );
        if (
          !drawing ||
          drawing.id !== patternId ||
          drawing.version !== patternVersion
        )
          throw new ConflictError();
        // Keep an archived catalog item archived. The FK must still exist.
        if (
          !(await tx.pattern.findUnique({
            where: { id: patternId },
            select: { id: true },
          }))
        )
          throw new ConflictError();
        reviewed = drawing;
        workflow.linkedDesign = { ...drawing, ...audit };
      } else if (action === "unlink") {
        delete workflow.linkedDesign;
      } else if (action === "reject") {
        delete workflow.designRequest;
      } else {
        const [drawing] = await drawingOptions([patternId], tx);
        if (
          !drawing ||
          drawing.id !== patternId ||
          drawing.version !== patternVersion
        )
          throw new ConflictError();
        reviewed = drawing;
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
      const setsDesign =
        action === "restore" || action === "approve" || action === "replace";
      let before: typeof current | ReferenceDrawing | undefined =
        (editing || action === "restore") && current ? current : undefined;
      if (before && !linkedDesign) {
        const [original] = await drawingOptions([before.id], tx);
        if (
          original &&
          original.id === before.id &&
          original.version === before.version
        )
          before = original;
      }
      const changed = await tx.productionJob.updateMany({
        where: {
          id: jobId,
          version,
          patternId: job.patternId,
          pendingQuoteId: null,
          quoteId: job.quoteId,
        },
        data: {
          workflow,
          version: { increment: 1 },
          ...(setsDesign
            ? { patternId }
            : action === "unlink"
              ? { patternId: null }
              : {}),
        },
      });
      if (changed.count !== 1) throw new ConflictError();
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          entityType: "ProductionJob",
          entityId: jobId,
          action: "production.design." + action,
          // Preserve both versions in the same transaction as the link, even after catalog edits.
          before: before ? { ...before } : undefined,
          after: setsDesign ? reviewed : undefined,
          metadata: {
            ...(input.action === "restore"
              ? { sourceId: input.sourceId, side: input.side }
              : {}),
            reason:
              editing || input.action === "restore"
                ? input.reason || null
                : null,
            designName:
              reviewed?.name ?? request?.name ?? current?.name ?? null,
            designCode:
              reviewed?.code ?? request?.code ?? current?.code ?? null,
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
