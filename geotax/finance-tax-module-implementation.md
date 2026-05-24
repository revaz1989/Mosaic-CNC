# Finance & Tax Accounting Module — Implementation Plan

**Project:** Stone Mosaic ERP (waterjet stone-mosaic workshop)
**Module:** `finance` — automated financial + Georgian-tax accounting
**Entity profile:** Georgian **LLC (შპს)**, expected annual turnover **> 100,000 GEL**
**Status:** PLANNED (design only — no code shipped yet). Phases 0–4 of the ERP + audit log are complete.
**Reference law:** `geotax/taxgeo.md` (full Georgian Tax Code — საგადასახადო კოდექსი). Article numbers below cite that file.
**Date:** 2026-05-24

---

## 0. Read this first — disclaimer & guardrails

- This module is **decision-support**, not a substitute for a licensed accountant or for filing on **rs.ge** (Revenue Service). It computes *estimates* of profit and tax so the owner always knows roughly where things stand.
- **A licensed Georgian accountant must validate every formula here before any number is used to file a return.** I am not a tax advisor; tax law changes (the code carries amendments through 2025) and the Revenue Service's methodology has nuances (rounding, timing, exemptions) this plan cannot fully capture.
- Therefore: **every rate, threshold and divisor is a stored setting, never hard-coded.** When a rate changes, the owner edits a setting — no redeploy. Each setting documents the article it came from and a "verify current value" note.
- The module does **not** auto-file to rs.ge (no official public API in scope). It produces the numbers + deadlines; a human transcribes them into rs.ge. A future rs.ge integration is listed under Open Questions.
- Statutory bookkeeping (IFRS/IFRS-for-SMEs) stays with the accountant. This module is a pragmatic cash/accrual ledger tuned to *this* workshop's reality.

---

## 1. The Georgian tax reality for this LLC (what the module must model)

The single most important fact, and the thing a generic "profit × tax%" tool gets wrong:

> **Georgia taxes _distributed_ profit, not earned profit (the "Estonian model").** An LLC pays **no profit tax on money it keeps and reinvests.** Profit tax is triggered only when profit leaves the company as a dividend, or on a handful of "deemed distribution" events (non-business spending, gifts, over-limit representation).

So the module separates two very different numbers:

1. **Management profit** = real revenue − real expenses. Answers the owner's question *"how much did the business actually make?"* This is NOT a tax base by itself.
2. **Tax liabilities** = VAT (monthly) + payroll taxes (monthly) + profit tax (only when distributing) + property tax (annual). Each has its own base and timing.

### 1.1 Taxes that apply to this company

| Tax | Rate | Base | Period / deadline | Article |
|-----|------|------|-------------------|---------|
| **VAT (დღგ)** | **18%** | Value added (output VAT − deductible input VAT) | Monthly; declare + pay by **15th of next month** | Art. 166, 167, 168 |
| **Profit tax / CIT (მოგების გადასახადი)** | **15%** | *Distributed* profit + deemed distributions, **grossed up ÷ 0.85** | Monthly, **only when a taxable event occurs**; by 15th of next month | Art. 97, 98, 98¹ |
| **Dividend withholding** | **5%** | Dividend paid to an individual / non-resident (withheld at source) | At distribution | Art. 130 |
| **Personal income tax (PIT) on salary** | **20%** | Gross salary (employer withholds as tax agent) | Monthly; by 15th of next month | Art. 81 |
| **Pension (funded)** | **2% + 2% (+ state 2/1/0%)** | Gross salary | Monthly with payroll | *Law on Funded Pension* (not the Tax Code) |
| **Property tax (ქონების გადასახადი)** | **up to 1%** | Average annual book residual value of fixed assets | Annual (local tax) | Art. 201, 202 |

### 1.2 VAT — mandatory here

- Registration is **mandatory** once VAT-taxable turnover exceeds **100,000 GEL over any continuous 12 calendar months**; you must register within **2 working days** of crossing it (Art. 165 §1–2). Since this LLC expects > 100k GEL, **it must be (or become) VAT-registered.**
- VAT period = calendar month (Art. 167). Declaration + payment by the **15th** (Art. 168).
- **Reverse charge (უკუდაბეგვრა, Art. 161):** when you buy a service from a non-resident with no Georgian establishment (e.g. foreign software, design, advertising), *you* self-assess 18% VAT on that payment and report it. The module must flag non-resident-service expenses for reverse-charge handling.
- VAT you pay on business purchases (input VAT) is generally creditable against output VAT — so the module tracks input VAT per expense and nets it monthly.

### 1.3 Profit tax — the Estonian model in detail

Taxable objects for a resident LLC (Art. 97 §1):
- (a) **Distributed profit** — dividends to partners (Art. 98¹).
- (b) **Expenses not related to economic activity** — undocumented spend, personal spend, etc. (Art. 98²).
- (c) **Free supplies / gifts** — goods, services or money given away.
- (d) **Representation expenses above the legal cap.**

Rate = **15%** (Art. 98 §1). Critical mechanic — **the base is grossed up**: taxable amount = payment ÷ 0.85 (Art. 97 §10). So the effective rate on a net distribution is 15 ⁄ 85 ≈ **17.647%**.

**Dividends paid to another Georgian company are exempt** (Art. 98¹ §2(c); Art. 130 §2) — no cascade. Relevant only if this LLC is ever owned through a holding company.

**Worked example — owner draws a 10,000 GEL dividend (individual shareholder):**
- Corporate profit tax = 10,000 × 15 ⁄ 85 = **1,764.71 GEL** (company pays to budget).
- Dividend withholding = 10,000 × 5% = **500 GEL** (withheld; owner receives 9,500).
- **Total tax to extract 10,000 GEL of profit ≈ 2,264.71 GEL**; total cash leaving the company = 11,764.71 GEL.
- Money kept in the company and reinvested = **0 profit tax.**

This example is exactly the "how much will I owe if I pay myself X?" calculator the owner asked for (§9.2).

### 1.4 What does NOT apply (so we don't build it)
- **Small Business 1%-turnover regime** — only for *individual entrepreneurs* (not LLCs). An LLC cannot use it. Note it so the owner understands why their company isn't on 1%.
- Gambling / oil-and-gas / bank special rates (Art. 98 §2,4–6) — not this business.

---

## 2. Design principle: estimates vs. actuals

The ERP today stores **estimates** (a `Quote.quotedPrice`, a costing breakdown). `Order` carries no money; there is **no record of real cash in or out.** Tax needs **actuals**.

So the finance module introduces an **actuals ledger** that lives beside the existing estimate data:
- Quotes/orders/costing remain the *estimating* side (unchanged).
- New revenue/expense/payroll/dividend records are the *actuals* side (source of truth for profit & tax).
- The two are linked (an order can *seed* a revenue entry) but never conflated. A quote being "accepted" does not mean cash was received.

---

## 3. Data model (new Prisma models)

Conventions to follow (already used across the repo): money = `Decimal @db.Decimal(12, 2)`, percentages = `Decimal @db.Decimal(6, 3)`, all arithmetic via `src/lib/decimal.ts`, sequential human codes via the `Counter` table + `src/lib/codes.ts`, optimistic concurrency via `version Int` on editable rows, audit via `recordAudit`.

```prisma
enum FinanceEntryType { REVENUE EXPENSE }

enum ExpenseCategory {
  MATERIAL          // slabs, stone (links to inventory cost)
  CONSUMABLE        // garnet, parts, abrasives
  SALARY            // payroll (mirrors PayrollRun)
  RENT
  UTILITIES
  SERVICES          // local services
  SERVICES_NONRES   // non-resident services -> reverse-charge VAT (Art.161)
  FIXED_ASSET       // capex -> property-tax base (Art.202)
  REPRESENTATION    // capped for CIT (Art.97 §1(d))
  TAX               // taxes paid
  OTHER
}

enum FinanceDocStatus { DRAFT CONFIRMED CANCELLED }
enum TaxReturnType    { VAT PAYROLL CIT PROPERTY }
enum TaxReturnStatus  { DRAFT READY FILED PAID }
enum DividendRecipientType { INDIVIDUAL_RESIDENT NON_RESIDENT GE_COMPANY STATE }

// --- Revenue (actual money earned/invoiced) ---
model RevenueEntry {
  id            String   @id @default(cuid())
  docNumber     String   @unique          // INV-YY-NNNNNN via Counter
  date          DateTime
  customerId    String?
  orderId       String?                    // optional link to an existing Order
  description   String?
  currency      String   @default("GEL")
  netAmount     Decimal  @db.Decimal(12, 2)
  vatRate       Decimal  @db.Decimal(6, 3) @default(18)
  vatAmount     Decimal  @db.Decimal(12, 2) @default(0)
  grossAmount   Decimal  @db.Decimal(12, 2)
  isVatExempt   Boolean  @default(false)   // Art.170-172 exemptions
  isExport      Boolean  @default(false)   // 0% but counts toward threshold
  receivedAt    DateTime?                  // cash actually received (cash-basis view)
  status        FinanceDocStatus @default(CONFIRMED)
  createdById   String?
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
  version       Int      @default(1)
  customer      Customer? @relation(fields: [customerId], references: [id])
  order         Order?    @relation(fields: [orderId], references: [id])

  @@index([date]) @@index([customerId]) @@index([orderId]) @@index([status])
}

// --- Expense (actual money spent) ---
model ExpenseEntry {
  id              String   @id @default(cuid())
  docNumber       String   @unique          // EXP-YY-NNNNNN
  date            DateTime
  supplierId      String?
  category        ExpenseCategory
  description     String?
  currency        String   @default("GEL")
  netAmount       Decimal  @db.Decimal(12, 2)
  vatRate         Decimal  @db.Decimal(6, 3) @default(18)
  inputVatAmount  Decimal  @db.Decimal(12, 2) @default(0)
  grossAmount     Decimal  @db.Decimal(12, 2)
  vatDeductible   Boolean  @default(true)    // can we credit the input VAT?
  isBusinessRelated Boolean @default(true)   // false -> CIT deemed distribution (Art.98²)
  reverseCharge   Boolean  @default(false)   // SERVICES_NONRES -> self-assessed VAT (Art.161)
  documentRef     String?                    // invoice/waybill number
  slabId          String?                    // optional link when buying stone
  status          FinanceDocStatus @default(CONFIRMED)
  createdById     String?
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt
  version         Int      @default(1)
  supplier        Supplier? @relation(fields: [supplierId], references: [id])

  @@index([date]) @@index([category]) @@index([supplierId]) @@index([status])
}

// --- Payroll ---
model Employee {
  id              String   @id @default(cuid())
  name            String
  personalNo      String?                    // 11-digit ID (store with care)
  position        String?
  grossSalary     Decimal  @db.Decimal(12, 2) @default(0)
  pensionOptIn    Boolean  @default(true)     // funded-pension participant
  isActive        Boolean  @default(true)
  startedAt       DateTime?
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt
  version         Int      @default(1)
  payslips        Payslip[]
}

model PayrollRun {
  id          String   @id @default(cuid())
  period      String                          // "YYYY-MM"
  status      FinanceDocStatus @default(DRAFT)
  totalGross  Decimal  @db.Decimal(12, 2) @default(0)
  totalPit    Decimal  @db.Decimal(12, 2) @default(0)
  totalPensionEmp  Decimal @db.Decimal(12,2) @default(0)
  totalPensionEr   Decimal @db.Decimal(12,2) @default(0)
  totalNet    Decimal  @db.Decimal(12, 2) @default(0)
  createdAt   DateTime @default(now())
  payslips    Payslip[]
  @@unique([period])
}

model Payslip {
  id            String   @id @default(cuid())
  payrollRunId  String
  employeeId    String
  grossSalary   Decimal  @db.Decimal(12, 2)
  pitAmount     Decimal  @db.Decimal(12, 2)   // 20% (Art.81)
  pensionEmp    Decimal  @db.Decimal(12, 2)   // 2% employee
  pensionEr     Decimal  @db.Decimal(12, 2)   // 2% employer
  netPay        Decimal  @db.Decimal(12, 2)
  run           PayrollRun @relation(fields: [payrollRunId], references: [id], onDelete: Cascade)
  employee      Employee   @relation(fields: [employeeId], references: [id])
  @@unique([payrollRunId, employeeId])
}

// --- Dividends / distributions (CIT trigger) ---
model DividendDistribution {
  id              String   @id @default(cuid())
  docNumber       String   @unique           // DIV-YY-NNNNNN
  date            DateTime
  recipientType   DividendRecipientType @default(INDIVIDUAL_RESIDENT)
  recipientName   String?
  netDividend     Decimal  @db.Decimal(12, 2) // amount distributed
  citAmount       Decimal  @db.Decimal(12, 2) // netDividend × 15/85
  withholdingAmount Decimal @db.Decimal(12, 2) // 5% (0 for GE_COMPANY/STATE)
  status          FinanceDocStatus @default(DRAFT)
  createdById     String?
  createdAt       DateTime @default(now())
}

// --- Fixed assets (property-tax base) ---
model FixedAsset {
  id              String   @id @default(cuid())
  name            String
  acquiredAt      DateTime
  cost            Decimal  @db.Decimal(12, 2)
  bookValue       Decimal  @db.Decimal(12, 2) // current residual
  isRealEstate    Boolean  @default(false)
  isActive        Boolean  @default(true)
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt
}

// --- Computed tax periods / returns ---
model TaxReturn {
  id          String   @id @default(cuid())
  type        TaxReturnType
  period      String                          // "YYYY-MM" (or "YYYY" for PROPERTY)
  status      TaxReturnStatus @default(DRAFT)
  computed    Json                            // full breakdown snapshot
  amountDue   Decimal  @db.Decimal(12, 2) @default(0)
  dueDate     DateTime
  filedAt     DateTime?
  paidAt      DateTime?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  @@unique([type, period])
  @@index([status]) @@index([dueDate])
}
```

Back-relations to add on existing models: `Customer.revenues RevenueEntry[]`, `Order.revenues RevenueEntry[]`, `Supplier.expenses ExpenseEntry[]`. One additive migration (`phase5_finance`), no destructive changes — consistent with how every prior phase migrated.

### 3.1 Tax settings (no new table — reuse `AppSetting`)

Mirror `settings.service.ts` exactly. Add a `taxSettings` key parsed by a zod schema with defaults, each documented with its article:

```ts
// src/lib/tax/tax-settings.schema.ts
export const taxSettingsSchema = z.object({
  currency:           z.string().default("GEL"),
  vatRate:            z.number().default(18),     // Art.166
  vatThreshold:       z.number().default(100000), // Art.165
  citRate:            z.number().default(15),     // Art.98
  citGrossUpDivisor:  z.number().default(0.85),   // Art.97 §10
  dividendWhtRate:    z.number().default(5),      // Art.130
  pitRate:            z.number().default(20),     // Art.81
  pensionEmployeeRate:z.number().default(2),      // Funded Pension law
  pensionEmployerRate:z.number().default(2),
  propertyTaxRate:    z.number().default(1),      // Art.202 (max)
  representationCapPercent: z.number().default(1),// Art.97 §1(d) — VERIFY
});
```

---

## 4. Tax engine (pure functions — mirror `costing-engine.ts`)

New directory `src/lib/tax/`, all pure, decimal.js, fully unit-tested (the project's strongest safety net). No DB, safe on client & server — same contract as `computeCosting`.

- **`vat.ts`** — `computeVat({ outputVat, deductibleInputVat })` → `{ vatDue }`. Monthly: Σ revenue VAT − Σ deductible input VAT (+ reverse-charge self-assessed VAT both as output and, if creditable, input).
- **`payroll.ts`** — `computePayslip(gross, settings)` → `{ pit, pensionEmp, pensionEr, net }`.
  - `pit = gross × 20%`; `pensionEmp = gross × 2%`; `pensionEr = gross × 2%`; `net = gross − pit − pensionEmp`.
  - Implement the **state pension tier note** (2% ≤24k, 1% 24–60k, 0% >60k annually) as a documented TODO flag — it affects the *state's* contribution, not the company's cash, so it's display-only. **Verify with accountant.**
- **`cit.ts`** —
  - `citOnDistribution(net, settings) = net ÷ 0.85 × 15%` (Art.97 §10 + Art.98).
  - `citOnDeemedDistribution(nonBusinessExpenses + gifts + excessRepresentation)` same gross-up.
- **`dividend.ts`** — `dividendWht(net, recipientType)` → 5% for `INDIVIDUAL_RESIDENT`/`NON_RESIDENT`, **0%** for `GE_COMPANY`/`STATE` (Art.130 §2,6).
- **`property.ts`** — `propertyTax(avgAnnualBookValue, rate≤1%)` (Art.202).
- **`profit.ts`** — `managementProfit({ revenueNet, expenseNet })` → for the owner's P&L (not a tax base).

Each function returns **strings** (serialized decimals) like `CostingBreakdown` does, plus an i18n `warnings[]` array (e.g. `tax.warnNotVatRegistered`, `tax.warnRepresentationOverCap`).

---

## 5. Services & server actions

**Services** (`src/server/services/`, same style as `order.service.ts`): plain async fns, `prisma` from `@/lib/db`, `$transaction` for multi-row writes, codes via new `nextRevenueNumber/nextExpenseNumber/nextDividendNumber(tx)` in `src/lib/codes.ts`, `NotFoundError` from `@/lib/errors`, `recordAudit` on every mutation.
- `finance.service.ts` — CRUD revenue & expenses; P&L aggregation for a date range.
- `payroll.service.ts` — employees CRUD; `runPayroll(period)` (idempotent per period, like `acceptQuoteCreateOrder`).
- `dividend.service.ts` — create distribution (computes CIT + WHT), confirm.
- `tax.service.ts` — `computeVatReturn(period)`, `computePayrollReturn(period)`, `computeCitReturn(period)`, `computePropertyReturn(year)`; persist `TaxReturn` snapshots; `markFiled/markPaid`.
- `finance-dashboard.service.ts` — rolling 12-month turnover (VAT-threshold tracker), cash-in/out, taxes due + next deadline.

**Actions** (`src/server/actions/finance.ts`, `payroll.ts`, `tax.ts`): `"use server"`, permission check first, `revalidatePath`, redirects kept **outside** `try/catch` (the repo's `NEXT_REDIRECT` gotcha). Validate all input with zod (`src/lib/validation/finance.ts`).

---

## 6. RBAC additions (`src/config/permissions.ts`)

Add finance permissions. The owner is `ADMIN`. Recommended: introduce an **`ACCOUNTANT`** role so the owner can give a bookkeeper finance access without full admin (adds one value to the `UserRole` enum → one additive migration).

```ts
FINANCE_VIEW:    ["ADMIN", "ACCOUNTANT"],
FINANCE_MANAGE:  ["ADMIN", "ACCOUNTANT"],   // revenue/expense/payroll entry
TAX_VIEW:        ["ADMIN", "ACCOUNTANT"],
TAX_MANAGE:      ["ADMIN", "ACCOUNTANT"],    // mark filed/paid
DIVIDENDS_MANAGE:["ADMIN"],                  // distributions are owner-only
```
If adding a role is unwanted, gate everything to `ADMIN` only (zero migration). Server-enforced in every service/action; nav hiding is convenience only (matches the existing pattern).

---

## 7. UI, routes, navigation

Routes under `src/app/[locale]/(app)/finance/` (same shell, server components fetch + render, client components for forms — exactly like CRM):
- `/finance` — dashboard: management profit (period), cash in/out, **rolling-12-month turnover vs 100k threshold** with VAT-status banner, taxes due + next deadline.
- `/finance/revenue` — list + create; "import from order" helper.
- `/finance/expenses` — list + create; category, VAT, business-related, reverse-charge flags.
- `/finance/payroll` — employees + monthly run; per-employee payslip breakdown.
- `/finance/dividends` — distribution list + the "what will I owe?" calculator.
- `/finance/taxes` — monthly VAT & payroll returns, CIT events, annual property; each shows base, amount due, deadline, and a FILED/PAID toggle.
- `/settings/finance` — tax-rate settings form (mirror `costing-rates-form.tsx`, gated `SETTINGS_MANAGE`).

**Nav** (`src/config/nav.ts`): add a `nav.finance` section after "Sales":
```ts
{ titleKey: "nav.finance", items: [
  { href: "/finance",          labelKey: "nav.financeOverview", icon: "Wallet",    permission: "FINANCE_VIEW" },
  { href: "/finance/revenue",  labelKey: "nav.revenue",         icon: "TrendingUp", permission: "FINANCE_VIEW" },
  { href: "/finance/expenses", labelKey: "nav.expenses",        icon: "Receipt",    permission: "FINANCE_VIEW" },
  { href: "/finance/payroll",  labelKey: "nav.payroll",         icon: "Users",      permission: "FINANCE_MANAGE" },
  { href: "/finance/taxes",    labelKey: "nav.taxes",           icon: "Landmark",   permission: "TAX_VIEW" },
]},
```
Register the new lucide icons (`Wallet`, `TrendingUp`, `Receipt`, `Landmark`) in `app-sidebar.tsx`'s `ICONS` map.

---

## 8. Integration with existing data (automation, the owner's word)

- **Revenue from orders:** on an `Order`, a "Record revenue" action pre-fills a `RevenueEntry` from `Quote.quotedPrice` (net), computes 18% VAT, links `orderId`. Stays a *draft* until confirmed — accepting a quote never auto-creates cash.
- **Expenses from stone purchases:** when a `Slab` is received with `costAmount`, offer a one-click `ExpenseEntry` (category `MATERIAL`, links `slabId`). Keeps the material side of profit honest.
- **Cost vs. actual margin:** dashboard can compare estimated margin (from costing) against realized margin (revenue − expenses) per order — a genuinely useful management view, and a natural extension of the existing costing engine.

---

## 9. Reports & calculators (the owner's explicit asks)

### 9.1 "Total profit"
Management P&L for any period: revenue (net) − expenses (net, business-related) = operating profit; show VAT as a pass-through (not profit), payroll taxes as cost, and a clear note that **profit tax is only due on distribution.**

### 9.2 "How much will I need to pay in taxes?"
- **Monthly tax due** card: VAT (by 15th) + payroll PIT/pension (by 15th) + any CIT events.
- **Dividend planner:** owner enters a desired take-home; tool back-solves the gross dividend, **CIT (15/85)** and **5% WHT** (the §1.3 example), and shows total cash leaving the company. The headline feature.
- **Annual summary:** total VAT paid, payroll taxes, CIT, property tax; effective tax rate; reinvested-vs-distributed split.
- **VAT-threshold tracker:** rolling 12-month taxable turnover with a banner when near/over 100,000 GEL (Art.165) — for this company, confirms VAT-registered status and watches for deregistration eligibility (Art.165¹: below 100k for a full year).

---

## 10. Cross-cutting concerns

- **i18n:** add `finance.*`, `tax.*`, `nav.finance*` keys to **both** `messages/en.json` and `messages/ka.json`. `tests/i18n.test.ts` enforces ka/en key parity — keep it green. Georgian is the default UI; tax terms should use the official Georgian wording (დღგ, მოგების გადასახადი, საშემოსავლო, ქონების გადასახადი).
- **Money precision:** never floats. `Decimal(12,2)` storage, `src/lib/decimal.ts` `money()` for rounding, serialize to strings in DTOs. Define rounding direction with the accountant (RS typically rounds to the tetri).
- **Migrations:** one additive `phase5_finance` migration (+ a tiny one if adding `ACCOUNTANT`). Fresh-DB `migrate deploy` must still apply cleanly; Docker build unaffected.
- **Audit:** wire `recordAudit` into every finance/payroll/dividend/tax mutation (entityType `revenue`/`expense`/`payroll`/`dividend`/`taxReturn`). Finance data is the most sensitive in the app — the audit trail matters.
- **Privacy:** `Employee.personalNo` is sensitive PII. Store only if needed, never log it, never expose in client DTOs, ADMIN/ACCOUNTANT-only.

---

## 11. Phased rollout (ship → Codex review, per the project workflow)

Each phase ends with `pnpm verify` green (typecheck, lint, unit tests, build), a real-Postgres smoke, and a **plain-text Codex handoff in chat** (what shipped / test in UI / try to break / regressions) — same cadence as Phases 0–4. Stays deployable to Hetzner throughout.

- **F0 — Foundation (no UI risk):** `phase5_finance` migration; `taxSettings` (AppSetting + zod) + `/settings/finance` form; **`src/lib/tax/*` pure engine + exhaustive unit tests**; new code generators. *Engine correctness is locked before any UI exists.*
- **F1 — Ledger:** revenue + expense CRUD, list/detail, P&L report, order→revenue and slab→expense helpers.
- **F2 — VAT:** output/input VAT, reverse-charge flag, monthly VAT return, 100k threshold tracker + banner.
- **F3 — Payroll:** employees, monthly run, payslips (PIT + pension), payroll tax return.
- **F4 — Profit tax & dividends & property:** dividend distribution + planner (15/85 + 5%), deemed-distribution capture from non-business expenses, property-tax annual calc, annual tax summary + effective-rate dashboard.

Sequencing rationale: VAT and payroll are the recurring monthly obligations (most valuable first); CIT/dividends are periodic; everything depends on the F0 engine + ledger.

## 12. Test plan (what Codex verifies)

- **Engine unit tests (must be exhaustive):** VAT netting incl. reverse charge; payslip 20%/2%/2% and net; CIT gross-up (10,000 → 1,764.71); dividend WHT 5% vs 0% for GE company; property ≤1%; rounding edge cases; zero/negative guards.
- **UI/UX:** create revenue (VAT auto-computes), expense with non-resident reverse charge, run a month's payroll, plan a dividend and read total tax, mark a VAT return FILED/PAID, watch the threshold banner cross 100k.
- **Break it:** negative amounts; VAT on exempt sale; expense flagged non-business → appears in CIT deemed-distribution; non-ADMIN hitting `/finance/dividends`; ACCOUNTANT blocked from dividends; double-running payroll for one period (must be idempotent); confirm finance numbers never leak into the customer-facing quote print.
- **Regressions:** Phases 0–4 intact; `pnpm verify`; ka/en parity; fresh-DB `migrate deploy` applies all migrations incl. `phase5_finance`; Docker build; `/api/health`.

## 13. Open questions / owner decisions

1. **Accountant sign-off** — who validates the formulas (esp. CIT gross-up, pension tiers, representation cap) before filing? *Required before go-live.*
2. **Cash vs. accrual** — recognize revenue when invoiced or when paid? (`receivedAt` supports both; pick the default.)
3. **rs.ge** — manual transcription now; is a future rs.ge/API or fiscal-receipt integration wanted? (Out of current scope.)
4. **Fiscal receipts / waybills (ს.ფ., ზედნადები)** — does the workshop issue these, and should the module track them?
5. **Multi-currency** — schema carries `currency`; do you actually transact in non-GEL? If yes, FX-rate handling (NBG rate) is a follow-up.
6. **`ACCOUNTANT` role** — add it (delegate to a bookkeeper) or keep finance ADMIN-only?
7. **Representation-expense cap %** — confirm the exact current cap and base (Art.97 §1(d)); left as a setting pending confirmation.
8. **Opening balances** — starting cash/asset values to seed when the module goes live mid-year.

---

*Grounded in `geotax/taxgeo.md`: Art. 81 (PIT), 97/98/98¹/98² (profit tax), 130 (dividends), 161 (reverse charge), 165/165¹ (VAT registration), 166/167/168 (VAT rate/period/filing), 201/202 (property tax). Rates current to the code's 2025 amendments — re-verify before filing.*
