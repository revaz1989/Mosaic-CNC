import { it, expect, vi } from "vitest";
import { planStock } from "./reservations";
import { portalCustomer, portalData } from "./portal.service";
import { latestQuote } from "./revisions";
import type { Prisma } from "@/generated/prisma";
import { payable } from "@/lib/commercial";
import { PERMISSIONS } from "@/config/permissions";

const f = vi.hoisted(() => ({ customer: vi.fn(), later: vi.fn() }));
vi.mock("@/lib/db", () => ({
  prisma: {
    customer: { findUnique: f.customer },
    quote: { findMany: f.later },
  },
}));
const slab = {
  id: "s",
  materialId: "a",
  area: 2,
  mm: 10,
  width: 600,
  height: 300,
  offcut: false,
  held: false,
};
const need = {
  id: "a",
  required: 1.2,
  mm: 10,
  remnant: false,
  parts: [[280, 400] as [number, number]],
};
it("matches dimensions in either orientation and minimizes excessive allocations", () => {
  expect(planStock([need], [slab, { ...slab, id: "b", area: 1.25 }])).toEqual({
    selected: ["b"],
    missing: [],
  });
});
it("does not reserve incompatible, undersized or forbidden offcuts", () => {
  expect(
    planStock(
      [need],
      [
        { ...slab, mm: 20 },
        { ...slab, height: 250 },
        { ...slab, offcut: true },
      ],
    ),
  ).toEqual({ selected: [], missing: ["a"] });
});
it("preserves previous allocations and reports independent shortages", () => {
  expect(
    planStock(
      [need, { ...need, id: "other" }],
      [
        { ...slab, held: true, area: 1 },
        { ...slab, id: "b", area: 0.2 },
      ],
    ),
  ).toEqual({ selected: ["b"], missing: ["other"] });
});
it("restricts cross-customer preview to administrators", async () => {
  expect(portalCustomer({ role: "ADMIN", customerId: null }, "c")).toBe("c");
  expect(portalCustomer({ role: "CLIENT", customerId: "other" }, "c")).toBe(
    "other",
  );
  expect(
    await portalData({ role: "CLIENT", customerId: null }, "c"),
  ).toBeNull();
  expect(await portalData({ role: "IT", customerId: null }, "c")).toBeNull();
  expect(f.customer).not.toHaveBeenCalled();
  for (const roles of Object.values(PERMISSIONS))
    expect(roles).toContain("ADMIN");
});
it("drops superseded offers and projects only commercial values", async () => {
  f.customer.mockResolvedValue({
    displayName: "Client",
    orders: [],
    quotes: ["v1", "v2"].map((id) => ({
      id,
      quoteNumber: id,
      status: "SENT",
      currency: "GEL",
      quotedPrice: 100,
      calculationOutput: { profit: 35, valid: true, vat: 18 },
    })),
  });
  f.later.mockResolvedValue([{ previousQuoteId: "v1" }]);
  const board = await portalData({ role: "CLIENT", customerId: "c" }, "d");
  expect(f.customer).toHaveBeenCalledWith(
    expect.objectContaining({ where: { id: "c" } }),
  );
  expect(board?.quotes.map((q) => q.number)).toEqual(["v2"]);
  expect(board?.quotes[0].total).toBe(118);
  expect(JSON.stringify(board)).not.toMatch(/profit|calculationOutput/);
  expect(payable({ quotedPrice: 10, calculationOutput: {} }).total).toBe(10);
});
it("rejects obsolete approvals under a row lock", async () => {
  const tx = {
    $queryRaw: vi.fn(),
    quote: {
      findUnique: vi
        .fn()
        .mockResolvedValueOnce({ id: "a" })
        .mockResolvedValueOnce({ id: "b" }),
    },
  };
  await expect(
    latestQuote(tx as unknown as Prisma.TransactionClient, "a"),
  ).rejects.toThrow();
  expect(tx.$queryRaw).toHaveBeenCalledOnce();
});
