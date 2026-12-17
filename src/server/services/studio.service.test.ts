import { describe, it, expect, vi, beforeEach } from "vitest";
import { reference, standard, type Catalog } from "@/lib/studio/model";
import { costingRatesSchema } from "@/lib/costing/costing-input.schema";
import { DEFAULT_MACHINE_PROFILE } from "@/lib/costing/machine";
import { quoteStudio, saveStudioBoard } from "@/server/actions/studio";
import { matchesStudioQuote } from "@/lib/studio/price";
import { clientBoard } from "./studio.service";

const f = vi.hoisted(() => ({
  permission: vi.fn(),
  findBoard: vi.fn(),
  saveBoard: vi.fn(),
  quote: vi.fn(),
  stones: vi.fn(),
}));
vi.mock("@/lib/auth/current-user", () => ({ requirePermission: f.permission }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("./catalog.service", () => ({ consumableOptions: async () => [] }));
vi.mock("./settings.service", () => ({
  getCostingRates: async () => costingRatesSchema.parse({}),
  getMachineProfile: async () => DEFAULT_MACHINE_PROFILE,
  getCompanyProfile: async () => ({ vatPayer: false }),
}));
vi.mock("@/lib/codes", () => ({ nextQuoteNumber: async () => "Q-TEST" }));
vi.mock("@/lib/db", () => ({
  prisma: {
    material: { findMany: f.stones },
    appSetting: { findMany: async () => [] },
    pattern: { findMany: async () => [] },
    studioBoard: { findFirst: f.findBoard, create: f.saveBoard },
    $transaction: async (fn: (t: object) => Promise<unknown>) =>
      fn({ pattern: { upsert: vi.fn() }, quote: { create: f.quote } }),
  },
}));
const catalog: Catalog = {
  rates: costingRatesSchema.parse({}),
  vat: 0,
  machine: DEFAULT_MACHINE_PROFILE,
  supplies: [],
  stones: [],
};
const config = standard(reference(), catalog);
for (const item of config.items) item.id = "stone";
const data = { options: [config], base: 0, locked: false };
const materials = (costPerM2: number) => [
  {
    id: "stone",
    name: "Carrara",
    type: "Marble",
    slabs: [
      {
        costPerM2,
        thicknessMm: 10,
        remainingUsableAreaM2: 10,
        currency: "GEL",
      },
    ],
  },
];
beforeEach(() => {
  vi.clearAllMocks();
  f.stones.mockResolvedValue(materials(100));
  f.permission.mockResolvedValue({ id: "agent" });
  f.findBoard.mockResolvedValue({ options: data });
  f.quote.mockResolvedValue({ id: "Q1" });
});
describe("studio server boundary", () => {
  it("rejects unauthorized writes before data access", async () => {
    f.permission.mockRejectedValueOnce(Error("denied"));
    await expect(saveStudioBoard("variant", data)).rejects.toThrow("denied");
    expect(f.saveBoard).not.toHaveBeenCalled();
  });
  it("scopes presentations to the owner and omits all business details", async () => {
    const output = await clientBoard("agent", "board");
    expect(f.findBoard).toHaveBeenCalledWith({
      where: { ownerId: "agent", id: "board" },
    });
    expect(output?.options[0].quantity).toBe(18);
    expect(JSON.stringify(output)).not.toMatch(
      /garnet|laborRate|yield|costPerM2|profit|margin|discount|reman|stock/i,
    );
    f.findBoard.mockResolvedValueOnce(null);
    expect(await clientBoard("other", "board")).toBeNull();
  });
  it("blocks forged and stale prices and saves an immutable order snapshot", async () => {
    const view = await clientBoard("agent", "board");
    const total = view!.options[0].total;
    expect(
      await quoteStudio({ ...config, quotedPrice: 1 }, "", "ka", 1),
    ).toBeNull();
    expect(f.quote).not.toHaveBeenCalled();
    expect(await quoteStudio(config, "", "ka", total)).toBe("Q1");
    const stored = f.quote.mock.calls[0][0].data;
    expect(stored.quotedPrice).toBe(total);
    expect(matchesStudioQuote(stored)).toBe(true);
    expect(matchesStudioQuote({ ...stored, quotedPrice: 1 })).toBe(false);
    expect(matchesStudioQuote({ ...stored, calculationInput: {} })).toBe(true);
    expect(stored.calculationInput.studio.quantity).toBe(18);
    f.stones.mockResolvedValue(materials(200));
    expect(await quoteStudio(config, "", "ka", total)).toBeNull();
    expect(f.quote).toHaveBeenCalledTimes(1);
    expect(stored.calculationInput.materials[0].cost).toBe(100);
  });
});
