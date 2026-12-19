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
  auditLog: { create: vi.fn() },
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
  it("holds the operator's suggestion until the exact drawing is approved", async () => {
    await changeDesignLink(request, operator);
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
    for (const cmd of [approve, reject])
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
    await changeDesignLink(request, operator);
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
