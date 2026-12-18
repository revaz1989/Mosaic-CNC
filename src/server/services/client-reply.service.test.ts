import { beforeEach, expect, it, vi } from "vitest";
import { readyForApproval, responseSchema } from "@/lib/client-reply";
import { hasPermission } from "@/lib/permissions";
import { recordClientReply } from "./client-reply.service";
import { acceptQuoteCreateOrder } from "./order.service";

const db = vi.hoisted(() => ({
  quote: { findFirst: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
  order: { findFirst: vi.fn() },
  auditLog: { create: vi.fn() },
  user: { findFirst: vi.fn() },
  $queryRaw: vi.fn(),
}));
vi.mock("@/lib/db", () => ({
  prisma: {
    $transaction: (callback: (tx: typeof db) => unknown) => callback(db),
  },
}));
const client = { id: "client", role: "CLIENT", customerId: "a" } as const;
const input = { id: "q", reply: "CHANGES", note: "  New tile  " };
const sent = {
  id: "q",
  customerId: "a",
  status: "SENT",
  revision: 2,
  clientReply: null,
};
beforeEach(() => {
  vi.resetAllMocks();
  db.quote.findFirst.mockResolvedValue({ id: "q" });
  db.user.findFirst.mockResolvedValue({ id: "client" });
});
it("reserves final acceptance for an administrator", async () => {
  for (const role of [
    "CLIENT",
    "SHOP_SALES",
    "OPERATOR",
    "WAREHOUSE",
    "ACCOUNTANT",
    "IT",
  ] as const) {
    expect(hasPermission(role, "QUOTES_ACCEPT")).toBe(false);
    await expect(
      acceptQuoteCreateOrder("q", { id: "actor", role }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  }
  expect(hasPermission("ADMIN", "QUOTES_ACCEPT")).toBe(true);
  expect(hasPermission("SHOP_SALES", "QUOTES_CREATE")).toBe(true);
});
it("requires a meaningful change request and rejects invalid actions", () => {
  for (const value of [
    { note: "   " },
    { note: "X".repeat(1501) },
    { reply: "ACCEPTED" },
    { id: "" },
  ])
    expect(responseSchema.safeParse({ ...input, ...value }).success).toBe(
      false,
    );
  expect(
    responseSchema.safeParse({ ...input, reply: "DECLINED", note: "" }).success,
  ).toBe(true);
});
it("limits replies to an active account's own sent quote, excluding admin previews", async () => {
  db.quote.findFirst.mockResolvedValue(null);
  await expect(
    recordClientReply({ ...client, role: "ADMIN" }, input),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(recordClientReply(client, input)).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
  expect(db.quote.findFirst).toHaveBeenCalledTimes(1);
  expect(db.quote.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({
        customerId: "a",
        status: "SENT",
        id: "q",
      }),
    }),
  );
  expect(db.quote.update).not.toHaveBeenCalled();
});
it.each([
  { ...sent, clientReply: "DECLINED" },
  { ...sent, status: "ACCEPTED" },
  { ...sent, customerId: "b" },
  { ...sent, amendmentOrderId: "closed" },
])("rejects duplicate, closed and foreign replies under lock", async (row) => {
  db.quote.findUnique.mockResolvedValueOnce(row);
  await expect(recordClientReply(client, input)).rejects.toMatchObject({
    code: "CONFLICT",
  });
  expect(db.quote.update).not.toHaveBeenCalled();
});
it("ignores superseded versions and does not accept old links", async () => {
  db.quote.findUnique
    .mockResolvedValueOnce(sent)
    .mockResolvedValueOnce({ id: "next" });
  await expect(recordClientReply(client, input)).rejects.toMatchObject({
    code: "CONFLICT",
  });
  expect(db.quote.update).not.toHaveBeenCalled();
});
it.each(["CHANGES", "CONFIRMED", "DECLINED"])(
  "records %s and audits the reply without an order",
  async (reply) => {
    db.quote.findUnique.mockResolvedValueOnce(sent);
    await recordClientReply(client, { ...input, reply });
    expect(db.quote.update).toHaveBeenCalledWith({
      where: { id: "q" },
      data: {
        clientReply: reply,
        repliedAt: expect.any(Date),
        clientNote: "New tile",
        repliedById: client.id,
      },
      select: { id: true },
    });
    expect(db.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorId: client.id,
        metadata: { reply, revision: 2 },
      }),
    });
  },
);
it.each(["CHANGES", "DECLINED", null])(
  "blocks admin approval with a portal and reply %s",
  async (clientReply) => {
    db.quote.findUnique.mockResolvedValueOnce({ ...sent, clientReply });
    await expect(
      acceptQuoteCreateOrder("q", { id: "admin", role: "ADMIN" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(db.quote.update).not.toHaveBeenCalled();
  },
);
it("allows offline agreements only in the absence of a reply and a portal", () => {
  expect(readyForApproval(null, false)).toBe(true);
  expect(readyForApproval("CONFIRMED", true)).toBe(true);
  expect(readyForApproval("DECLINED", false)).toBe(false);
  expect(readyForApproval("CHANGES", false)).toBe(false);
});
