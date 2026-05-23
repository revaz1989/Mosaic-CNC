import type { UserRole } from "@/generated/prisma";

// Role-based permission map. The single source of truth for what each role may
// do. Enforced server-side (services / API / server actions); UI hiding is only
// a convenience on top of this.
export const PERMISSIONS = {
  USERS_MANAGE: ["ADMIN"],
  SETTINGS_MANAGE: ["ADMIN"],

  SLABS_VIEW: ["ADMIN", "WAREHOUSE", "OPERATOR", "SHOP_SALES"],
  SLABS_CREATE: ["ADMIN", "WAREHOUSE"],
  SLABS_EDIT: ["ADMIN", "WAREHOUSE"],
  SLABS_CONSUME: ["ADMIN", "WAREHOUSE", "OPERATOR"],
  SLABS_ADJUST: ["ADMIN"],
  SLABS_EXPORT: ["ADMIN", "WAREHOUSE"],

  PATTERNS_VIEW: ["ADMIN", "SHOP_SALES", "WAREHOUSE", "OPERATOR"],
  PATTERNS_MANAGE: ["ADMIN"],

  QUOTES_VIEW: ["ADMIN", "SHOP_SALES"],
  QUOTES_CREATE: ["ADMIN", "SHOP_SALES"],
  QUOTES_ACCEPT: ["ADMIN", "SHOP_SALES"],

  JOBS_VIEW: ["ADMIN", "OPERATOR", "WAREHOUSE", "SHOP_SALES"],
  JOBS_MANAGE: ["ADMIN", "OPERATOR"],

  CUSTOMERS_VIEW: ["ADMIN", "SHOP_SALES"],
  CUSTOMERS_MANAGE: ["ADMIN", "SHOP_SALES"],

  AUDIT_VIEW: ["ADMIN"],
} as const satisfies Record<string, readonly UserRole[]>;

export type Permission = keyof typeof PERMISSIONS;
