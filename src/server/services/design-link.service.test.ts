import { beforeEach, describe, expect, it, vi } from "vitest";
import { changeDesignLink, projectDrawing } from "./design-link.service";
import {
  checkCommand,
  linkable,
  readWorkflow,
} from "@/lib/production/workflow";
import { reference } from "@/lib/studio/model";

const db = vi.hoisted(() => ({
  productionJob: { findUnique: vi.fn(), updateMany: vi.fn() },
  quote: { findUnique: vi.fn() },
  auditLog: { create: vi.fn(), findFirst: vi.fn() },
  pattern: { findUnique: vi.fn() },
  designs: vi.fn(),
}));
vi.mock("@/lib/db", () => ({
  prisma: { $transaction: (fn: (tx: typeof db) => unknown) => fn(db) },
}));
vi.mock("./studio.service", () => ({
  designs: db.designs,
  ensureReferencePattern: vi.fn(),
}));

const admin = { role: "ADMIN", id: "a" } as const;
const operator = { role: "OPERATOR", id: "o" } as const;
const job = {
  patternId: null,
  quoteId: "q",
  order: { quoteId: "q" },
  pendingQuoteId: null,
  version: 4,
  workflow: { cam: "historic", templates: 2 },
};
const design = { ...reference(), id: "d", version: 3 };
const command = { jobId: "j", version: 4, patternId: "d", patternVersion: 3 };
const approve = { ...command, action: "approve", confirmed: true };
const request = { ...command, action: "request" };
const reject = { ...command, action: "reject" };
const update = db.productionJob.updateMany;

beforeEach(() => {
  vi.clearAllMocks();
  db.productionJob.findUnique.mockResolvedValue(job);
  db.quote.findUnique.mockResolvedValue({ calculationInput: {} });
  db.designs.mockResolvedValue([design]);
  update.mockResolvedValue({ count: 1 });
});

describe("manual design links", () => {
  it("holds the suggestion until the exact drawing is approved", async () => {
    await changeDesignLink(request, { ...operator, role: "ADMIN" });
    const pending = update.mock.calls[0][0].data;
    expect(pending.patternId).toBeUndefined();
    expect(pending.workflow.designRequest.by).toBe("o");
    expect(pending.workflow.linkedDesign).toBeUndefined();
    db.productionJob.findUnique.mockResolvedValue({
      ...job,
      workflow: pending.workflow,
      version: 5,
    });
    await expect(changeDesignLink(approve, admin)).rejects.toThrow();
    await expect(
      changeDesignLink({ ...approve, version: 5, patternId: "other" }, admin),
    ).rejects.toThrow();
    await changeDesignLink({ ...approve, version: 5 }, admin);
    const write = update.mock.calls[1][0];
    expect(write.where).toMatchObject({
      version: 5,
      patternId: null,
      pendingQuoteId: null,
    });
    expect(Object.keys(write.data).sort()).toEqual([
      "patternId",
      "version",
      "workflow",
    ]);
    const flow = readWorkflow(write.data.workflow);
    expect(flow).toMatchObject({
      ...job.workflow,
      linkedDesign: { id: "d", version: 3, by: "a" },
    });
    expect(flow.designRequest).toBeUndefined();
    expect(flow.linkedDesign?.parts[0].paths).toEqual(design.parts[0].paths);
    expect(flow.linkedDesign?.parts[0]).not.toHaveProperty("area");
    expect(db.auditLog.create).toHaveBeenLastCalledWith({
      data: expect.objectContaining({
        actorId: "a",
        action: "production.design.approve",
        metadata: expect.objectContaining({ requestedBy: "o" }),
      }),
    });
  });
  it("allows a direct admin link to a completed job with explicit consent", async () => {
    db.productionJob.findUnique.mockResolvedValue({
      ...job,
      status: "COMPLETED",
    });
    await expect(
      changeDesignLink({ ...approve, confirmed: false }, admin),
    ).rejects.toThrow();
    await changeDesignLink(approve, admin);
    expect(update).toHaveBeenCalledTimes(1);
  });
  it("keeps decisions admin-only and rejects extra fields", async () => {
    for (const cmd of [request, approve, reject])
      await expect(changeDesignLink(cmd, operator)).rejects.toThrow(
        "errors.forbidden",
      );
    for (const role of ["CLIENT", "SHOP_SALES", "IT"] as const)
      await expect(
        changeDesignLink(request, { id: "u", role }),
      ).rejects.toThrow("errors.forbidden");
    await expect(
      changeDesignLink({ ...approve, price: 1 }, admin),
    ).rejects.toThrow();
    expect(update).not.toHaveBeenCalled();
  });
  it("permits rejection even if the design was archived", async () => {
    await changeDesignLink(request, { ...operator, role: "ADMIN" });
    db.productionJob.findUnique.mockResolvedValue({
      ...job,
      workflow: update.mock.calls[0][0].data.workflow,
    });
    db.designs.mockResolvedValue([]);
    await expect(changeDesignLink(approve, admin)).rejects.toThrow();
    await changeDesignLink(reject, admin);
    expect(update.mock.calls[1][0].data).toEqual({
      version: { increment: 1 },
      workflow: job.workflow,
    });
  });
  it("rejects obsolete catalog versions and concurrent job edits", async () => {
    await expect(
      changeDesignLink({ ...approve, patternVersion: 2 }, admin),
    ).rejects.toThrow();
    expect(update).not.toHaveBeenCalled();
    update.mockResolvedValue({ count: 0 });
    await expect(changeDesignLink(approve, admin)).rejects.toThrow();
    expect(db.auditLog.create).not.toHaveBeenCalled();
  });
  it("never replaces an approved design, holds or mismatched orders", async () => {
    for (const patch of [
      { patternId: "old" },
      { pendingQuoteId: "new" },
      { order: { quoteId: "other" } },
    ]) {
      db.productionJob.findUnique.mockResolvedValue({ ...job, ...patch });
      await expect(changeDesignLink(approve, admin)).rejects.toThrow();
    }
    for (const calculationInput of [
      { studio: {} },
      { design: { parts: [{}] } },
      { svg: "old" },
    ])
      expect(linkable(job, { calculationInput })).toBe(false);
    expect(linkable(job, null)).toBe(false);
    expect(update).not.toHaveBeenCalled();
  });
  it("does not let a prepare command bypass approval", () => {
    expect(() =>
      checkCommand(
        { ...job, status: "PLANNED", orderId: "order", tileQuantity: 2 },
        {},
        {
          action: "prepare",
          version: 4,
          cam: "cam",
          verified: "on",
          stock: "on",
          templates: 1,
          patternId: "d",
        },
        false,
        new Date(),
      ),
    ).toThrow();
  });
  it("omits blank drawings and supports a legacy image", () => {
    expect(projectDrawing({ ...design, parts: [] })).toBeNull();
    expect(
      projectDrawing({ ...design, parts: [], legacyImage: "<svg/>" }),
    ).toMatchObject({ svg: "<svg/>", parts: [] });
  });
});

describe("admin corrections and history", () => {
  const old = {
    id: "previous",
    version: 7,
    code: "PD-77",
    name: "Old drawing",
    parts: [{ key: "A", count: 1, paths: ["M0 0L1 1"] }],
    box: [0, 0, 1, 1],
    by: "a",
    at: "2026-11-02",
  };
  const assigned = {
    ...job,
    patternId: old.id,
    workflow: { ...job.workflow, linkedDesign: old },
  };
  const unlink = {
    jobId: "j",
    version: 4,
    action: "unlink",
    currentId: old.id,
    currentVersion: 7,
    confirmed: true,
    reason: "  correction  ",
  };
  const replace = {
    ...unlink,
    action: "replace",
    patternId: "d",
    patternVersion: 3,
  };
  beforeEach(() => {
    db.productionJob.findUnique.mockResolvedValue(assigned);
  });

  it("writes the reviewed version and both sides of the change with actor and reason", async () => {
    await changeDesignLink(replace, admin);
    expect(update).toHaveBeenCalledWith({
      where: {
        id: "j",
        version: 4,
        patternId: old.id,
        pendingQuoteId: null,
        quoteId: "q",
      },
      data: {
        patternId: "d",
        version: { increment: 1 },
        workflow: {
          ...job.workflow,
          linkedDesign: expect.objectContaining({
            id: "d",
            version: 3,
            by: admin.id,
          }),
        },
      },
    });
    expect(db.auditLog.create.mock.calls[0][0].data).toMatchObject({
      action: "production.design.replace",
      actorId: admin.id,
      entityId: "j",
      before: old,
      after: { id: "d", version: 3 },
      metadata: { reason: "correction" },
    });
  });
  it("removes only the reference, even after archiving the source", async () => {
    db.designs.mockResolvedValue([]);
    await changeDesignLink(unlink, admin);
    expect(db.designs).not.toHaveBeenCalled();
    expect(update.mock.calls[0][0].data).toEqual({
      patternId: null,
      workflow: job.workflow,
      version: { increment: 1 },
    });
    expect(db.auditLog.create.mock.calls[0][0].data).toMatchObject({
      action: "production.design.unlink",
      before: old,
      actorId: admin.id,
    });
  });
  it("supports a newer revision of the same design but never a no-op", async () => {
    const version = { ...replace, patternId: old.id, patternVersion: 7 };
    await expect(changeDesignLink(version, admin)).rejects.toThrow();
    db.designs.mockResolvedValue([{ ...design, id: old.id, version: 8 }]);
    await changeDesignLink({ ...version, patternVersion: 8 }, admin);
    expect(update).toHaveBeenCalledTimes(1);
  });
  it("handles standalone catalog links and prevents operator bypass via preparation", async () => {
    const standalone = {
      ...job,
      order: null,
      quoteId: null,
      patternId: old.id,
      pattern: { id: old.id, version: 7, code: old.code, name: old.name },
    };
    db.productionJob.findUnique.mockResolvedValue(standalone);
    expect(() =>
      checkCommand(
        { ...standalone, status: "PLANNED", orderId: null, tileQuantity: 3 },
        {},
        {
          action: "prepare",
          version: 4,
          patternId: "other",
          templates: 1,
          cam: "ok",
          verified: "on",
          stock: "on",
        },
        false,
        new Date(),
      ),
    ).toThrow();
    await changeDesignLink(replace, admin);
    expect(db.auditLog.create.mock.calls[0][0].data.before).toEqual(
      standalone.pattern,
    );
  });
  it("requires the admin role and explicit confirmation on both paths", async () => {
    for (const cmd of [replace, unlink]) {
      for (const role of [
        "OPERATOR",
        "SHOP_SALES",
        "CLIENT",
        "IT",
        "WAREHOUSE",
        "ACCOUNTANT",
      ] as const)
        await expect(changeDesignLink(cmd, { id: "x", role })).rejects.toThrow(
          "errors.forbidden",
        );
      for (const patch of [
        { confirmed: false },
        { confirmed: undefined },
        { reason: "x".repeat(401) },
        { status: "NEW" },
      ])
        await expect(
          changeDesignLink({ ...cmd, ...patch }, admin),
        ).rejects.toThrow();
    }
    expect(update).not.toHaveBeenCalled();
  });
  it("rejects outdated jobs, lost links, stale or inactive designs and concurrent changes", async () => {
    for (const cmd of [replace, unlink]) {
      for (const patch of [
        { currentVersion: 6 },
        { currentId: "other" },
        { version: 2 },
      ])
        await expect(
          changeDesignLink({ ...cmd, ...patch }, admin),
        ).rejects.toThrow();
    }
    db.designs.mockResolvedValue([]);
    await expect(changeDesignLink(replace, admin)).rejects.toThrow();
    db.productionJob.findUnique.mockResolvedValueOnce(job);
    await expect(changeDesignLink(unlink, admin)).rejects.toThrow();
    expect(update).not.toHaveBeenCalled();
    update.mockResolvedValue({ count: 0 });
    await expect(changeDesignLink(unlink, admin)).rejects.toThrow();
    expect(db.auditLog.create).not.toHaveBeenCalled();
  });
  it("preserves order revisions and Studio drawings", async () => {
    for (const cmd of [replace, unlink]) {
      db.productionJob.findUnique.mockResolvedValueOnce({
        ...assigned,
        pendingQuoteId: "rev",
      });
      await expect(changeDesignLink(cmd, admin)).rejects.toThrow();
      db.quote.findUnique.mockResolvedValueOnce({
        calculationInput: { studio: { quantity: 1 } },
      });
      await expect(changeDesignLink(cmd, admin)).rejects.toThrow();
    }
    expect(update).not.toHaveBeenCalled();
  });
  it("prevents cutting with a missing drawing but still allows a pause", () => {
    const flow = { preparedAt: "ok", preparedQuoteId: "q" };
    const active = { ...job, orderId: "o", tileQuantity: 3 };
    expect(() =>
      checkCommand(
        { ...active, status: "STOCK_CONFIRMED" },
        flow,
        { action: "cut", version: 4 },
        false,
        new Date(),
      ),
    ).toThrow();
    expect(() =>
      checkCommand(
        { ...active, status: "CUTTING_STOPPED" },
        flow,
        { action: "resume", version: 4 },
        true,
        new Date(),
      ),
    ).toThrow();
    expect(() =>
      checkCommand(
        { ...active, status: "CUTTING" },
        flow,
        { action: "pause", version: 4 },
        false,
        new Date(),
      ),
    ).not.toThrow();
  });
  it("propagates audit failure to roll back the transaction", async () => {
    db.auditLog.create.mockRejectedValueOnce(new Error("log unavailable"));
    await expect(changeDesignLink(replace, admin)).rejects.toThrow(
      "log unavailable",
    );
  });
});

describe("restore drawings from job history", () => {
  const drawing = projectDrawing(design)!;
  const metadata = { quoteId: "q", patternId: "d", patternVersion: 3 };
  const source = {
    action: "production.design.approve",
    metadata,
    before: null,
    after: drawing,
  };
  const restore = {
    ...command,
    action: "restore",
    side: "after",
    sourceId: "event",
    confirmed: true,
    reason: "  original  ",
  };
  const other = {
    ...drawing,
    id: "other",
    version: 7,
    name: "Current",
    by: "a",
    at: "2026-01-01",
  };
  beforeEach(() => {
    db.auditLog.findFirst.mockResolvedValue(source);
    db.pattern.findUnique.mockResolvedValue({ id: "d" });
  });
  it("restores frozen geometry after catalog edits and preserves the previous drawing in a new record", async () => {
    db.productionJob.findUnique.mockResolvedValue({
      ...job,
      patternId: other.id,
      workflow: { ...job.workflow, linkedDesign: other },
    });
    db.designs.mockResolvedValue([{ ...design, version: 4, name: "Changed" }]);
    await changeDesignLink(restore, admin);
    expect(db.designs).not.toHaveBeenCalled();
    expect(db.auditLog.findFirst.mock.calls[0][0].where).toEqual({
      entityType: "ProductionJob",
      entityId: "j",
      id: "event",
    });
    const write = update.mock.calls[0][0];
    expect(write.where).toMatchObject({
      id: "j",
      patternId: "other",
      version: 4,
    });
    expect(write.data).toEqual({
      patternId: "d",
      version: { increment: 1 },
      workflow: {
        ...job.workflow,
        linkedDesign: { ...drawing, by: "a", at: expect.any(String) },
      },
    });
    expect(db.auditLog.create.mock.calls[0][0].data).toMatchObject({
      action: "production.design.restore",
      actorId: "a",
      entityId: "j",
      before: other,
      after: drawing,
      metadata: {
        ...metadata,
        sourceId: "event",
        side: "after",
        reason: "original",
      },
    });
  });
  it("can undo removal, replacement and an earlier restoration", async () => {
    for (const action of ["unlink", "replace", "restore"]) {
      db.auditLog.findFirst.mockResolvedValueOnce({
        ...source,
        action: "production.design." + action,
        before: drawing,
        after: null,
      });
      await changeDesignLink({ ...restore, side: "before" }, admin);
    }
    expect(update).toHaveBeenCalledTimes(3);
  });
  it("only accepts exact catalog matches for old identity-only records", async () => {
    db.auditLog.findFirst.mockResolvedValue({ ...source, after: null });
    db.designs.mockResolvedValueOnce([{ ...design, version: 4 }]);
    await expect(changeDesignLink(restore, admin)).rejects.toThrow();
    await changeDesignLink(restore, admin);
    expect(update).toHaveBeenCalledTimes(1);
  });
  it("requires an admin, explicit consent, a server source and exact job version", async () => {
    for (const role of [
      "OPERATOR",
      "IT",
      "CLIENT",
      "SHOP_SALES",
      "WAREHOUSE",
      "ACCOUNTANT",
    ] as const)
      await expect(
        changeDesignLink(restore, { id: "u", role }),
      ).rejects.toThrow("errors.forbidden");
    for (const patch of [
      { confirmed: false },
      { version: 2 },
      { side: "invalid" },
      { geometry: {} },
      { sourceId: "" },
      { patternVersion: 2 },
      { patternId: "wrong" },
    ])
      await expect(
        changeDesignLink({ ...restore, ...patch }, admin),
      ).rejects.toThrow();
    db.auditLog.findFirst.mockResolvedValueOnce(null);
    await expect(changeDesignLink(restore, admin)).rejects.toThrow();
    expect(update).not.toHaveBeenCalled();
  });
  it("refuses unrelated, corrupt, unapproved and deleted sources", async () => {
    for (const patch of [
      { action: "production.design.request" },
      { action: "production.design.reject" },
      { action: "production.design.unlink" },
      { metadata: { ...metadata, quoteId: "other" } },
      { after: { ...drawing, parts: [] } },
      { after: { ...drawing, id: "other" } },
    ]) {
      db.auditLog.findFirst.mockResolvedValueOnce({ ...source, ...patch });
      await expect(changeDesignLink(restore, admin)).rejects.toThrow();
    }
    db.pattern.findUnique.mockResolvedValueOnce(null);
    await expect(changeDesignLink(restore, admin)).rejects.toThrow();
    expect(update).not.toHaveBeenCalled();
  });
  it("respects the current design, pending approvals, order and quote locks", async () => {
    for (const patch of [
      {
        patternId: "d",
        workflow: { linkedDesign: { ...drawing, by: "a", at: "date" } },
      },
      { workflow: { designRequest: other } },
      { pendingQuoteId: "rev" },
      { order: { quoteId: "other" } },
    ]) {
      db.productionJob.findUnique.mockResolvedValueOnce({ ...job, ...patch });
      await expect(changeDesignLink(restore, admin)).rejects.toThrow();
    }
    db.quote.findUnique.mockResolvedValueOnce({
      calculationInput: { studio: { quantity: 1 } },
    });
    await expect(changeDesignLink(restore, admin)).rejects.toThrow();
    expect(update).not.toHaveBeenCalled();
  });
  it("never writes history for a lost race and propagates logging failures", async () => {
    update.mockResolvedValueOnce({ count: 0 });
    await expect(changeDesignLink(restore, admin)).rejects.toThrow();
    expect(db.auditLog.create).not.toHaveBeenCalled();
    db.auditLog.create.mockRejectedValueOnce(new Error("rollback"));
    await expect(changeDesignLink(restore, admin)).rejects.toThrow("rollback");
  });
});
