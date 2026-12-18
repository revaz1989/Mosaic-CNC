import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { UserRole } from "@/generated/prisma";
import { navigationForRole, NAV_SECTIONS } from "./nav";

function paths(role: UserRole) {
  return navigationForRole(role).flatMap(({ items }) =>
    items.map(({ href }) => href),
  );
}

describe("workshop navigation", () => {
  it("places five daily destinations before secondary groups", () => {
    expect(navigationForRole("ADMIN")[0].items.map(({ href }) => href)).toEqual(
      [
        "/dashboard",
        "/calculator",
        "/orders",
        "/production/jobs",
        "/inventory/slabs",
      ],
    );
    expect(paths("SHOP_SALES")).not.toContain("/patterns");
    expect(paths("OPERATOR")).toContain("/patterns");
    expect(paths("OPERATOR")).not.toContain("/calculator");
  });

  it("keeps client, technical and finance workspaces separate", () => {
    expect(paths("CLIENT")).toEqual([]);
    expect(paths("IT")).toEqual([
      "/dashboard",
      "/settings/users",
      "/settings/audit",
    ]);
    expect(paths("WAREHOUSE")).toEqual([
      "/dashboard",
      "/inventory/slabs",
      "/settings/users",
    ]);
    expect(paths("ACCOUNTANT")).toContain("/finance");
    expect(paths("SHOP_SALES")).not.toContain("/finance");
    expect(paths("ACCOUNTANT")).not.toContain("/production/jobs");
  });

  it("links each destination once and only to a real page", () => {
    const routes = NAV_SECTIONS.flatMap(({ items }) =>
      items.map(({ href }) => href),
    );
    expect(new Set(routes).size).toBe(routes.length);
    for (const route of routes) {
      expect(
        existsSync(join("src/app/[locale]/(app)", route, "page.tsx")),
        route,
      ).toBe(true);
    }
  });
});
