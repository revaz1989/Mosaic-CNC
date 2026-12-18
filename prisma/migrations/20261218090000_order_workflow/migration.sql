ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'CLIENT';
ALTER TABLE "User" ADD COLUMN "customerId" TEXT REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Quote" ADD COLUMN "previousQuoteId" TEXT, ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 1, ADD COLUMN "seriesId" TEXT, ADD COLUMN "amendmentOrderId" TEXT;
CREATE UNIQUE INDEX "Quote_previousQuoteId_key" ON "Quote"("previousQuoteId");
CREATE INDEX "Quote_seriesId_idx" ON "Quote"("seriesId");
ALTER TABLE "ProductionJob" ADD COLUMN "pendingQuoteId" TEXT, ADD COLUMN "workflow" JSONB, ADD COLUMN "approvedAt" TIMESTAMP(3);
ALTER TABLE "Slab" ADD COLUMN "reservedJobId" TEXT;
CREATE INDEX "Slab_reservedJobId_idx" ON "Slab"("reservedJobId");
