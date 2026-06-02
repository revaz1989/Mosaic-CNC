-- Custom accountant report/form presets.
CREATE TABLE "CustomReport" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "reportType" TEXT NOT NULL DEFAULT 'ACCOUNTING_REPORTS',
    "fromDate" TIMESTAMP(3),
    "toDate" TIMESTAMP(3),
    "accountId" TEXT,
    "sections" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "isShared" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomReport_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CustomReport_createdById_idx" ON "CustomReport"("createdById");
CREATE INDEX "CustomReport_isShared_idx" ON "CustomReport"("isShared");
CREATE INDEX "CustomReport_reportType_idx" ON "CustomReport"("reportType");
CREATE INDEX "CustomReport_accountId_idx" ON "CustomReport"("accountId");

ALTER TABLE "CustomReport" ADD CONSTRAINT "CustomReport_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CustomReport" ADD CONSTRAINT "CustomReport_accountId_fkey"
  FOREIGN KEY ("accountId") REFERENCES "AccountingAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
