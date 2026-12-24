import { latestAreaChange, confirmedRemnant } from "./remnant";
import { prisma } from "@/lib/db";
import {
  snapshotInfo,
  matchesStudioQuote,
  type Price,
} from "@/lib/studio/price";
import type { Design } from "@/lib/studio/model";
import { Decimal, area } from "@/lib/decimal";
import { nextJobNumber } from "@/lib/codes";
import {
  ForbiddenError,
  AppError,
  ConflictError,
  NotFoundError,
} from "@/lib/errors";
import { assertPermission } from "@/lib/permissions";
import {
  PROJECT_STAGE_KINDS,
  type CreateJobInput,
  type WorkflowCommand,
} from "@/lib/validation/production";
import {
  block,
  checkCommand,
  readWorkflow,
  linkable,
} from "@/lib/production/workflow";
import type {
  Prisma,
  ProjectStageKind,
  ProductionJob,
  Quote,
  User,
} from "@/generated/prisma";
import { nextStep } from "@/lib/production/workflow";
import type { Hold } from "@/lib/production/board";
import { tint } from "@/lib/stone-tint";
import {
  reserveJob,
  releaseJob,
  reservedForJob,
  planStock,
  stockNeeds,
} from "./reservations";

type Tx = Prisma.TransactionClient;
type Actor = Pick<User, "id" | "role">;

function hoursToMinutes(hours?: number) {
  return hours === undefined ? undefined : Math.round(hours * 60);
}

export async function seedProjectStages(tx: Tx, jobId: string) {
  await tx.projectStage.createMany({
    data: PROJECT_STAGE_KINDS.map((kind, sortOrder) => ({
      jobId,
      kind,
      sortOrder,
    })),
    skipDuplicates: true,
  });
}

function studioSnapshot(
  quote: Pick<Quote, "calculationInput" | "calculationOutput"> | null,
) {
  const studio = snapshotInfo(quote?.calculationInput);
  if (!studio || !quote) return null;
  const { design } = quote.calculationInput as unknown as { design: Design };
  const price = quote.calculationOutput as unknown as Price;
  return { studio, design, price };
}

export async function createProjectForOrder(
  tx: Tx,
  args: { orderId: string; quoteId?: string | null },
): Promise<{ id: string }> {
  const existing = await tx.productionJob.findFirst({
    where: { orderId: args.orderId },
    select: { id: true },
  });
  if (existing) return existing;
  const snapshot = args.quoteId
    ? studioSnapshot(
        await tx.quote.findUnique({
          where: { id: args.quoteId },
          select: { calculationInput: true, calculationOutput: true },
        }),
      )
    : null;
  const minutes =
    snapshot &&
    Math.ceil(
      snapshot.price.machineMinutes +
        snapshot.price.assemblyMinutes +
        snapshot.studio.config.setup,
    );
  const job = await tx.productionJob.create({
    data: {
      jobNumber: await nextJobNumber(tx),
      orderId: args.orderId,
      quoteId: args.quoteId ?? null,
      approvedAt: args.quoteId ? new Date() : null,
      tileQuantity: snapshot?.studio.quantity,
      patternId: snapshot?.studio.patternId,
      plannedDurationMinutes:
        minutes && Number.isSafeInteger(minutes) && minutes <= 2147483647
          ? minutes
          : null,
      status: "PLANNED",
    },
    select: { id: true },
  });
  await seedProjectStages(tx, job.id);
  return job;
}

// Standalone work may select a pattern, but cannot attach an arbitrary quote.
// The only entry point for quoted work is accepting the offer.
export async function createJob(input: CreateJobInput, actorId: string) {
  return prisma.$transaction(async (tx) => {
    if (input.patternId) await requireDesign(tx, input.patternId);
    const job = await tx.productionJob.create({
      data: {
        jobNumber: await nextJobNumber(tx),
        patternId: input.patternId,
        tileQuantity: input.tileQuantity,
        status: "PLANNED",
        plannedDurationMinutes: hoursToMinutes(input.plannedDurationHours),
        notes: input.notes ?? null,
      },
    });
    await seedProjectStages(tx, job.id);
    await tx.auditLog.create({
      data: {
        actorId,
        action: "job.create",
        entityType: "ProductionJob",
        entityId: job.id,
      },
    });
    return job;
  });
}

async function requireDesign(tx: Tx, id: string) {
  const pattern = await tx.pattern.findFirst({
    where: { id, isActive: true },
    select: { id: true },
  });
  if (!pattern) throw new NotFoundError();
}

// Batch material checks and project drawings. Do not ship quote financials, notes,
// contact information, or raw design JSON to the board.
export async function listJobs() {
  const jobs = await prisma.productionJob.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      stages: {
        orderBy: { sortOrder: "asc" },
        select: {
          kind: true,
          status: true,
          startedAt: true,
          completedAt: true,
        },
      },
      order: { select: { orderNumber: true, quoteId: true } },
      pattern: { select: { code: true, name: true, geometry: true } },
    },
  });
  const quoted = jobs.filter((j) => j.quoteId);
  const active = jobs
    .filter(
      (j) =>
        !j.pendingQuoteId &&
        ["PLANNED", "STOCK_CONFIRMED", "CUTTING", "CUTTING_STOPPED"].includes(
          j.status,
        ),
    )
    .map((j) => j.id);
  const [quotes, used, stock] = await Promise.all([
    prisma.quote.findMany({
      where: { id: { in: quoted.map((j) => j.quoteId!) } },
      select: {
        id: true,
        status: true,
        calculationInput: true,
        calculationOutput: true,
        quotedPrice: true,
        currency: true,
        productionCost: true,
        revision: true,
      },
    }),
    prisma.jobConsumption.findMany({
      where: { jobId: { in: active } },
      select: {
        jobId: true,
        createdAt: true,
        areaUsedM2: true,
        slab: { select: { materialId: true, slabCode: true } },
      },
    }),
    prisma.slab.findMany({
      where: {
        reservedJobId: { in: active },
        status: "RESERVED",
        remainingUsableAreaM2: { gt: 0 },
      },
      select: {
        slabCode: true,
        id: true,
        reservedJobId: true,
        materialId: true,
        remainingUsableAreaM2: true,
        widthMm: true,
        heightMm: true,
        thicknessMm: true,
      },
    }),
  ]);
  const byId = new Map(quotes.map((q) => [q.id, q]));
  return jobs.map((job) => {
    const flow = readWorkflow(job.workflow);
    const step = nextStep(job.status, flow);
    const quote = job.quoteId ? (byId.get(job.quoteId) ?? null) : null;
    const approved =
      validQuote(job, quote) &&
      (!job.order || job.order.quoteId === job.quoteId);
    const snap = approved ? studioSnapshot(quote) : null;
    const usage = used.filter(
      (c) =>
        c.jobId === job.id &&
        (!job.approvedAt || c.createdAt >= job.approvedAt),
    );
    const needsUsage =
      step === "first" &&
      job.status === "CUTTING" &&
      (!usage.length ||
        !!snap?.price.consumption.some(
          (m) => !usage.some((c) => c.slab.materialId === m.id),
        ));
    let hold: Hold | null = null;
    if (step !== "completed" && step !== "cancelled") {
      if (job.pendingQuoteId) hold = "approval";
      else if (!approved) hold = "mismatch";
      else if (!job.patternId && (step === "cut" || step === "resume"))
        hold = "design";
      else if (
        snap &&
        ["prepare", "cut", "resume"].includes(step) &&
        job.status !== "ASSEMBLY" &&
        (flow.cnc?.some(
          (f) =>
            !f.code ||
            (!stock.some(
              (s) => s.reservedJobId === job.id && s.slabCode === f.code,
            ) &&
              !usage.some((u) => u.slab.slabCode === f.code)),
        ) ||
          planStock(
            stockNeeds(snap.studio, snap.price, snap.design, usage).filter(
              (n) => !flow.cnc?.some((f) => f.materialId === n.id),
            ),
            stock
              .filter((s) => s.reservedJobId === job.id)
              .map((s) => ({
                id: s.id,
                materialId: s.materialId,
                area: Number(s.remainingUsableAreaM2),
                width: Number(s.widthMm),
                height: Number(s.heightMm),
                mm: Number(s.thicknessMm),
                held: true,
                offcut: false,
              })),
          ).missing.length)
      )
        hold = "stock";
      else if (step === "resume") hold = "paused";
    }
    const { drawing, linked, legacy } = projectArt(job, flow, snap);
    return {
      id: job.id,
      jobNumber: job.jobNumber,
      version: job.version,
      archived: !!flow.archivedAt,
      records: job.stages.map((r) => ({
        kind: r.kind,
        status: r.status,
        start: r.startedAt?.toISOString() ?? null,
        finish: r.completedAt?.toISOString() ?? null,
      })),
      order: job.order?.orderNumber ?? null,
      design: snap?.design.name ?? linked?.name ?? job.pattern?.name ?? null,
      code: snap?.design.code ?? linked?.code ?? job.pattern?.code ?? null,
      linkedVersion: linked?.version ?? null,
      designRequested: !!flow.designRequest,
      unassigned: linkable(job, quote) && !flow.linkedDesign,
      drawing,
      legacy,
      revision: quote?.revision ?? null,
      tiles: job.tileQuantity,
      minutes: job.plannedDurationMinutes,
      created: job.createdAt.toISOString(),
      step,
      until: flow.cureUntil ?? null,
      needsUsage,
      hold,
    } as const;
  });
}

function projectArt(
  job: Pick<ProductionJob, "patternId" | "quoteId"> & {
    pattern: { geometry: unknown } | null;
  },
  flow: ReturnType<typeof readWorkflow>,
  snap: ReturnType<typeof studioSnapshot>,
) {
  const geo = job.pattern?.geometry as {
    studio?: Design;
    svg?: string;
  } | null;
  const linked =
    flow.linkedDesign?.id === job.patternId && !snap
      ? flow.linkedDesign
      : undefined;
  const shape = snap?.design ?? linked ?? (!job.quoteId ? geo?.studio : null);
  const drawing =
    shape?.parts?.length && shape.box?.length === 4
      ? {
          box: shape.box.join(" "),
          size: snap
            ? [
                snap.design.width * snap.studio.config.scale,
                snap.design.height * snap.studio.config.scale,
                snap.studio.config.mm,
              ]
            : null,
          paths: shape.parts.map((p, i) => ({
            d: p.paths.join(" "),
            key: p.key,
            material: snap?.studio.materials[i] ?? null,
            count:
              Number.isSafeInteger(p.count) && p.count > 0 ? p.count : null,
            fill: snap
              ? tint(
                  snap.studio.materials[i] ?? "",
                  snap.price.details[i]?.color ?? "",
                  i,
                )
              : ["#637e77", "#b19773", "#d7d0c0"][i % 3],
          })),
        }
      : null;

  return {
    drawing,
    linked,
    legacy:
      linked?.svg ??
      (!job.quoteId && !drawing && typeof geo?.svg === "string"
        ? geo.svg
        : null),
  };
}

export async function dashboardArt(ids: string[]) {
  const jobs = await prisma.productionJob.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      workflow: true,
      patternId: true,
      tileQuantity: true,
      quoteId: true,
      pattern: { select: { geometry: true } },
      order: { select: { quoteId: true } },
    },
  });
  const quotes = await prisma.quote.findMany({
    where: { id: { in: jobs.flatMap((j) => (j.quoteId ? [j.quoteId] : [])) } },
    select: {
      id: true,
      calculationInput: true,
      calculationOutput: true,
      status: true,
      quotedPrice: true,
      currency: true,
      productionCost: true,
    },
  });
  const byId = new Map(quotes.map((q) => [q.id, q]));
  return new Map(
    jobs.map((j) => {
      const q = byId.get(j.quoteId ?? "") ?? null;
      const snap =
        validQuote(j, q) && (!j.order || j.order.quoteId === j.quoteId)
          ? studioSnapshot(q)
          : null;
      const { drawing, legacy } = projectArt(j, readWorkflow(j.workflow), snap);
      return [j.id, { drawing, legacy }] as const;
    }),
  );
}
function validQuote(
  job: Pick<ProductionJob, "quoteId" | "patternId" | "tileQuantity">,
  quote: Pick<
    Quote,
    | "calculationInput"
    | "calculationOutput"
    | "status"
    | "quotedPrice"
    | "currency"
    | "productionCost"
  > | null,
) {
  if (!job.quoteId) return true;
  if (!quote || quote.status !== "ACCEPTED" || !matchesStudioQuote(quote))
    return false;
  const snapshot = studioSnapshot(quote);
  if (!snapshot) return true;
  const { studio, design, price } = snapshot;
  return (
    studio.quantity === job.tileQuantity &&
    studio.patternId === job.patternId &&
    design?.id === job.patternId &&
    design?.version === studio.version &&
    design.parts?.length > 0 &&
    price.details?.length === design.parts.length &&
    price.details.every(
      (part, i) =>
        part.id === studio.config.items[i]?.id &&
        part.key === design.parts[i].key,
    ) &&
    price.consumption?.length > 0
  );
}

export async function getJob(id: string) {
  const job = await prisma.productionJob.findUnique({
    where: { id },
    include: {
      order: { select: { orderNumber: true, status: true, quoteId: true } },
      consumptions: {
        orderBy: { createdAt: "desc" },
        include: {
          slab: {
            select: {
              slabCode: true,
              materialId: true,
              material: { select: { name: true } },
            },
          },
        },
      },
      stages: { orderBy: { sortOrder: "asc" } },
      pattern: {
        select: {
          id: true,
          version: true,
          code: true,
          name: true,
          geometry: true,
          pieceCount: true,
        },
      },
    },
  });
  if (!job) return null;
  const quote = job.quoteId
    ? await prisma.quote.findUnique({ where: { id: job.quoteId } })
    : null;
  const approved =
    validQuote(job, quote) && (!job.order || job.order.quoteId === job.quoteId);
  const snapshot = approved ? studioSnapshot(quote) : null;
  const checkStock =
    snapshot &&
    job.quoteId &&
    ["PLANNED", "STOCK_CONFIRMED", "CUTTING", "CUTTING_STOPPED"].includes(
      job.status,
    );
  const [stockReady, reserved] = await Promise.all([
    checkStock && job.quoteId
      ? reservedForJob(prisma, job.id, job.quoteId)
      : true,
    prisma.slab.findMany({
      where: { reservedJobId: id },
      orderBy: { slabCode: "asc" },
      select: {
        slabCode: true,
        materialId: true,
        location: true,
        thicknessMm: true,
        remainingUsableAreaM2: true,
        material: { select: { name: true } },
      },
    }),
  ]);
  return { ...job, quote, approved, snapshot, stockReady, reserved };
}

async function consume(
  tx: Tx,
  job: ProductionJob,
  actorId: string,
  input: Extract<WorkflowCommand, { action: "consume" }>,
  snapshot: ReturnType<typeof studioSnapshot>,
) {
  const slab = await tx.slab.findFirst({
    where: {
      OR: [{ barcodeValue: input.slabCode }, { slabCode: input.slabCode }],
    },
    include: { movements: latestAreaChange },
  });
  if (!slab) throw new NotFoundError("inventory.scanNotFound");
  if (snapshot) {
    if (
      slab.status !== "RESERVED" ||
      slab.reservedJobId !== job.id ||
      !snapshot.price.consumption.some((s) => s.id === slab.materialId)
    )
      block("material");
  } else if (
    slab.reservedJobId !== null ||
    !["IN_STOCK", "PARTLY_USED"].includes(slab.status)
  ) {
    block("material");
  }
  const remaining = new Decimal(slab.remainingUsableAreaM2.toString());
  const requested = area(input.areaUsedM2);
  if (!requested.gt(0) || requested.gt(remaining)) {
    throw new AppError("VALIDATION_ERROR", "errors.notEnoughArea", 422);
  }
  const left = remaining.minus(requested);
  const file = readWorkflow(job.workflow).cnc?.find(
    (f) => f.slabId === slab.id && f.quoteId === job.quoteId,
  );
  if (
    input.confirmLayout &&
    (!file ||
      (await tx.jobConsumption.findFirst({
        where: {
          jobId: job.id,
          slabId: slab.id,
          ...(job.approvedAt ? { createdAt: { gte: job.approvedAt } } : {}),
        },
      })))
  )
    throw new ConflictError();
  const geometry =
    input.confirmLayout && file && left.gt(0)
      ? confirmedRemnant(slab, file, left.toNumber())
      : undefined;
  const update = await tx.slab.updateMany({
    where: {
      id: slab.id,
      version: slab.version,
      reservedJobId: slab.reservedJobId,
      status: slab.status,
    },
    data: {
      remainingUsableAreaM2: left.toString(),
      status: left.isZero()
        ? "CONSUMED"
        : snapshot
          ? "RESERVED"
          : "PARTLY_USED",
      reservedJobId: left.isZero() ? null : slab.reservedJobId,
      version: { increment: 1 },
    },
  });
  if (!update.count) throw new ConflictError();
  await tx.stockMovement.create({
    data: {
      movementType: "CONSUMED_BY_JOB",
      ...(geometry ? { metadata: { remnant: geometry } } : {}),
      slabId: slab.id,
      jobId: job.id,
      actorId,
      areaBeforeM2: remaining.toString(),
      areaChangeM2: requested.negated().toString(),
      areaAfterM2: left.toString(),
      costImpact: requested
        .mul(slab.costPerM2.toString())
        .negated()
        .toDecimalPlaces(2)
        .toString(),
      reason: "Consumed by job " + job.jobNumber,
    },
  });
  await tx.jobConsumption.create({
    data: {
      jobId: job.id,
      slabId: slab.id,
      areaUsedM2: requested.toString(),
      notes: input.notes,
    },
  });
}

// Lock order then job, in the same sequence as customer amendments. No command can
// overlap an offer change, duplicate a scan, or commit half of a transition.
export async function runJobCommand(
  id: string,
  input: WorkflowCommand,
  actor: Actor,
) {
  assertPermission(actor.role, "JOBS_MANAGE");
  if (input.action === "consume") assertPermission(actor.role, "SLABS_CONSUME");
  return prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT o.id FROM "Order" o JOIN "ProductionJob" j ON j."orderId"=o.id WHERE j.id=${id} FOR UPDATE OF o`;
      const claim = await tx.productionJob.updateMany({
        where: {
          id,
          version: input.version,
          pendingQuoteId: null,
          status: { notIn: ["COMPLETED", "CANCELLED"] },
        },
        data: { version: { increment: 1 } },
      });
      if (!claim.count) throw new ConflictError();
      const job = await tx.productionJob.findUniqueOrThrow({
        where: { id },
        include: {
          order: { select: { status: true, quoteId: true } },
          stages: true,
        },
      });
      const flow = readWorkflow(job.workflow);
      if (flow.archivedAt) throw new ConflictError();
      const now = new Date();
      const stamp = now.toISOString();
      checkCommand(job, flow, input, actor.role === "ADMIN", now);
      const quote = job.quoteId
        ? await tx.quote.findUnique({ where: { id: job.quoteId } })
        : null;
      if (
        job.order &&
        (job.order.quoteId !== job.quoteId ||
          ["COMPLETED", "CANCELLED"].includes(job.order.status))
      )
        throw new ConflictError();
      if (input.action !== "cancel" && !validQuote(job, quote))
        block("mismatch");
      const snapshot = studioSnapshot(quote);
      if (job.stages.length < PROJECT_STAGE_KINDS.length)
        await seedProjectStages(tx, id);
      const data: Prisma.ProductionJobUncheckedUpdateInput = {};
      async function stage(
        kind: ProjectStageKind,
        status: "IN_PROGRESS" | "DONE" | "SKIPPED",
        quantity?: number,
      ) {
        const previous = job.stages.find((s) => s.kind === kind);
        // Preserve the dates and notes on work already completed in the legacy UI.
        if (previous?.status === "DONE") return;
        await tx.projectStage.update({
          where: { jobId_kind: { jobId: id, kind } },
          data: {
            status,
            quantity,
            startedAt:
              status === "SKIPPED" ? undefined : (previous?.startedAt ?? now),
            completedAt: status === "IN_PROGRESS" ? null : now,
            version: { increment: 1 },
          },
        });
      }
      let orderStatus: string | undefined;
      let shortage = false;
      switch (input.action) {
        case "reserve":
          if (!job.quoteId || !snapshot) block("mismatch");
          shortage = !(await reserveJob(tx, id, job.quoteId));
          break;
        case "prepare": {
          const inAssembly = job.status === "ASSEMBLY";
          if (
            snapshot &&
            job.quoteId &&
            !inAssembly &&
            !(await reserveJob(tx, id, job.quoteId))
          ) {
            // Keep available reservations even if the complete set isn't in stock.
            shortage = true;
            break;
          }
          data.tileQuantity = input.tileQuantity;
          data.plannedDurationMinutes = hoursToMinutes(
            input.plannedDurationHours,
          );
          flow.preparedAt = stamp;
          flow.preparedQuoteId = job.quoteId;
          flow.cam = input.cam;
          flow.templates = input.templates;
          flow.delivery = input.delivery === "on";
          flow.installation = input.installation === "on";
          await stage("TEMPLATES", "DONE", input.templates);
          await stage("MATERIALS", "DONE");
          await stage("SIZE_DXF_ADJUST", "DONE");
          if (inAssembly) {
            await stage("CUTTING", "DONE");
            await stage("ASSEMBLY", "IN_PROGRESS");
          } else if (
            job.status === "CUTTING" ||
            job.status === "CUTTING_STOPPED"
          ) {
            await stage("CUTTING", "IN_PROGRESS");
          } else data.status = "STOCK_CONFIRMED";
          orderStatus = "IN_PRODUCTION";
          break;
        }
        case "cut":
        case "resume":
          if (
            snapshot &&
            job.quoteId &&
            !(await reservedForJob(tx, id, job.quoteId))
          )
            block("shortage");
          data.status = "CUTTING";
          await stage("CUTTING", "IN_PROGRESS");
          orderStatus = "IN_PRODUCTION";
          break;
        case "pause":
          data.status = "CUTTING_STOPPED";
          break;
        case "consume":
          await consume(tx, job, actor.id, input, snapshot);
          break;
        case "first": {
          if (job.status === "CUTTING") {
            const usage = await tx.jobConsumption.findMany({
              where: {
                jobId: id,
                createdAt: job.approvedAt ? { gte: job.approvedAt } : undefined,
              },
              select: { slab: { select: { materialId: true } } },
            });
            const used = new Set(usage.map((u) => u.slab.materialId));
            if (
              !used.size ||
              snapshot?.price.consumption.some((s) => !used.has(s.id))
            )
              block("usage");
          }
          flow.firstTileAt = stamp;
          break;
        }
        case "assemble":
          data.status = "ASSEMBLY";
          await stage("CUTTING", "DONE");
          await stage("ASSEMBLY", "IN_PROGRESS");
          await releaseJob(tx, id);
          break;
        case "cure":
          flow.cureHours = input.hours;
          flow.cureUntil = new Date(
            now.getTime() + input.hours * 3600000,
          ).toISOString();
          await stage("ASSEMBLY", "DONE");
          await stage(
            "GLUE_CURING",
            input.hours > 0 ? "IN_PROGRESS" : "SKIPPED",
          );
          break;
        case "pack":
          flow.accepted = input.accepted;
          flow.recuts = input.recuts;
          flow.packedAt = stamp;
          if (flow.cureHours) await stage("GLUE_CURING", "DONE");
          await stage("PACKAGING", "DONE", input.accepted);
          if (!flow.delivery) await stage("DELIVERY", "SKIPPED");
          if (!flow.installation) await stage("INSTALLATION", "SKIPPED");
          orderStatus = "READY";
          break;
        case "deliver":
          flow.deliveredAt = stamp;
          await stage("DELIVERY", "DONE");
          break;
        case "install":
          flow.installedAt = stamp;
          await stage("INSTALLATION", "DONE");
          break;
        case "handover":
          data.status = "COMPLETED";
          orderStatus = "COMPLETED";
          await releaseJob(tx, id);
          break;
        case "cancel":
          data.status = "CANCELLED";
          orderStatus = "CANCELLED";
          flow.cancellation = input.reason;
          await releaseJob(tx, id);
          break;
      }
      if (
        orderStatus &&
        job.order &&
        job.orderId &&
        job.order.status !== orderStatus
      ) {
        // A migrated job may already have an order marked ready. Never move it backwards.
        if (
          !(job.order.status === "READY" && orderStatus === "IN_PRODUCTION")
        ) {
          const changed = await tx.order.updateMany({
            where: {
              id: job.orderId,
              status: job.order.status,
              quoteId: job.quoteId,
            },
            data: { status: orderStatus },
          });
          if (!changed.count) throw new ConflictError();
        }
      }
      if (
        !shortage &&
        input.action !== "reserve" &&
        input.action !== "consume"
      ) {
        await tx.productionJob.update({
          where: { id },
          data: { ...data, workflow: flow },
        });
      }
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          entityType: "ProductionJob",
          entityId: id,
          action: "production." + (shortage ? "shortage" : input.action),
          metadata: { ...input, quoteId: job.quoteId, orderId: job.orderId },
        },
      });
      return { orderId: job.orderId, shortage };
    },
    { timeout: 15000 },
  );
}

export async function setProjectArchived(
  id: string,
  version: number,
  archived: boolean,
  actor: Actor,
) {
  assertPermission(actor.role, "JOBS_MANAGE");
  await prisma.$transaction(async (tx) => {
    const job = await tx.productionJob.findUniqueOrThrow({
      where: { id },
      select: { workflow: true, version: true, jobNumber: true },
    });
    if (
      job.version !== version ||
      !!readWorkflow(job.workflow).archivedAt === archived
    )
      throw new ConflictError();
    const workflow = { ...(job.workflow as Prisma.JsonObject) };
    if (archived) workflow.archivedAt = new Date().toISOString();
    else delete workflow.archivedAt;
    const result = await tx.productionJob.updateMany({
      where: { id, version },
      data: { workflow, version: { increment: 1 } },
    });
    if (result.count !== 1) throw new ConflictError();
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        entityId: id,
        entityType: "ProductionJob",
        action: archived ? "production.archive" : "production.restore",
        metadata: { jobNumber: job.jobNumber, version },
      },
    });
  });
}

export async function bindCncSlab(
  id: string,
  version: number,
  index: number,
  code: string,
  actor: Actor,
) {
  assertPermission(actor.role, "JOBS_MANAGE");
  await prisma.$transaction(async (tx) => {
    const job = await tx.productionJob.findUniqueOrThrow({ where: { id } });
    const flow = readWorkflow(job.workflow);
    const file = flow.cnc?.[index];
    if (
      job.version !== version ||
      job.status !== "PLANNED" ||
      job.pendingQuoteId ||
      !job.quoteId ||
      flow.archivedAt ||
      !file ||
      file.quoteId !== job.quoteId ||
      file.code ||
      flow.cnc?.some((f) => f.code === code)
    )
      throw new ConflictError();
    const slab = await tx.slab.findFirst({
      where: {
        slabCode: code,
        materialId: file.materialId,
        thicknessMm: file.mm,
        widthMm: { gte: file.width },
        heightMm: { gte: file.height },
        remainingUsableAreaM2: {
          gte: Math.floor((file.width * file.height) / 100) / 10000,
        },
        reservedJobId: null,
        status: { in: ["IN_STOCK", "PARTLY_USED"] },
      },
    });
    if (
      !slab ||
      Number(slab.remainingUsableAreaM2) + 0.00005 <
        (file.width * file.height) / 1e6
    )
      throw new ConflictError();
    file.code = code;
    file.slabId = slab.id;
    file.area = Number(slab.remainingUsableAreaM2);
    const updated = await tx.productionJob.updateMany({
      where: { id, version },
      data: { workflow: flow, version: { increment: 1 } },
    });
    if (updated.count !== 1) throw new ConflictError();
    await reserveJob(tx, id, job.quoteId);
    if (
      !(await tx.slab.findFirst({
        where: { id: slab.id, status: "RESERVED", reservedJobId: id },
      }))
    )
      throw new ConflictError();
    await tx.auditLog.create({
      data: {
        entityType: "ProductionJob",
        entityId: id,
        actorId: actor.id,
        action: "production.bindCncSlab",
        metadata: { quoteId: job.quoteId, index, code },
      },
    });
  });
}

export async function deleteTestProject(
  id: string,
  version: number,
  confirmation: string,
  actor: Actor,
) {
  if (actor.role !== "ADMIN") throw new ForbiddenError();
  return prisma.$transaction(
    async (tx) => {
      const j = await tx.productionJob.findUniqueOrThrow({
        where: { id },
        select: {
          version: true,
          workflow: true,
          jobNumber: true,
          orderId: true,
          quoteId: true,
          pendingQuoteId: true,
        },
      });
      if (
        !readWorkflow(j.workflow).archivedAt ||
        version !== j.version ||
        confirmation !== j.jobNumber ||
        !confirmation
      )
        throw new ConflictError();
      const refs = [id, j.orderId, j.quoteId, j.pendingQuoteId].filter(
        (v): v is string => !!v,
      );
      if (
        j.pendingQuoteId ||
        (await tx.slab.findFirst({
          where: { reservedJobId: id },
          select: { id: true },
        })) ||
        (await tx.stockMovement.findFirst({
          where: { jobId: id },
          select: { id: true },
        })) ||
        (await tx.jobConsumption.findFirst({
          where: { jobId: id },
          select: { id: true },
        })) ||
        (j.orderId &&
          (await tx.revenueEntry.findFirst({
            where: { orderId: j.orderId },
            select: { id: true },
          }))) ||
        (await tx.journalEntry.findFirst({
          where: { sourceId: { in: refs } },
          select: { id: true },
        }))
      )
        return false;
      const result = await tx.productionJob.deleteMany({
        where: { id, version, consumptions: { none: {} } },
      });
      if (result.count !== 1) throw new ConflictError();
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          entityId: id,
          entityType: "ProductionJob",
          action: "production.deleteTestProject",
          metadata: { jobNumber: j.jobNumber, orderId: j.orderId, version },
        },
      });
      return true;
    },
    { isolationLevel: "Serializable" },
  );
}
