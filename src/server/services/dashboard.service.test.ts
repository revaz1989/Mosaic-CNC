import { beforeEach, describe, expect, it, vi } from "vitest";
import { getToday } from "./dashboard.service";

const f = vi.hoisted(() => ({
  orders: vi.fn(),
  jobs: vi.fn(),
  materials: vi.fn(),
  taxes: vi.fn(),
  stock: vi.fn(),
  allocated: vi.fn(),
  threshold: vi.fn(),
}));
vi.mock("@/lib/db", () => ({
  prisma: {
    order: { findMany: f.orders, count: async () => 0 },
    productionJob: { findMany: f.jobs, count: async () => 0 },
    material: { findMany: f.materials },
    taxReturn: { findMany: f.taxes },
  },
}));
vi.mock("./reservations", () => ({ reservedForJob: f.allocated }));
vi.mock("./inventory.service", () => ({
  AVAILABLE_STOCK: {
    reservedJobId: null,
    status: { in: ["IN_STOCK", "PARTLY_USED"] },
  },
  getStockSummary: f.stock,
}));
vi.mock("./finance.service", () => ({ getVatThresholdStatus: f.threshold }));

beforeEach(() => {
  vi.clearAllMocks();
  f.jobs.mockResolvedValue([]);
});

describe("Today's work", () => {
  it.each(["CLIENT", "IT"] as const)(
    "reads no workshop data for %s",
    async (role) => {
      expect(await getToday(role)).toEqual({
        production: null,
        sales: null,
        stock: null,
        tax: null,
      });
      for (const fn of Object.values(f)) expect(fn).not.toHaveBeenCalled();
    },
  );

  it("only lists materials with no available slab and isolates warehouse access", async () => {
    await getToday("WAREHOUSE");
    expect(f.materials).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          slabs: {
            none: {
              reservedJobId: null,
              status: { in: ["IN_STOCK", "PARTLY_USED"] },
            },
          },
        },
      }),
    );
    expect(f.orders).not.toHaveBeenCalled();
    expect(f.jobs).not.toHaveBeenCalled();
    expect(f.taxes).not.toHaveBeenCalled();
  });

  it("separates blocked jobs and checks the current reservations before cutting", async () => {
    f.jobs
      .mockResolvedValueOnce([{ id: "blocked", pendingQuoteId: "q2" }])
      .mockResolvedValueOnce([
        { id: "prep", quoteId: "q1", status: "PLANNED", workflow: null },
        {
          id: "pack",
          quoteId: "q3",
          status: "ASSEMBLY",
          workflow: { preparedAt: "ok", firstTileAt: "ok", cureUntil: "ok" },
        },
      ]);
    f.allocated.mockResolvedValue(false);
    const { production } = await getToday("OPERATOR");
    expect(production?.stalled[0].id).toBe("blocked");
    expect(production?.next).toMatchObject([
      { id: "prep", step: "prepare", shortage: true },
      { id: "pack", step: "pack", shortage: false },
    ]);
    expect(f.allocated).toHaveBeenCalledTimes(1);
    expect(f.orders).not.toHaveBeenCalled();
    expect(f.threshold).not.toHaveBeenCalled();
  });
});
