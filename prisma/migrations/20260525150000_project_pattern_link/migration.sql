-- AlterTable
ALTER TABLE "ProductionJob" ADD COLUMN     "patternId" TEXT;

-- CreateIndex
CREATE INDEX "ProductionJob_patternId_idx" ON "ProductionJob"("patternId");

-- AddForeignKey
ALTER TABLE "ProductionJob" ADD CONSTRAINT "ProductionJob_patternId_fkey" FOREIGN KEY ("patternId") REFERENCES "Pattern"("id") ON DELETE SET NULL ON UPDATE CASCADE;
