-- CreateEnum
CREATE TYPE "AccountType" AS ENUM ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE');

-- CreateEnum
CREATE TYPE "AccountNormalBalance" AS ENUM ('DEBIT', 'CREDIT');

-- CreateEnum
CREATE TYPE "AccountingPeriodStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "JournalEntryStatus" AS ENUM ('DRAFT', 'POSTED', 'REVERSED', 'VOID');

-- CreateTable
CREATE TABLE "AccountingCurrency" (
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "symbol" TEXT,
    "isBase" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "precision" INTEGER NOT NULL DEFAULT 2,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccountingCurrency_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "ExchangeRate" (
    "id" TEXT NOT NULL,
    "currencyCode" TEXT NOT NULL,
    "validOn" TIMESTAMP(3) NOT NULL,
    "rateToGel" DECIMAL(18,6) NOT NULL,
    "source" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExchangeRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountingAccount" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameI18n" JSONB,
    "type" "AccountType" NOT NULL,
    "normalBalance" "AccountNormalBalance" NOT NULL,
    "parentId" TEXT,
    "acceptsPostings" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccountingAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountingProject" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "parentId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccountingProject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountingPeriod" (
    "id" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "status" "AccountingPeriodStatus" NOT NULL DEFAULT 'OPEN',
    "closedById" TEXT,
    "closedAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccountingPeriod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JournalEntry" (
    "id" TEXT NOT NULL,
    "entryNumber" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "period" TEXT NOT NULL,
    "memo" TEXT,
    "status" "JournalEntryStatus" NOT NULL DEFAULT 'POSTED',
    "sourceType" TEXT NOT NULL DEFAULT 'MANUAL',
    "sourceId" TEXT,
    "sourceNumber" TEXT,
    "currencyCode" TEXT NOT NULL DEFAULT 'GEL',
    "exchangeRate" DECIMAL(18,6) NOT NULL DEFAULT 1,
    "postedById" TEXT,
    "postedAt" TIMESTAMP(3),
    "reversedEntryId" TEXT,
    "reversalReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JournalEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JournalLine" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "projectId" TEXT,
    "description" TEXT,
    "debit" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "credit" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "currencyCode" TEXT NOT NULL DEFAULT 'GEL',
    "foreignDebit" DECIMAL(14,2),
    "foreignCredit" DECIMAL(14,2),
    "exchangeRate" DECIMAL(18,6) NOT NULL DEFAULT 1,
    "quantity" DECIMAL(14,4),
    "partnerType" TEXT,
    "partnerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JournalLine_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ExchangeRate_currencyCode_validOn_key" ON "ExchangeRate"("currencyCode", "validOn");
CREATE INDEX "ExchangeRate_validOn_idx" ON "ExchangeRate"("validOn");
CREATE UNIQUE INDEX "AccountingAccount_code_key" ON "AccountingAccount"("code");
CREATE INDEX "AccountingAccount_type_idx" ON "AccountingAccount"("type");
CREATE INDEX "AccountingAccount_parentId_idx" ON "AccountingAccount"("parentId");
CREATE INDEX "AccountingAccount_isActive_idx" ON "AccountingAccount"("isActive");
CREATE UNIQUE INDEX "AccountingProject_code_key" ON "AccountingProject"("code");
CREATE INDEX "AccountingProject_parentId_idx" ON "AccountingProject"("parentId");
CREATE INDEX "AccountingProject_isActive_idx" ON "AccountingProject"("isActive");
CREATE UNIQUE INDEX "AccountingPeriod_period_key" ON "AccountingPeriod"("period");
CREATE INDEX "AccountingPeriod_status_idx" ON "AccountingPeriod"("status");
CREATE INDEX "AccountingPeriod_startDate_idx" ON "AccountingPeriod"("startDate");
CREATE UNIQUE INDEX "JournalEntry_entryNumber_key" ON "JournalEntry"("entryNumber");
CREATE INDEX "JournalEntry_date_idx" ON "JournalEntry"("date");
CREATE INDEX "JournalEntry_period_idx" ON "JournalEntry"("period");
CREATE INDEX "JournalEntry_status_idx" ON "JournalEntry"("status");
CREATE INDEX "JournalEntry_sourceType_sourceId_idx" ON "JournalEntry"("sourceType", "sourceId");
CREATE INDEX "JournalEntry_reversedEntryId_idx" ON "JournalEntry"("reversedEntryId");
CREATE INDEX "JournalLine_entryId_idx" ON "JournalLine"("entryId");
CREATE INDEX "JournalLine_accountId_idx" ON "JournalLine"("accountId");
CREATE INDEX "JournalLine_projectId_idx" ON "JournalLine"("projectId");
CREATE INDEX "JournalLine_partnerType_partnerId_idx" ON "JournalLine"("partnerType", "partnerId");

-- AddForeignKey
ALTER TABLE "ExchangeRate" ADD CONSTRAINT "ExchangeRate_currencyCode_fkey" FOREIGN KEY ("currencyCode") REFERENCES "AccountingCurrency"("code") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AccountingAccount" ADD CONSTRAINT "AccountingAccount_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "AccountingAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AccountingProject" ADD CONSTRAINT "AccountingProject_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "AccountingProject"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "JournalEntry" ADD CONSTRAINT "JournalEntry_reversedEntryId_fkey" FOREIGN KEY ("reversedEntryId") REFERENCES "JournalEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "JournalEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "AccountingAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "AccountingProject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Seed base currencies and a compact Georgian-style default chart.
INSERT INTO "AccountingCurrency" ("code", "name", "symbol", "isBase", "isActive", "precision", "updatedAt") VALUES
  ('GEL', 'Georgian Lari', '₾', true, true, 2, CURRENT_TIMESTAMP),
  ('USD', 'US Dollar', '$', false, true, 2, CURRENT_TIMESTAMP),
  ('EUR', 'Euro', '€', false, true, 2, CURRENT_TIMESTAMP)
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "AccountingAccount" ("id", "code", "name", "nameI18n", "type", "normalBalance", "acceptsPostings", "isActive", "updatedAt") VALUES
  ('acct_1000_cash', '1000', 'Cash and bank', '{"ka":"ნაღდი და ბანკი","en":"Cash and bank"}', 'ASSET', 'DEBIT', true, true, CURRENT_TIMESTAMP),
  ('acct_1100_ar', '1100', 'Accounts receivable', '{"ka":"დებიტორული დავალიანება","en":"Accounts receivable"}', 'ASSET', 'DEBIT', true, true, CURRENT_TIMESTAMP),
  ('acct_1200_inventory', '1200', 'Stone inventory', '{"ka":"ქვის მარაგი","en":"Stone inventory"}', 'ASSET', 'DEBIT', true, true, CURRENT_TIMESTAMP),
  ('acct_1210_consumables', '1210', 'Consumables inventory', '{"ka":"სახარჯი მასალების მარაგი","en":"Consumables inventory"}', 'ASSET', 'DEBIT', true, true, CURRENT_TIMESTAMP),
  ('acct_1300_wip', '1300', 'Work in progress', '{"ka":"დაუმთავრებელი წარმოება","en":"Work in progress"}', 'ASSET', 'DEBIT', true, true, CURRENT_TIMESTAMP),
  ('acct_1500_fixed_assets', '1500', 'Fixed assets', '{"ka":"ძირითადი საშუალებები","en":"Fixed assets"}', 'ASSET', 'DEBIT', true, true, CURRENT_TIMESTAMP),
  ('acct_1510_accum_depr', '1510', 'Accumulated depreciation', '{"ka":"დაგროვილი ცვეთა","en":"Accumulated depreciation"}', 'ASSET', 'CREDIT', true, true, CURRENT_TIMESTAMP),
  ('acct_2000_ap', '2000', 'Accounts payable', '{"ka":"კრედიტორული დავალიანება","en":"Accounts payable"}', 'LIABILITY', 'CREDIT', true, true, CURRENT_TIMESTAMP),
  ('acct_2100_vat_payable', '2100', 'VAT payable', '{"ka":"გადასახდელი დღგ","en":"VAT payable"}', 'LIABILITY', 'CREDIT', true, true, CURRENT_TIMESTAMP),
  ('acct_2110_vat_receivable', '2110', 'Input VAT receivable', '{"ka":"ჩასათვლელი დღგ","en":"Input VAT receivable"}', 'ASSET', 'DEBIT', true, true, CURRENT_TIMESTAMP),
  ('acct_2200_salary_payable', '2200', 'Salary payable', '{"ka":"გადასახდელი ხელფასი","en":"Salary payable"}', 'LIABILITY', 'CREDIT', true, true, CURRENT_TIMESTAMP),
  ('acct_2210_pit_payable', '2210', 'PIT payable', '{"ka":"საშემოსავლო გადასახადი","en":"PIT payable"}', 'LIABILITY', 'CREDIT', true, true, CURRENT_TIMESTAMP),
  ('acct_2220_pension_payable', '2220', 'Pension payable', '{"ka":"საპენსიო ვალდებულება","en":"Pension payable"}', 'LIABILITY', 'CREDIT', true, true, CURRENT_TIMESTAMP),
  ('acct_2300_cit_payable', '2300', 'Profit tax payable', '{"ka":"მოგების გადასახადი","en":"Profit tax payable"}', 'LIABILITY', 'CREDIT', true, true, CURRENT_TIMESTAMP),
  ('acct_2400_dividend_payable', '2400', 'Dividend payable', '{"ka":"გადასახდელი დივიდენდი","en":"Dividend payable"}', 'LIABILITY', 'CREDIT', true, true, CURRENT_TIMESTAMP),
  ('acct_3000_equity', '3000', 'Owner equity', '{"ka":"კაპიტალი","en":"Owner equity"}', 'EQUITY', 'CREDIT', true, true, CURRENT_TIMESTAMP),
  ('acct_4000_sales', '4000', 'Sales revenue', '{"ka":"რეალიზაციის შემოსავალი","en":"Sales revenue"}', 'REVENUE', 'CREDIT', true, true, CURRENT_TIMESTAMP),
  ('acct_4100_export_sales', '4100', 'Export revenue', '{"ka":"ექსპორტის შემოსავალი","en":"Export revenue"}', 'REVENUE', 'CREDIT', true, true, CURRENT_TIMESTAMP),
  ('acct_5000_cogs', '5000', 'Cost of goods sold', '{"ka":"რეალიზებული პროდუქციის თვითღირებულება","en":"Cost of goods sold"}', 'EXPENSE', 'DEBIT', true, true, CURRENT_TIMESTAMP),
  ('acct_5100_materials_exp', '5100', 'Materials expense', '{"ka":"მასალების ხარჯი","en":"Materials expense"}', 'EXPENSE', 'DEBIT', true, true, CURRENT_TIMESTAMP),
  ('acct_5200_salary_exp', '5200', 'Salary expense', '{"ka":"ხელფასის ხარჯი","en":"Salary expense"}', 'EXPENSE', 'DEBIT', true, true, CURRENT_TIMESTAMP),
  ('acct_5300_depr_exp', '5300', 'Depreciation expense', '{"ka":"ცვეთის ხარჯი","en":"Depreciation expense"}', 'EXPENSE', 'DEBIT', true, true, CURRENT_TIMESTAMP),
  ('acct_5400_utilities_exp', '5400', 'Utilities expense', '{"ka":"კომუნალური ხარჯი","en":"Utilities expense"}', 'EXPENSE', 'DEBIT', true, true, CURRENT_TIMESTAMP),
  ('acct_5500_rent_exp', '5500', 'Rent expense', '{"ka":"ქირის ხარჯი","en":"Rent expense"}', 'EXPENSE', 'DEBIT', true, true, CURRENT_TIMESTAMP),
  ('acct_5600_services_exp', '5600', 'Services expense', '{"ka":"მომსახურების ხარჯი","en":"Services expense"}', 'EXPENSE', 'DEBIT', true, true, CURRENT_TIMESTAMP),
  ('acct_5700_tax_exp', '5700', 'Tax expense', '{"ka":"გადასახადის ხარჯი","en":"Tax expense"}', 'EXPENSE', 'DEBIT', true, true, CURRENT_TIMESTAMP),
  ('acct_5800_repr_exp', '5800', 'Representation expense', '{"ka":"წარმომადგენლობითი ხარჯი","en":"Representation expense"}', 'EXPENSE', 'DEBIT', true, true, CURRENT_TIMESTAMP),
  ('acct_5900_other_exp', '5900', 'Other expense', '{"ka":"სხვა ხარჯი","en":"Other expense"}', 'EXPENSE', 'DEBIT', true, true, CURRENT_TIMESTAMP),
  ('acct_6100_fx_gain', '6100', 'FX gain', '{"ka":"სავალუტო მოგება","en":"FX gain"}', 'REVENUE', 'CREDIT', true, true, CURRENT_TIMESTAMP),
  ('acct_6200_fx_loss', '6200', 'FX loss', '{"ka":"სავალუტო ზარალი","en":"FX loss"}', 'EXPENSE', 'DEBIT', true, true, CURRENT_TIMESTAMP)
ON CONFLICT ("code") DO NOTHING;
