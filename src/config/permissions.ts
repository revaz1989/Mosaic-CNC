import type { UserRole } from "@/generated/prisma";

// Role-based permission map. The single source of truth for what each role may
// do. Enforced server-side (services / API / server actions); UI hiding is only
// a convenience on top of this.
// Clearance model:
//  - ADMIN: everything (incl. changing user roles).
//  - IT: technical audit and internal messages. CLIENT: scoped portal only.
//  - WAREHOUSE: storage/inventory only — no production, quotes, or finance.
//  - OPERATOR: production only — jobs + consuming stock + patterns.
//  - SHOP_SALES: quotes, customers, orders, calculator; views slabs/jobs.
//  - ACCOUNTANT: finance + tax + read access to quotes/orders/customers/stock.
export const PERMISSIONS = {
  STAFF_MESSAGES: [
    "ADMIN",
    "IT",
    "WAREHOUSE",
    "OPERATOR",
    "SHOP_SALES",
    "ACCOUNTANT",
  ],
  STOCK_COSTS_VIEW: ["ADMIN", "WAREHOUSE", "ACCOUNTANT"],
  CLIENT_PORTAL: ["ADMIN", "CLIENT"],
  USERS_MANAGE: ["ADMIN"],
  SETTINGS_MANAGE: ["ADMIN"],

  SLABS_VIEW: ["ADMIN", "WAREHOUSE", "OPERATOR", "SHOP_SALES", "ACCOUNTANT"],
  SLABS_CREATE: ["ADMIN", "WAREHOUSE"],
  SLABS_EDIT: ["ADMIN", "WAREHOUSE"],
  SLABS_CONSUME: ["ADMIN", "OPERATOR"], // consuming stock into a job is production
  SLABS_ADJUST: ["ADMIN"],
  SLABS_EXPORT: ["ADMIN", "WAREHOUSE"],

  PATTERNS_VIEW: ["ADMIN", "SHOP_SALES", "OPERATOR"],
  PATTERNS_MANAGE: ["ADMIN"],

  QUOTES_VIEW: ["ADMIN", "SHOP_SALES", "ACCOUNTANT"],
  QUOTES_CREATE: ["ADMIN", "SHOP_SALES"],
  QUOTES_ACCEPT: ["ADMIN", "SHOP_SALES"],

  JOBS_VIEW: ["ADMIN", "OPERATOR", "SHOP_SALES"],
  JOBS_MANAGE: ["ADMIN", "OPERATOR"],

  CUSTOMERS_VIEW: ["ADMIN", "SHOP_SALES", "ACCOUNTANT"],
  CUSTOMERS_MANAGE: ["ADMIN", "SHOP_SALES"],

  AUDIT_VIEW: ["ADMIN", "IT"],

  FINANCE_VIEW: ["ADMIN", "ACCOUNTANT"],
  FINANCE_MANAGE: ["ADMIN", "ACCOUNTANT"],
  ACCOUNTING_VIEW: ["ADMIN", "ACCOUNTANT"],
  ACCOUNTING_MANAGE: ["ADMIN", "ACCOUNTANT"],
  PERIOD_CLOSE: ["ADMIN", "ACCOUNTANT"],
  TAX_VIEW: ["ADMIN", "ACCOUNTANT"],
  TAX_MANAGE: ["ADMIN", "ACCOUNTANT"],
  DIVIDENDS_MANAGE: ["ADMIN"], // owner / system admin only
} as const satisfies Record<string, readonly UserRole[]>;

export type Permission = keyof typeof PERMISSIONS;
