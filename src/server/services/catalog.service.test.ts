import { describe, expect, it, vi } from "vitest";
import {
  assertGroupDeleteAllowed,
  assertSupplierDeleteAllowed,
} from "@/server/services/catalog.service";

vi.mock("@/lib/db", () => ({ prisma: {} }));

describe("catalog delete guards", () => {
  it("rejects supplier deletion when slabs still reference it", () => {
    expect(() =>
      assertSupplierDeleteAllowed({ slabs: 1, expenses: 0 }),
    ).toThrow("errors.deleteBlocked");
  });

  it("rejects supplier deletion when finance expenses still reference it", () => {
    expect(() =>
      assertSupplierDeleteAllowed({ slabs: 0, expenses: 1 }),
    ).toThrow("errors.deleteBlocked");
  });

  it("allows supplier deletion when no records reference it", () => {
    expect(() =>
      assertSupplierDeleteAllowed({ slabs: 0, expenses: 0 }),
    ).not.toThrow();
  });

  it("rejects group deletion when slabs still reference it", () => {
    expect(() => assertGroupDeleteAllowed({ slabs: 1 })).toThrow(
      "errors.deleteBlocked",
    );
  });

  it("allows group deletion when no slabs reference it", () => {
    expect(() => assertGroupDeleteAllowed({ slabs: 0 })).not.toThrow();
  });
});
