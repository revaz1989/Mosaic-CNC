import { gzipSync } from "node:zlib";
import { drawing, nest } from "@/lib/studio/nesting";
import { remnant } from "./remnant";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createJobSchema,
  workflowCommandSchema,
  type WorkflowCommand,
} from "@/lib/validation/production";
import {
  checkCommand,
  nextStep,
  type Workflow,
} from "@/lib/production/workflow";
import {
  bindCncSlab,
  deleteTestProject,
  setProjectArchived,
  runJobCommand,
} from "./production.service";

const db = vi.hoisted(() => ({
  $queryRaw: vi.fn(),
  productionJob: {
    deleteMany: vi.fn(),
    updateMany: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    update: vi.fn(),
  },
  projectStage: { createMany: vi.fn(), update: vi.fn() },
  slab: { findFirst: vi.fn(), updateMany: vi.fn() },
  jobConsumption: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn() },
  journalEntry: { findFirst: vi.fn() },
  revenueEntry: { findFirst: vi.fn() },
  stockMovement: { findFirst: vi.fn(), create: vi.fn() },
  order: { updateMany: vi.fn() },
  quote: { findUnique: vi.fn() },
  auditLog: { create: vi.fn() },
  reserve: vi.fn(),
  held: vi.fn(),
  release: vi.fn(),
}));
vi.mock("@/lib/db", () => ({
  prisma: { $transaction: (fn: (tx: typeof db) => unknown) => fn(db) },
}));
vi.mock("./reservations", () => ({
  reserveJob: db.reserve,
  reservedForJob: db.held,
  releaseJob: db.release,
}));

const actor = { role: "ADMIN", id: "admin" } as const;
const approved = {
  id: "job",
  jobNumber: "J",
  version: 1,
  status: "PLANNED",
  patternId: "p",
  tileQuantity: 5,
  quoteId: "q",
  pendingQuoteId: null,
  orderId: "o",
  order: { status: "NEW", quoteId: "q" },
  stages: [],
} as const;
const prepare = {
  action: "prepare",
  version: 1,
  stock: "on",
  verified: "on",
  templates: 2,
  cam: "file v1",
} as const;
const consume = {
  action: "consume",
  version: 1,
  areaUsedM2: 0.3,
  slabCode: "X",
} as const;
const pack = {
  action: "pack",
  version: 1,
  accepted: 5,
  recuts: 0,
  inspected: "on",
  packed: "on",
} as const;
const prepared = { preparedAt: "2026-01-01", preparedQuoteId: "q" };
const first = { ...prepared, firstTileAt: "2026-01-01" };
const oldDate = "2026-01-01T10:00:00.000Z";
const stock = {
  status: "RESERVED",
  reservedJobId: "job",
  materialId: "s",
  slabCode: "X",
  id: "slab",
  version: 3,
  remainingUsableAreaM2: 1,
  costPerM2: 15,
};
const now = new Date("2026-01-01T09:00:00.000Z");
const go = (input: WorkflowCommand) => runJobCommand("job", input, actor);

beforeEach(() => {
  vi.clearAllMocks();
  db.productionJob.updateMany.mockResolvedValue({ count: 1 });
  db.order.updateMany.mockResolvedValue({ count: 1 });
  db.productionJob.findUniqueOrThrow.mockResolvedValue(approved);
  db.quote.findUnique.mockResolvedValue({
    status: "ACCEPTED",
    quotedPrice: 100,
    productionCost: 80,
    currency: "GEL",
    calculationInput: {
      studio: {
        quantity: 5,
        version: 1,
        patternId: "p",
        vat: 18,
        config: { items: [{ id: "s" }] },
      },
      design: { id: "p", version: 1, parts: [{ key: "A" }] },
    },
    calculationOutput: {
      valid: true,
      quantity: 5,
      currency: "GEL",
      order: { cost: 80, sale: 118 },
      net: 100,
      vat: 18,
      details: [{ id: "s", key: "A" }],
      consumption: [{ id: "s", required: 1 }],
    },
  });
  db.reserve.mockResolvedValue(true);
  db.held.mockResolvedValue(true);
  db.slab.findFirst.mockResolvedValue(stock);
  db.slab.updateMany.mockResolvedValue({ count: 1 });
});

describe("production commands", () => {
  it("blocks manual linkage, status changes and unauthorized role access", async () => {
    expect(createJobSchema.safeParse({ quoteId: "q" }).success).toBe(false);
    expect(createJobSchema.safeParse({ orderId: "o" }).success).toBe(false);
    expect(
      workflowCommandSchema.safeParse({ ...prepare, status: "COMPLETED" })
        .success,
    ).toBe(false);
    expect(
      workflowCommandSchema.safeParse({ ...prepare, verified: undefined })
        .success,
    ).toBe(false);
    await expect(
      runJobCommand("job", prepare, { id: "s", role: "SHOP_SALES" }),
    ).rejects.toThrow("errors.forbidden");
    await expect(go({ ...prepare, patternId: "other" })).rejects.toThrow();
    await expect(go({ ...prepare, tileQuantity: 55 })).rejects.toThrow();
    expect(db.reserve).not.toHaveBeenCalled();
  });
  it("requires a current version and a clear revision hold before all writes", async () => {
    db.productionJob.updateMany.mockResolvedValue({ count: 0 });
    await expect(go(consume)).rejects.toThrow(
      "errors.recordChangedReloadRequired",
    );
    expect(db.productionJob.updateMany.mock.calls[0][0].where).toMatchObject({
      id: "job",
      version: 1,
      pendingQuoteId: null,
    });
    expect(db.slab.findFirst).not.toHaveBeenCalled();
    expect(() =>
      checkCommand(
        { ...approved, pendingQuoteId: "revision" },
        {},
        prepare,
        true,
        now,
      ),
    ).toThrow();
  });
  it("leaves partial reservations in place without approving shortages", async () => {
    db.reserve.mockResolvedValue(false);
    await expect(go(prepare)).resolves.toMatchObject({ shortage: true });
    expect(db.projectStage.update).not.toHaveBeenCalled();
    expect(db.productionJob.update).not.toHaveBeenCalled();
    expect(db.order.updateMany).not.toHaveBeenCalled();
  });
  it("synchronizes preparation and rechecks reservations before cutting", async () => {
    await go(prepare);
    expect(db.projectStage.update).toHaveBeenCalledTimes(3);
    expect(db.productionJob.update.mock.calls[0][0].data).toMatchObject({
      status: "STOCK_CONFIRMED",
      workflow: { cam: "file v1", templates: 2 },
    });
    expect(db.order.updateMany.mock.calls[0][0].data).toEqual({
      status: "IN_PRODUCTION",
    });
    db.productionJob.findUniqueOrThrow.mockResolvedValue({
      ...approved,
      status: "STOCK_CONFIRMED",
      workflow: prepared,
    });
    db.held.mockResolvedValue(false);
    await expect(go({ action: "cut", version: 1 })).rejects.toThrow();
    expect(db.productionJob.update).toHaveBeenCalledTimes(1);
  });
  it("restricts usage to current cutting and the correct job's own stone", async () => {
    await expect(go(consume)).rejects.toThrow();
    db.productionJob.findUniqueOrThrow.mockResolvedValue({
      ...approved,
      status: "CUTTING_STOPPED",
      workflow: prepared,
    });
    await expect(go(consume)).rejects.toThrow();
    db.productionJob.findUniqueOrThrow.mockResolvedValue({
      ...approved,
      status: "CUTTING",
      workflow: prepared,
    });
    db.slab.findFirst.mockResolvedValue({ ...stock, reservedJobId: "other" });
    await expect(go(consume)).rejects.toThrow();
    expect(db.slab.updateMany).not.toHaveBeenCalled();
    db.slab.findFirst.mockResolvedValue(stock);
    await go(consume);
    expect(db.slab.updateMany.mock.calls[0][0].data).toMatchObject({
      remainingUsableAreaM2: "0.7",
      status: "RESERVED",
      reservedJobId: "job",
    });
    expect(db.stockMovement.create.mock.calls[0][0].data).toMatchObject({
      areaChangeM2: "-0.3",
      jobId: "job",
      actorId: "admin",
    });
    expect(db.jobConsumption.create).toHaveBeenCalledTimes(1);
  });
  it("requires first tile approval and a recorded scan for every stone", async () => {
    db.productionJob.findUniqueOrThrow.mockResolvedValue({
      ...approved,
      status: "CUTTING",
      workflow: prepared,
    });
    await expect(go({ action: "assemble", version: 1 })).rejects.toThrow();
    db.jobConsumption.findMany.mockResolvedValue([]);
    await expect(
      go({ action: "first", checked: "on", version: 1 }),
    ).rejects.toThrow();
    db.jobConsumption.findMany.mockResolvedValue([
      { slab: { materialId: "s" } },
    ]);
    await go({ action: "first", checked: "on", version: 1 });
    db.productionJob.findUniqueOrThrow.mockResolvedValue({
      ...approved,
      status: "CUTTING",
      workflow: first,
    });
    await go({ action: "assemble", version: 1 });
    expect(db.release).toHaveBeenCalledWith(db, "job");
  });
  it("enforces curing even on direct submission and requires explicit zero-hour signoff", () => {
    const job = { ...approved, status: "ASSEMBLY" } as const;
    expect(
      workflowCommandSchema.safeParse({ version: 1, action: "cure", hours: 0 })
        .success,
    ).toBe(false);
    expect(
      workflowCommandSchema.safeParse({
        version: 1,
        action: "cure",
        hours: "",
        checked: "on",
      }).success,
    ).toBe(false);
    const flow = { ...first, cureUntil: oldDate };
    expect(() => checkCommand(job, flow, pack, true, now)).toThrow();
    expect(() =>
      checkCommand(
        job,
        flow,
        { ...pack, accepted: 4 },
        true,
        new Date(oldDate),
      ),
    ).toThrow();
    expect(() =>
      checkCommand(job, flow, pack, false, new Date(oldDate)),
    ).not.toThrow();
  });
  it("makes the order ready at packing and closes only after selected services", async () => {
    const flow: Workflow = {
      ...first,
      cureUntil: "2020-01-01",
      delivery: true,
      installation: true,
    };
    db.productionJob.findUniqueOrThrow.mockResolvedValue({
      ...approved,
      status: "ASSEMBLY",
      workflow: flow,
      order: { status: "IN_PRODUCTION", quoteId: "q" },
    });
    await go(pack);
    expect(db.order.updateMany.mock.calls[0][0].data).toEqual({
      status: "READY",
    });
    const packed = { ...flow, packedAt: oldDate };
    expect(nextStep("ASSEMBLY", packed)).toBe("deliver");
    expect(nextStep("ASSEMBLY", { ...packed, deliveredAt: oldDate })).toBe(
      "install",
    );
    expect(
      nextStep("ASSEMBLY", { ...packed, delivery: false, installation: false }),
    ).toBe("handover");
    db.productionJob.findUniqueOrThrow.mockResolvedValue({
      ...approved,
      status: "ASSEMBLY",
      order: { status: "READY", quoteId: "q" },
      workflow: { ...packed, installedAt: oldDate, deliveredAt: oldDate },
    });
    await go({ version: 1, action: "handover" });
    expect(db.order.updateMany.mock.calls[1][0].data).toEqual({
      status: "COMPLETED",
    });
    expect(db.release).toHaveBeenCalledWith(db, "job");
  });
  it("preserves an existing assembly job and allows only admin cancellation on linked work", async () => {
    db.productionJob.findUniqueOrThrow.mockResolvedValue({
      ...approved,
      status: "ASSEMBLY",
      stages: [{ kind: "CUTTING", status: "DONE" }],
    });
    await go(prepare);
    expect(
      db.projectStage.update.mock.calls.map((c) => c[0].where.jobId_kind.kind),
    ).not.toContain("CUTTING");
    expect(
      db.productionJob.update.mock.calls[0][0].data.status,
    ).toBeUndefined();
    const cancel = {
      action: "cancel",
      reason: "Client request",
      version: 1,
    } as const;
    await expect(
      runJobCommand("job", cancel, { role: "OPERATOR", id: "o" }),
    ).rejects.toThrow("errors.forbidden");
    await runJobCommand("job", cancel, { role: "ADMIN", id: "admin" });
    expect(db.release).toHaveBeenCalledWith(db, "job");
  });
});

it("keeps operators read-only", async () => {
  const op = { role: "OPERATOR", id: "o" } as const;
  for (const command of [prepare, consume])
    await expect(runJobCommand("job", command, op)).rejects.toThrow(
      "errors.forbidden",
    );
  for (const flag of [true, false])
    await expect(setProjectArchived("job", 1, flag, op)).rejects.toThrow(
      "errors.forbidden",
    );
  expect(db.productionJob.updateMany).not.toHaveBeenCalled();
});
it("archives and restores without losing history or changing stock", async () => {
  db.productionJob.findUniqueOrThrow.mockResolvedValue({
    ...approved,
    workflow: prepared,
  });
  await setProjectArchived("job", 1, true, actor);
  const workflow = db.productionJob.updateMany.mock.calls[0][0].data.workflow;
  expect(workflow).toEqual({ ...prepared, archivedAt: expect.any(String) });
  db.productionJob.findUniqueOrThrow.mockResolvedValue({
    ...approved,
    version: 2,
    workflow,
  });
  await expect(setProjectArchived("job", 1, false, actor)).rejects.toThrow();
  await setProjectArchived("job", 2, false, actor);
  expect(db.productionJob.updateMany.mock.calls[1][0].data.workflow).toEqual(
    prepared,
  );
  expect(db.auditLog.create).toHaveBeenCalledTimes(2);
  expect(db.release).not.toHaveBeenCalled();
  expect(db.order.updateMany).not.toHaveBeenCalled();
});

it("allows only administrators to bind an outstanding sheet and checks the reservation", async () => {
  const file = {
    code: null,
    materialId: "g",
    quoteId: "q",
    area: 0.01,
    width: 100,
    height: 100,
    mm: 5,
    pieces: 1,
    gzip: "payload",
    name: "Stone",
  };
  db.productionJob.findUniqueOrThrow.mockResolvedValue({
    ...approved,
    workflow: { cnc: [file] },
  });
  await expect(
    bindCncSlab("job", 1, 0, "B", { id: "o", role: "OPERATOR" }),
  ).rejects.toThrow("errors.forbidden");
  expect(db.productionJob.updateMany).not.toHaveBeenCalled();
  db.slab.findFirst.mockResolvedValue({ id: "slab", remainingUsableAreaM2: 2 });
  await bindCncSlab("job", 1, 0, "B", actor);
  expect(
    db.productionJob.updateMany.mock.calls[0][0].data.workflow.cnc[0],
  ).toMatchObject({ code: "B", slabId: "slab", gzip: "payload" });
  expect(db.reserve).toHaveBeenCalledWith(db, "job", "q");
  expect(db.auditLog.create).toHaveBeenCalledOnce();
});

it("persists observed CNC cuts in the same stock movement and invalidates an outdated map", async () => {
  const plan = nest(["M0,0L500,0L500,600L0,600Z"], 1, 1, 1000, 1000, 3, false);
  const file = {
    code: "X",
    materialId: "s",
    slabId: "slab",
    quoteId: "q",
    area: 1,
    width: 1000,
    height: 1000,
    mm: 5,
    pieces: 1,
    gzip: gzipSync(drawing(plan)).toString("base64"),
    name: "Stone",
  };
  db.productionJob.findUniqueOrThrow.mockResolvedValue({
    ...approved,
    status: "CUTTING",
    workflow: { ...prepared, cnc: [file] },
  });
  const slab = { ...stock, widthMm: 1000, heightMm: 1000 };
  db.slab.findFirst.mockResolvedValue(slab);
  await go({ ...consume, confirmLayout: "on" });
  const metadata = db.stockMovement.create.mock.calls[0][0].data.metadata;
  const updated = {
    ...slab,
    remainingUsableAreaM2: 0.7,
    movements: [{ id: "movement", metadata }],
  };
  expect(remnant(updated)?.holes).toEqual(plan.placed);
  expect(remnant({ ...updated, remainingUsableAreaM2: 0.6 })).toBeUndefined();
  expect(
    remnant({ ...updated, movements: [{ id: "later", metadata: null }] }),
  ).toBeUndefined();
});

describe("permanent test project deletion", () => {
  const job = {
    version: 1,
    jobNumber: "JOB-1",
    orderId: "order",
    workflow: { archivedAt: "2026-01-01" },
  };
  const remove = () => deleteTestProject("job", 1, "JOB-1", actor);
  beforeEach(() => {
    db.productionJob.findUniqueOrThrow.mockResolvedValue(job);
    db.productionJob.deleteMany.mockResolvedValue({ count: 1 });
    for (const table of [
      db.slab,
      db.stockMovement,
      db.jobConsumption,
      db.revenueEntry,
      db.journalEntry,
    ])
      table.findFirst.mockResolvedValue(null);
  });
  it("requires admin and an archived matching version and number", async () => {
    await expect(
      deleteTestProject("job", 1, "JOB-1", { id: "x", role: "OPERATOR" }),
    ).rejects.toThrow("errors.forbidden");
    await expect(deleteTestProject("job", 1, "wrong", actor)).rejects.toThrow();
    await expect(deleteTestProject("job", 2, "JOB-1", actor)).rejects.toThrow();
    db.productionJob.findUniqueOrThrow.mockResolvedValue({
      ...job,
      workflow: {},
    });
    await expect(remove()).rejects.toThrow();
    expect(db.productionJob.deleteMany).not.toHaveBeenCalled();
  });
  it.each([
    "slab",
    "stockMovement",
    "jobConsumption",
    "revenueEntry",
    "journalEntry",
  ] as const)("protects linked %s", async (k) => {
    db[k].findFirst.mockResolvedValue({ id: "linked" });
    expect(await remove()).toBe(false);
    expect(db.productionJob.deleteMany).not.toHaveBeenCalled();
  });
  it("deletes and audits eligible projects", async () => {
    expect(await remove()).toBe(true);
    expect(db.auditLog.create).toHaveBeenCalledOnce();
  });
});
