import { beforeEach, describe, it, expect, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "./route";

const f = vi.hoisted(() => ({ user: vi.fn(), export: vi.fn() }));
vi.mock("@/lib/auth/current-user", () => ({ getProtectedUser: f.user }));
vi.mock("@/server/services/inventory.service", () => ({
  getSlabsForExport: f.export,
}));

beforeEach(() => vi.clearAllMocks());

describe("inventory exports", () => {
  const req = new NextRequest(
    "http://localhost/api/v1/export/slabs?status=RESERVED&kind=remnant",
  );
  it.each(["IT", "CLIENT", "OPERATOR", "SHOP_SALES", "ACCOUNTANT"])(
    "does not export costs for %s",
    async (role) => {
      f.user.mockResolvedValue({ role });
      expect((await GET(req)).status).toBe(403);
      expect(f.export).not.toHaveBeenCalled();
    },
  );

  it("retains filters and prevents caching of purchase prices", async () => {
    f.user.mockResolvedValue({ role: "WAREHOUSE" });
    f.export.mockResolvedValue([]);
    const response = await GET(req);
    expect(response.status).toBe(200);
    expect(f.export).toHaveBeenCalledWith(
      expect.objectContaining({ status: "RESERVED", kind: "remnant" }),
    );
    expect(response.headers.get("Cache-Control")).toContain("no-store");
  });
});
