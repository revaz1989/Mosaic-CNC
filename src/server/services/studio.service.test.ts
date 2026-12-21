import { describe, it, expect, vi, beforeEach } from "vitest";
import { reference, standard, type Catalog } from "@/lib/studio/model";
import { costingRatesSchema } from "@/lib/costing/costing-input.schema";
import { DEFAULT_MACHINE_PROFILE } from "@/lib/costing/machine";
import {
  quoteStudio,
  saveStudioBoard,
  previewStudio,
  inspectStudio,
  setDxfArchived,
  saveDesignColors,
} from "@/server/actions/studio";
import { matchesStudioQuote } from "@/lib/studio/price";
import {
  clientBoard,
  designs,
  previewDraft,
  boards,
  canReviseStudioQuote,
} from "./studio.service";

const f = vi.hoisted(() => ({
  permission: vi.fn(),
  findBoard: vi.fn(),
  saveBoard: vi.fn(),
  updateBoard: vi.fn(),
  listBoards: vi.fn(),
  preview: vi.fn(),
  source: vi.fn(),
  link: vi.fn(),
  quote: vi.fn(),
  stones: vi.fn(),
  archive: vi.fn(),
  ensure: vi.fn(),
  rows: vi.fn(async (): Promise<unknown[]> => []),
  pattern: vi.fn(),
  count: vi.fn(),
}));
vi.mock("@/lib/auth/current-user", () => ({ requirePermission: f.permission }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("./quote.service", () => ({ getQuote: f.source }));
vi.mock("./revisions", () => ({ linkRevision: f.link }));
vi.mock("./catalog.service", () => ({ consumableOptions: async () => [] }));
vi.mock("./settings.service", () => ({
  getCostingRates: async () => costingRatesSchema.parse({}),
  getMachineProfile: async () => DEFAULT_MACHINE_PROFILE,
  getCompanyProfile: async () => ({ vatPayer: false }),
}));
vi.mock("@/lib/codes", () => ({ nextQuoteNumber: async () => "Q-TEST" }));
vi.mock("@/lib/db", () => ({
  prisma: {
    material: { findMany: f.stones, count: f.count },
    appSetting: { findMany: async () => [] },
    pattern: {
      findMany: f.rows,
      updateMany: f.archive,
      findFirst: f.pattern,
    },
    studioBoard: {
      findFirst: f.findBoard,
      create: f.saveBoard,
      update: f.updateBoard,
      findMany: f.listBoards,
      upsert: f.preview,
    },
    $transaction: async (fn: (t: object) => Promise<unknown>) =>
      fn({
        pattern: { upsert: f.ensure, updateMany: f.archive },
        quote: { create: f.quote },
      }),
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
it("requires admin permission, confirmation and a matching active DXF for archival", async () => {
  const row = { id: "tile", version: 2, archive: true, confirmed: true };
  f.permission.mockRejectedValueOnce(Error("forbidden"));
  await expect(setDxfArchived(row)).rejects.toThrow("forbidden");
  expect(f.permission).toHaveBeenCalledWith("PATTERNS_MANAGE");
  await expect(setDxfArchived({ ...row, confirmed: false })).rejects.toThrow();
  await expect(
    setDxfArchived({ ...row, id: reference().id }),
  ).rejects.toThrow();
  expect(f.archive).not.toHaveBeenCalled();
  for (const archive of [true, false]) {
    f.archive.mockResolvedValueOnce({ count: 1 });
    await setDxfArchived({ ...row, archive });
    expect(f.archive).toHaveBeenLastCalledWith({
      where: {
        id: "tile",
        version: 2,
        isActive: archive,
        geometry: { path: ["source", "kind"], equals: "dxf" },
      },
      data: { isActive: !archive },
    });
  }
  f.archive.mockResolvedValueOnce({ count: 0 });
  await expect(setDxfArchived(row)).rejects.toThrow("stale");
});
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
  it("archives and restores the reference without silently recreating it", async () => {
    const { id, version } = reference();
    expect(await designs()).toHaveLength(1);
    for (const archive of [true, false]) {
      f.archive.mockResolvedValueOnce({ count: 1 });
      await setDxfArchived({ id, version, confirmed: true, archive });
      expect(f.archive).toHaveBeenLastCalledWith({
        where: { id, version, isActive: archive },
        data: { isActive: !archive },
      });
      f.rows.mockResolvedValueOnce([{ id, isActive: !archive }]);
      expect(await designs()).toHaveLength(archive ? 0 : 1);
    }
    expect(f.ensure).toHaveBeenCalledTimes(1);
  });
  it("changes only default materials in place and rejects stale or unauthorized changes", async () => {
    const args = {
      id: "tile",
      version: 1,
      groups: [{ key: "P01", previous: null, material: "stone" }],
    };
    f.permission.mockRejectedValueOnce(Error("forbidden"));
    await expect(saveDesignColors(args)).rejects.toThrow("forbidden");
    expect(f.permission).toHaveBeenCalledWith("PATTERNS_MANAGE");
    expect(f.pattern).not.toHaveBeenCalled();
    const updatedAt = new Date();
    const source = { kind: "dxf", text: "unchanged" };
    const part = { key: "P01", paths: ["M1,2"] };
    const row = {
      updatedAt,
      geometry: { source, studio: { width: 100, parts: [part] } },
    };
    f.pattern.mockResolvedValue(row);
    f.count.mockResolvedValueOnce(0).mockResolvedValueOnce(1);
    expect(await saveDesignColors(args)).toBe(false);
    expect(f.archive).not.toHaveBeenCalled();
    f.archive.mockResolvedValueOnce({ count: 1 });
    expect(await saveDesignColors(args)).toBe(true);
    const geometry = {
      source,
      studio: { width: 100, parts: [{ ...part, material: "stone" }] },
    };
    expect(f.archive).toHaveBeenCalledWith({
      where: { id: "tile", version: 1, isActive: true, updatedAt },
      data: { geometry },
    });
    f.pattern.mockResolvedValueOnce({ updatedAt, geometry });
    expect(await saveDesignColors(args)).toBe(false);
    expect(f.archive).toHaveBeenCalledTimes(1);
  });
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
  it("previews use a single owner-only slot, apart from named drafts", async () => {
    const total = (await clientBoard("agent", "board"))!.options[0].total;
    const first = await previewStudio(data, [total]);
    const second = await previewStudio(data, [total]);
    expect(first).not.toBe(second);
    expect(f.preview.mock.calls[0][0].where).toEqual(
      f.preview.mock.calls[1][0].where,
    );
    expect(f.saveBoard).not.toHaveBeenCalled();
    const saved = f.preview.mock.calls[1][0].create;
    f.findBoard.mockResolvedValue(saved);
    expect(await clientBoard("agent", first!)).toBeNull();
    expect(await previewDraft("agent", second!)).toEqual(data);
    const shown = await clientBoard("agent", second!);
    expect(shown?.options[0].total).toBe(total);
    expect(JSON.stringify(shown)).not.toMatch(
      /price|cost|draft|profile|yield|profit|discount|stock/i,
    );
    expect(f.findBoard).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { ownerId: "agent", id: saved.id } }),
    );
    f.listBoards.mockResolvedValueOnce([]);
    await boards("agent");
    expect(f.listBoards).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { ownerId: "agent", id: { not: saved.id } },
      }),
    );
    expect(await previewStudio(data, [total + 1])).toBeNull();
    expect(f.preview).toHaveBeenCalledTimes(2);
    await expect(saveStudioBoard("forged", data, saved.id)).rejects.toThrow();
    f.updateBoard.mockResolvedValue({ id: "mine" });
    await saveStudioBoard("mine", data, "mine");
    expect(f.updateBoard).toHaveBeenCalledWith(
      expect.objectContaining({ where: { ownerId: "agent", id: "mine" } }),
    );
  });
  it("links only revisions and includes a reservation solely for the originating job", async () => {
    const total = (await clientBoard("agent", "board"))!.options[0].total;
    const slabQuery = () => f.stones.mock.calls.at(-1)![0].select.slabs.where;
    expect(slabQuery()).toMatchObject({
      reservedJobId: null,
      status: { in: ["IN_STOCK", "PARTLY_USED"] },
    });
    await quoteStudio(config, "buyer", "en", total);
    expect(f.link).not.toHaveBeenCalled();
    f.source.mockResolvedValue({
      status: "ACCEPTED",
      orderJobId: "own-job",
      nextQuote: null,
    });
    await quoteStudio(config, "buyer", "en", total, "Q0");
    expect(slabQuery()).not.toHaveProperty("status");
    expect(slabQuery().OR).toEqual([
      { reservedJobId: null, status: { in: ["IN_STOCK", "PARTLY_USED"] } },
      { reservedJobId: "own-job", status: "RESERVED" },
    ]);
    expect(f.link).toHaveBeenCalledWith(expect.any(Object), "Q0", "Q1");
    expect(f.link.mock.invocationCallOrder[0]).toBeGreaterThan(
      f.quote.mock.invocationCallOrder[1],
    );
    await previewStudio(data, [total], "Q0");
    expect(slabQuery().OR).toEqual([
      { reservedJobId: null, status: { in: ["IN_STOCK", "PARTLY_USED"] } },
      { reservedJobId: "own-job", status: "RESERVED" },
    ]);
    f.source.mockResolvedValueOnce({ status: "SENT", nextQuote: { id: "Q2" } });
    await expect(
      quoteStudio(config, "buyer", "en", total, "Q1"),
    ).rejects.toThrow();
    expect(f.quote).toHaveBeenCalledTimes(2);
  });
  it("continues a declined amendment without reopening an unrelated lost deal", () => {
    for (const status of ["REJECTED", "CANCELLED", "EXPIRED"]) {
      expect(
        canReviseStudioQuote({
          status,
          nextQuote: null,
          amendmentOrderId: "order",
        }),
      ).toBe(true);
      expect(
        canReviseStudioQuote({
          status,
          nextQuote: null,
          amendmentOrderId: null,
        }),
      ).toBe(false);
      expect(
        canReviseStudioQuote({
          status,
          nextQuote: { id: "Q2" },
          amendmentOrderId: "order",
        }),
      ).toBe(false);
    }
  });
  it("rejects new manual geometry at the server boundary", async () => {
    await expect(
      inspectStudio({
        kind: "manual",
        width: 100,
        height: 100,
        area: 0.01,
        count: 1,
        cut: 400,
        pierces: 1,
      }),
    ).rejects.toThrow();
  });
});
