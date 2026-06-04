import type { UserRole } from "@/generated/prisma";

// Role-based permission map. The single source of truth for what each role may
// do. Enforced server-side (services / API / server actions); UI hiding is only
// a convenience on top of this.
// Clearance model:
//  - ADMIN: everything (incl. changing user roles).
//  - IT: same system access as ADMIN.
//  - WAREHOUSE: storage/inventory only — no production, quotes, or finance.
//  - OPERATOR: production only — jobs + consuming stock + patterns.
//  - SHOP_SALES: quotes, customers, orders, calculator; views slabs/jobs.
//  - ACCOUNTANT: finance + tax + read access to quotes/orders/customers/stock.
export const PERMISSIONS = {
  USERS_MANAGE: ["ADMIN", "IT"],
  SETTINGS_MANAGE: ["ADMIN", "IT"],

  SLABS_VIEW: ["ADMIN", "IT", "WAREHOUSE", "OPERATOR", "SHOP_SALES", "ACCOUNTANT"],
  SLABS_CREATE: ["ADMIN", "IT", "WAREHOUSE"],
  SLABS_EDIT: ["ADMIN", "IT", "WAREHOUSE"],
  SLABS_CONSUME: ["ADMIN", "IT", "OPERATOR"], // consuming stock into a job is production
  SLABS_ADJUST: ["ADMIN", "IT"],
  SLABS_EXPORT: ["ADMIN", "IT", "WAREHOUSE"],

  PATTERNS_VIEW: ["ADMIN", "IT", "SHOP_SALES", "OPERATOR"],
  PATTERNS_MANAGE: ["ADMIN", "IT"],

  QUOTES_VIEW: ["ADMIN", "IT", "SHOP_SALES", "ACCOUNTANT"],
  QUOTES_CREATE: ["ADMIN", "IT", "SHOP_SALES"],
  QUOTES_ACCEPT: ["ADMIN", "IT", "SHOP_SALES"],

  JOBS_VIEW: ["ADMIN", "IT", "OPERATOR", "SHOP_SALES"],
  JOBS_MANAGE: ["ADMIN", "IT", "OPERATOR"],

  CUSTOMERS_VIEW: ["ADMIN", "IT", "SHOP_SALES", "ACCOUNTANT"],
  CUSTOMERS_MANAGE: ["ADMIN", "IT", "SHOP_SALES"],

  AUDIT_VIEW: ["ADMIN", "IT"],

  FINANCE_VIEW: ["ADMIN", "IT", "ACCOUNTANT"],
  FINANCE_MANAGE: ["ADMIN", "IT", "ACCOUNTANT"],
  ACCOUNTING_VIEW: ["ADMIN", "IT", "ACCOUNTANT"],
  ACCOUNTING_MANAGE: ["ADMIN", "IT", "ACCOUNTANT"],
  PERIOD_CLOSE: ["ADMIN", "IT", "ACCOUNTANT"],
  TAX_VIEW: ["ADMIN", "IT", "ACCOUNTANT"],
  TAX_MANAGE: ["ADMIN", "IT", "ACCOUNTANT"],
  DIVIDENDS_MANAGE: ["ADMIN", "IT"], // owner / system admin only
} as const satisfies Record<string, readonly UserRole[]>;

export type Permission = keyof typeof PERMISSIONS;
