import { expect, it, vi } from "vitest";
import { gzipSync } from "node:zlib";
import { GET } from "@/app/api/production/[id]/cnc/[quote]/[index]/route";
const state = vi.hoisted(() => ({ user: vi.fn(), job: vi.fn() }));
vi.mock("@/lib/auth/current-user", () => ({ getProtectedUser: state.user }));
vi.mock("./production.service", () => ({ getJob: state.job }));
const read = () =>
  GET(new Request("https://example.org"), {
    params: Promise.resolve({ id: "j", quote: "q", index: "0" }),
  });
it("serves only a current released file to production and admin", async () => {
  const file = {
    code: "A",
    materialId: "m",
    quoteId: "q",
    area: 0.01,
    width: 100,
    height: 100,
    mm: 5,
    pieces: 1,
    gzip: gzipSync("0\r\nEOF").toString("base64"),
    name: "Stone",
  };
  const job = {
    jobNumber: "J",
    quote: { quoteNumber: "Q", revision: 2 },
    approved: true,
    quoteId: "q",
    status: "PLANNED",
    stockReady: true,
    workflow: { cnc: [file] },
  };
  state.job.mockResolvedValue(job);
  for (const role of ["SHOP_SALES", "CLIENT", "WAREHOUSE"]) {
    state.user.mockResolvedValue({ role });
    expect((await read()).status).toBe(403);
  }
  expect(state.job).not.toHaveBeenCalled();
  state.user.mockResolvedValue({ role: "OPERATOR" });
  const r = await read();
  expect(await r.text()).toBe("0\r\nEOF");
  expect(r.headers.get("Content-Disposition")).toContain("J-Q-v2-A-1.dxf");
  for (const patch of [
    { pendingQuoteId: "new" },
    { quoteId: "other" },
    { stockReady: false },
    { status: "CANCELLED" },
    { workflow: { cnc: [file], archivedAt: "date" } },
  ]) {
    state.job.mockResolvedValue({ ...job, ...patch });
    expect((await read()).status).toBe(409);
  }
});
