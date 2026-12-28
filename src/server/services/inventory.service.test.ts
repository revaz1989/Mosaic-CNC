import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AVAILABLE_STOCK,
  RESERVED_STOCK,
  confirmOutline,
  consumeArea,
  deleteSlab,
  getStockSummary,
  listSlabs,
  splitOffcut,
  updateSlab,
} from "./inventory.service";

const db = vi.hoisted(() => ({
  slab: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    aggregate: vi.fn(),
    updateMany: vi.fn(),
    deleteMany: vi.fn(),
  },
  stockMovement: { create: vi.fn(), deleteMany: vi.fn() },
}));

vi.mock("@/lib/db", () => ({
  prisma: { ...db, $transaction: (run: (tx: typeof db) => unknown) => run(db) },
}));

const mutations = [
  () => updateSlab("slab", { version: 2, materialId: "stone" }, "actor"),
  () => consumeArea("slab", { version: 2, areaUsedM2: 1 }, "actor"),
  () =>
    splitOffcut("slab", { version: 2, widthMm: 200, heightMm: 200 }, "actor"),
  () => deleteSlab("slab"),
];

beforeEach(() => vi.clearAllMocks());

describe("production slab reservations", () => {
  it.each([
    { status: "RESERVED", reservedJobId: null },
    { status: "IN_STOCK", reservedJobId: "productionJob" },
    { status: "PARTLY_USED", reservedJobId: "productionJob" },
  ])(
    "blocks inventory writes for $status, reservation $reservedJobId",
    async (slab) => {
      db.slab.findUnique.mockResolvedValue(slab);
      for (const mutate of mutations) {
        await expect(mutate()).rejects.toThrow("slabStatus.RESERVED");
      }
      expect(db.slab.updateMany).not.toHaveBeenCalled();
      expect(db.slab.deleteMany).not.toHaveBeenCalled();
      expect(db.stockMovement.deleteMany).not.toHaveBeenCalled();
    },
  );

  it("checks again at the write when production reserved stock after a read", async () => {
    db.slab.findUnique.mockResolvedValue({
      version: 2,
      status: "PARTLY_USED",
      reservedJobId: null,
      remainingUsableAreaM2: 2,
      _count: { consumptions: 0, offcuts: 0 },
    });
    db.slab.updateMany.mockResolvedValue({ count: 0 });
    db.slab.deleteMany.mockResolvedValue({ count: 0 });
    for (const mutate of mutations) {
      await expect(mutate()).rejects.toThrow(
        "errors.recordChangedReloadRequired",
      );
    }
    expect(db.slab.updateMany).toHaveBeenCalledTimes(3);
    for (const [arg] of [
      ...db.slab.updateMany.mock.calls,
      ...db.slab.deleteMany.mock.calls,
    ]) {
      expect(arg.where).toMatchObject({
        id: "slab",
        version: 2,
        reservedJobId: null,
      });
      expect(arg.where.status).toBeDefined();
    }
    expect(db.stockMovement.create).not.toHaveBeenCalled();
  });

  it("separates available area and offcuts from reservations", async () => {
    await getStockSummary();
    expect(AVAILABLE_STOCK).toEqual({
      status: { in: ["IN_STOCK", "PARTLY_USED"] },
      reservedJobId: null,
      remainingUsableAreaM2: { gt: 0 },
    });
    expect(db.slab.aggregate.mock.calls.map(([arg]) => arg.where)).toEqual([
      AVAILABLE_STOCK,
      RESERVED_STOCK,
      {
        ...AVAILABLE_STOCK,
        OR: [{ parentSlabId: { not: null } }, { status: "PARTLY_USED" }],
      },
    ]);
  });

  it("restricts reusable stock to available partial slabs and offcuts, retaining location search", async () => {
    await listSlabs({ q: "Shelf A", kind: "reuse", page: 1, pageSize: 50 });
    expect(db.slab.findMany.mock.calls[0][0].where).toMatchObject({
      AND: [
        AVAILABLE_STOCK,
        { OR: [{ parentSlabId: { not: null } }, { status: "PARTLY_USED" }] },
      ],
      OR: expect.arrayContaining([
        { location: { contains: "Shelf A", mode: "insensitive" } },
      ]),
    });
  });
  it("applies search and reservation filters together", async () => {
    await listSlabs({ q: "marble", status: "RESERVED", page: 1, pageSize: 50 });
    expect(db.slab.findMany.mock.calls[0][0].where).toMatchObject({
      AND: [{ OR: [{ status: "RESERVED" }, { reservedJobId: { not: null } }] }],
      OR: expect.any(Array),
    });
    await listSlabs({ status: "PARTLY_USED", page: 1, pageSize: 50 });
    expect(db.slab.findMany.mock.calls[1][0].where).toMatchObject({
      status: "PARTLY_USED",
      reservedJobId: null,
    });
  });
});
it("confirms only available stock and records geometry without changing area", async () => {
  const points = [
    [0, 0],
    [500, 0],
    [500, 1000],
    [0, 1000],
  ];
  db.slab.findFirst.mockResolvedValue({
    status: "PARTLY_USED",
    widthMm: 1000,
    heightMm: 1000,
    remainingUsableAreaM2: 0.5,
  });
  db.slab.updateMany
    .mockResolvedValueOnce({ count: 0 })
    .mockResolvedValueOnce({ count: 1 });
  await expect(confirmOutline("s", 2, points, "actor")).rejects.toThrow();
  expect(db.stockMovement.create).not.toHaveBeenCalled();
  await confirmOutline("s", 2, points, "actor");
  expect(db.slab.updateMany).toHaveBeenCalledWith({
    where: { id: "s", version: 2, ...AVAILABLE_STOCK },
    data: { version: { increment: 1 } },
  });
  expect(db.stockMovement.create).toHaveBeenCalledWith({
    data: expect.objectContaining({
      actorId: "actor",
      areaChangeM2: 0,
      metadata: expect.objectContaining({
        outlineConfirmed: true,
        ring: points,
      }),
    }),
  });
});
