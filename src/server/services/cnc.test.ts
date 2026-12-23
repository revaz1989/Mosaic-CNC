import { it, expect, vi } from "vitest";
import { gunzipSync } from "node:zlib";
import { reserveJob, reservedForJob } from "./reservations";
import { canDownload } from "./cnc";
import { readWorkflow } from "@/lib/production/workflow";
import { drawing, nest } from "@/lib/studio/nesting";
import { move } from "@/lib/studio/placement";
import type { Prisma } from "@/generated/prisma";

const path = "M0,0L10,0L10,20L0,20Z";
function fixture(custom = false) {
  const sheet = {
    code: custom ? undefined : "B",
    slabId: custom ? undefined : "b",
    width: 100,
    height: 100,
    area: 0.01,
    gap: 2,
    rotate: true,
    moves: [[0, 32, 20, true]],
  };
  const config = {
    items: [{ id: "g", remnant: true }],
    mm: 5,
    scale: 1,
    nesting: [{ id: "g", sheets: [sheet] }],
  };
  const quote = {
    calculationInput: {
      studio: { config, quantity: 1, materials: ["Granite"] },
      design: { parts: [{ count: 1, box: [0, 0, 10, 20], paths: [path] }] },
    },
    calculationOutput: {
      valid: true,
      consumption: [{ id: "g", required: 0.01 }],
    },
  };
  const slab = {
    id: "b",
    slabCode: "B",
    version: 1,
    reservedJobId: null,
    materialId: "g",
    remainingUsableAreaM2: { valueOf: () => 0.01, lt: () => false },
    widthMm: 100,
    heightMm: 100,
    thicknessMm: 5,
  };
  const rows = [{ ...slab, id: "a", slabCode: "A" }, slab];
  const job = { status: "PLANNED", quoteId: "q", workflow: {} };
  const db = {
    quote: { findUnique: async () => quote },
    productionJob: {
      findUnique: async () => job,
      update: vi.fn(async ({ data }) => Object.assign(job, data)),
    },
    slab: {
      findMany: async () => rows,
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    jobConsumption: { findMany: async () => [] },
    stockMovement: { create: vi.fn() },
  };
  const tx = db as unknown as Prisma.TransactionClient;
  return { job, sheet, rows, tx, db };
}
it("freezes manual DXF edits at approval and reserves the exact slab even with cheaper alternatives", async () => {
  const { tx, job, db } = fixture();
  expect(await reserveJob(tx, "job", "q", true)).toBe(true);
  expect(db.slab.updateMany).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      where: expect.objectContaining({
        id: "b",
        version: 1,
        reservedJobId: null,
      }),
    }),
  );
  const files = readWorkflow(job.workflow).cnc!;
  const edited = move(
    nest([path], 1, 1, 100, 100, 2, true),
    0,
    32,
    20,
    true,
    2,
  )!;
  expect(gunzipSync(Buffer.from(files[0].gzip, "base64")).toString()).toEqual(
    drawing(edited),
  );
  const access = (role: string, quote = "q", pending: string | null = null) =>
    canDownload(role, quote, pending, "PLANNED", false, files);
  expect(access("ADMIN")).toBe(true);
  expect(access("OPERATOR")).toBe(true);
  expect(access("CLIENT")).toBe(false);
  expect(access("SHOP_SALES")).toBe(false);
  expect(access("OPERATOR", "old")).toBe(false);
  expect(access("OPERATOR", "q", "new")).toBe(false);
});
it("never substitutes another slab or approves an unavailable selection", async () => {
  const { tx, db, rows } = fixture();
  rows.pop();
  await expect(reserveJob(tx, "job", "q", true)).rejects.toThrow(
    "crm.nestingStock",
  );
  expect(db.slab.updateMany).not.toHaveBeenCalled();
});
it("holds custom layouts for explicit assignment", async () => {
  const { tx, db, job } = fixture(true);
  expect(await reserveJob(tx, "job", "q", true)).toBe(false);
  expect(await reservedForJob(tx, "job", "q")).toBe(false);
  expect(db.slab.updateMany).not.toHaveBeenCalled();
  expect(
    canDownload(
      "OPERATOR",
      "q",
      null,
      "PLANNED",
      false,
      readWorkflow(job.workflow).cnc!,
    ),
  ).toBe(false);
});
it("rejects conflicting concurrent reservations", async () => {
  const { tx, db } = fixture();
  db.slab.updateMany.mockResolvedValueOnce({ count: 0 });
  await expect(reserveJob(tx, "job", "q", true)).rejects.toThrow();
  expect(db.stockMovement.create).not.toHaveBeenCalled();
});
