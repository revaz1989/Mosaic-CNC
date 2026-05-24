-- CreateEnum
CREATE TYPE "FinanceDocStatus" AS ENUM ('DRAFT', 'CONFIRMED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ExpenseCategory" AS ENUM ('MATERIAL', 'CONSUMABLE', 'SALARY', 'RENT', 'UTILITIES', 'SERVICES', 'SERVICES_NONRES', 'FIXED_ASSET', 'REPRESENTATION', 'TAX', 'OTHER');

-- CreateEnum
CREATE TYPE "DividendRecipientType" AS ENUM ('INDIVIDUAL_RESIDENT', 'NON_RESIDENT', 'GE_COMPANY', 'STATE');

-- CreateEnum
CREATE TYPE "TaxReturnType" AS ENUM ('VAT', 'PAYROLL', 'CIT', 'PROPERTY');

-- CreateEnum
CREATE TYPE "TaxReturnStatus" AS ENUM ('DRAFT', 'READY', 'FILED', 'PAID');

-- CreateTable
CREATE TABLE "RevenueEntry" (
    "id" TEXT NOT NULL,
    "docNumber" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "customerId" TEXT,
    "orderId" TEXT,
    "description" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'GEL',
    "netAmount" DECIMAL(12,2) NOT NULL,
    "vatRate" DECIMAL(6,3) NOT NULL DEFAULT 18,
    "vatAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "grossAmount" DECIMAL(12,2) NOT NULL,
    "isVatExempt" BOOLEAN NOT NULL DEFAULT false,
    "isExport" BOOLEAN NOT NULL DEFAULT false,
    "receivedAt" TIMESTAMP(3),
    "status" "FinanceDocStatus" NOT NULL DEFAULT 'CONFIRMED',
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "RevenueEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseEntry" (
    "id" TEXT NOT NULL,
    "docNumber" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "supplierId" TEXT,
    "slabId" TEXT,
    "category" "ExpenseCategory" NOT NULL,
    "description" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'GEL',
    "netAmount" DECIMAL(12,2) NOT NULL,
    "vatRate" DECIMAL(6,3) NOT NULL DEFAULT 18,
    "inputVatAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "grossAmount" DECIMAL(12,2) NOT NULL,
    "vatDeductible" BOOLEAN NOT NULL DEFAULT true,
    "isBusinessRelated" BOOLEAN NOT NULL DEFAULT true,
    "reverseCharge" BOOLEAN NOT NULL DEFAULT false,
    "documentRef" TEXT,
    "status" "FinanceDocStatus" NOT NULL DEFAULT 'CONFIRMED',
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ExpenseEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Employee" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "personalNo" TEXT,
    "position" TEXT,
    "grossSalary" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "pensionOptIn" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "startedAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayrollRun" (
    "id" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "status" "FinanceDocStatus" NOT NULL DEFAULT 'DRAFT',
    "totalGross" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "totalPit" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "totalPensionEmp" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "totalPensionEr" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "totalNet" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PayrollRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payslip" (
    "id" TEXT NOT NULL,
    "payrollRunId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "grossSalary" DECIMAL(12,2) NOT NULL,
    "pitAmount" DECIMAL(12,2) NOT NULL,
    "pensionEmp" DECIMAL(12,2) NOT NULL,
    "pensionEr" DECIMAL(12,2) NOT NULL,
    "netPay" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "Payslip_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DividendDistribution" (
    "id" TEXT NOT NULL,
    "docNumber" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "recipientType" "DividendRecipientType" NOT NULL DEFAULT 'INDIVIDUAL_RESIDENT',
    "recipientName" TEXT,
    "netDividend" DECIMAL(12,2) NOT NULL,
    "citAmount" DECIMAL(12,2) NOT NULL,
    "withholdingAmount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'GEL',
    "status" "FinanceDocStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DividendDistribution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FixedAsset" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "acquiredAt" TIMESTAMP(3) NOT NULL,
    "cost" DECIMAL(12,2) NOT NULL,
    "bookValue" DECIMAL(12,2) NOT NULL,
    "isRealEstate" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "FixedAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaxReturn" (
    "id" TEXT NOT NULL,
    "type" "TaxReturnType" NOT NULL,
    "period" TEXT NOT NULL,
    "status" "TaxReturnStatus" NOT NULL DEFAULT 'DRAFT',
    "computed" JSONB NOT NULL,
    "amountDue" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "filedAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TaxReturn_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RevenueEntry_docNumber_key" ON "RevenueEntry"("docNumber");

-- CreateIndex
CREATE INDEX "RevenueEntry_date_idx" ON "RevenueEntry"("date");

-- CreateIndex
CREATE INDEX "RevenueEntry_customerId_idx" ON "RevenueEntry"("customerId");

-- CreateIndex
CREATE INDEX "RevenueEntry_orderId_idx" ON "RevenueEntry"("orderId");

-- CreateIndex
CREATE INDEX "RevenueEntry_status_idx" ON "RevenueEntry"("status");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseEntry_docNumber_key" ON "ExpenseEntry"("docNumber");

-- CreateIndex
CREATE INDEX "ExpenseEntry_date_idx" ON "ExpenseEntry"("date");

-- CreateIndex
CREATE INDEX "ExpenseEntry_category_idx" ON "ExpenseEntry"("category");

-- CreateIndex
CREATE INDEX "ExpenseEntry_supplierId_idx" ON "ExpenseEntry"("supplierId");

-- CreateIndex
CREATE INDEX "ExpenseEntry_slabId_idx" ON "ExpenseEntry"("slabId");

-- CreateIndex
CREATE INDEX "ExpenseEntry_status_idx" ON "ExpenseEntry"("status");

-- CreateIndex
CREATE INDEX "Employee_isActive_idx" ON "Employee"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "PayrollRun_period_key" ON "PayrollRun"("period");

-- CreateIndex
CREATE INDEX "Payslip_employeeId_idx" ON "Payslip"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "Payslip_payrollRunId_employeeId_key" ON "Payslip"("payrollRunId", "employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "DividendDistribution_docNumber_key" ON "DividendDistribution"("docNumber");

-- CreateIndex
CREATE INDEX "DividendDistribution_date_idx" ON "DividendDistribution"("date");

-- CreateIndex
CREATE INDEX "DividendDistribution_status_idx" ON "DividendDistribution"("status");

-- CreateIndex
CREATE INDEX "FixedAsset_isActive_idx" ON "FixedAsset"("isActive");

-- CreateIndex
CREATE INDEX "TaxReturn_status_idx" ON "TaxReturn"("status");

-- CreateIndex
CREATE INDEX "TaxReturn_dueDate_idx" ON "TaxReturn"("dueDate");

-- CreateIndex
CREATE UNIQUE INDEX "TaxReturn_type_period_key" ON "TaxReturn"("type", "period");

-- AddForeignKey
ALTER TABLE "RevenueEntry" ADD CONSTRAINT "RevenueEntry_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RevenueEntry" ADD CONSTRAINT "RevenueEntry_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseEntry" ADD CONSTRAINT "ExpenseEntry_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseEntry" ADD CONSTRAINT "ExpenseEntry_slabId_fkey" FOREIGN KEY ("slabId") REFERENCES "Slab"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payslip" ADD CONSTRAINT "Payslip_payrollRunId_fkey" FOREIGN KEY ("payrollRunId") REFERENCES "PayrollRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payslip" ADD CONSTRAINT "Payslip_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
