import type { Permission } from "@/config/permissions";

export interface NavItem {
  /** Path without the locale prefix, e.g. "/dashboard". */
  href: string;
  /** i18n message key for the label. */
  labelKey: string;
  /** lucide-react icon name (mapped in the sidebar). */
  icon: string;
  /** Permission required to see this item. Undefined = any signed-in user. */
  permission?: Permission;
}

export interface NavSection {
  /** Optional i18n key for a section heading. */
  titleKey?: string;
  items: NavItem[];
}

// Routes that exist today. New sections (inventory, patterns, production, CRM)
// are added as each phase ships so the sidebar never links to a page that 404s.
export const NAV_SECTIONS: NavSection[] = [
  {
    items: [
      { href: "/dashboard", labelKey: "nav.dashboard", icon: "LayoutDashboard" },
      { href: "/messages", labelKey: "nav.messages", icon: "MessageSquare" },
    ],
  },
  {
    titleKey: "nav.inventory",
    items: [
      { href: "/inventory/slabs", labelKey: "nav.slabs", icon: "Layers", permission: "SLABS_VIEW" },
      { href: "/inventory/scan", labelKey: "nav.scan", icon: "ScanLine", permission: "SLABS_VIEW" },
      { href: "/inventory/labels", labelKey: "nav.labels", icon: "Tags", permission: "SLABS_VIEW" },
      { href: "/inventory/groups", labelKey: "nav.groups", icon: "Boxes", permission: "SLABS_VIEW" },
      { href: "/inventory/materials", labelKey: "nav.materials", icon: "Gem", permission: "SLABS_VIEW" },
      { href: "/inventory/suppliers", labelKey: "nav.suppliers", icon: "Truck", permission: "SLABS_VIEW" },
      { href: "/inventory/consumables", labelKey: "nav.consumables", icon: "Droplets", permission: "SLABS_VIEW" },
    ],
  },
  {
    titleKey: "nav.costing",
    items: [
      { href: "/calculator", labelKey: "nav.calculator", icon: "Calculator", permission: "QUOTES_CREATE" },
      { href: "/quotes", labelKey: "nav.quotes", icon: "FileText", permission: "QUOTES_VIEW" },
      { href: "/patterns", labelKey: "nav.patterns", icon: "Shapes", permission: "PATTERNS_VIEW" },
    ],
  },
  {
    titleKey: "nav.sales",
    items: [
      { href: "/customers", labelKey: "nav.customers", icon: "Contact", permission: "CUSTOMERS_VIEW" },
      { href: "/orders", labelKey: "nav.orders", icon: "ClipboardList", permission: "QUOTES_VIEW" },
    ],
  },
  {
    titleKey: "nav.finance",
    items: [
      { href: "/finance", labelKey: "nav.financeOverview", icon: "Wallet", permission: "FINANCE_VIEW" },
      { href: "/finance/revenue", labelKey: "nav.revenue", icon: "TrendingUp", permission: "FINANCE_VIEW" },
      { href: "/finance/expenses", labelKey: "nav.expenses", icon: "Receipt", permission: "FINANCE_VIEW" },
      { href: "/finance/payroll", labelKey: "nav.payroll", icon: "Users", permission: "FINANCE_VIEW" },
      { href: "/finance/dividends", labelKey: "nav.dividends", icon: "Coins", permission: "TAX_VIEW" },
      { href: "/finance/assets", labelKey: "nav.assets", icon: "Building2", permission: "FINANCE_VIEW" },
      { href: "/finance/accounts", labelKey: "nav.accounts", icon: "BookOpen", permission: "ACCOUNTING_VIEW" },
      { href: "/finance/journal", labelKey: "nav.journal", icon: "BookMarked", permission: "ACCOUNTING_VIEW" },
      { href: "/finance/opening-balances", labelKey: "nav.openingBalances", icon: "Scale", permission: "ACCOUNTING_VIEW" },
      { href: "/finance/exchange-rates", labelKey: "nav.exchangeRates", icon: "RefreshCw", permission: "ACCOUNTING_VIEW" },
      { href: "/finance/periods", labelKey: "nav.periods", icon: "CalendarDays", permission: "ACCOUNTING_VIEW" },
      { href: "/finance/reports", labelKey: "nav.accountingReports", icon: "TableProperties", permission: "ACCOUNTING_VIEW" },
      { href: "/finance/taxes", labelKey: "nav.taxReturns", icon: "Landmark", permission: "TAX_VIEW" },
      { href: "/finance/summary", labelKey: "nav.summary", icon: "PieChart", permission: "TAX_VIEW" },
    ],
  },
  {
    titleKey: "nav.production",
    items: [
      { href: "/production/jobs", labelKey: "nav.jobs", icon: "Factory", permission: "JOBS_VIEW" },
    ],
  },
  {
    titleKey: "nav.settings",
    items: [
      {
        href: "/settings/users",
        labelKey: "nav.users",
        icon: "Users",
      },
      {
        href: "/settings/company",
        labelKey: "nav.company",
        icon: "Building2",
        permission: "SETTINGS_MANAGE",
      },
      {
        href: "/settings/costing",
        labelKey: "nav.costingRates",
        icon: "SlidersHorizontal",
        permission: "SETTINGS_MANAGE",
      },
      {
        href: "/settings/machine",
        labelKey: "nav.machineProfile",
        icon: "Wrench",
        permission: "SETTINGS_MANAGE",
      },
      {
        href: "/settings/finance",
        labelKey: "nav.taxRates",
        icon: "Landmark",
        permission: "SETTINGS_MANAGE",
      },
      {
        href: "/settings/audit",
        labelKey: "nav.audit",
        icon: "ScrollText",
        permission: "AUDIT_VIEW",
      },
    ],
  },
];
