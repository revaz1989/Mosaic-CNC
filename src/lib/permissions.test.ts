import { describe, it, expect } from "vitest";
import { hasPermission, permissionsForRole } from "@/lib/permissions";

describe("hasPermission", () => {
  it("grants ADMIN every permission", () => {
    expect(hasPermission("ADMIN", "USERS_MANAGE")).toBe(true);
    expect(hasPermission("ADMIN", "SLABS_ADJUST")).toBe(true);
    expect(hasPermission("ADMIN", "AUDIT_VIEW")).toBe(true);
  });

  it("gives IT technical audit and staff messaging only", () => {
    expect(permissionsForRole("IT").sort()).toEqual([
      "AUDIT_VIEW",
      "STAFF_MESSAGES",
    ]);
  });
  it("limits clients to their portal", () =>
    expect(permissionsForRole("CLIENT")).toEqual(["CLIENT_PORTAL"]));
  it("restricts role assignment to administrators", () => {
    expect(hasPermission("IT", "USERS_MANAGE")).toBe(false);
    expect(hasPermission("WAREHOUSE", "USERS_MANAGE")).toBe(false);
    expect(hasPermission("OPERATOR", "USERS_MANAGE")).toBe(false);
    expect(hasPermission("SHOP_SALES", "USERS_MANAGE")).toBe(false);
  });

  it("lets WAREHOUSE create slabs but not OPERATOR", () => {
    expect(hasPermission("WAREHOUSE", "SLABS_CREATE")).toBe(true);
    expect(hasPermission("OPERATOR", "SLABS_CREATE")).toBe(false);
  });

  it("lets OPERATOR consume but not adjust", () => {
    expect(hasPermission("OPERATOR", "SLABS_CONSUME")).toBe(true);
    expect(hasPermission("OPERATOR", "SLABS_ADJUST")).toBe(false);
  });

  it("keeps WAREHOUSE to storage, not production", () => {
    expect(hasPermission("WAREHOUSE", "SLABS_CONSUME")).toBe(false);
    expect(hasPermission("WAREHOUSE", "JOBS_VIEW")).toBe(false);
    expect(hasPermission("WAREHOUSE", "SLABS_CREATE")).toBe(true);
  });

  it("gives ACCOUNTANT finance but not production or user admin", () => {
    expect(hasPermission("ACCOUNTANT", "FINANCE_MANAGE")).toBe(true);
    expect(hasPermission("ACCOUNTANT", "TAX_MANAGE")).toBe(true);
    expect(hasPermission("ACCOUNTANT", "QUOTES_VIEW")).toBe(true);
    expect(hasPermission("ACCOUNTANT", "JOBS_MANAGE")).toBe(false);
    expect(hasPermission("ACCOUNTANT", "USERS_MANAGE")).toBe(false);
    expect(hasPermission("ACCOUNTANT", "DIVIDENDS_MANAGE")).toBe(false);
  });
});

describe("permissionsForRole", () => {
  it("limits project changes to administrators", () => {
    expect(hasPermission("OPERATOR", "JOBS_VIEW")).toBe(true);
    for (const role of [
      "ADMIN",
      "IT",
      "CLIENT",
      "SHOP_SALES",
      "WAREHOUSE",
      "OPERATOR",
      "ACCOUNTANT",
    ] as const)
      expect(hasPermission(role, "JOBS_MANAGE")).toBe(role === "ADMIN");
  });
  it("returns a non-empty list for each role", () => {
    for (const role of [
      "ADMIN",
      "IT",
      "SHOP_SALES",
      "WAREHOUSE",
      "OPERATOR",
      "ACCOUNTANT",
    ] as const) {
      expect(permissionsForRole(role).length).toBeGreaterThan(0);
    }
  });
});
