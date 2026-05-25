-- CreateEnum
CREATE TYPE "ProjectStageKind" AS ENUM ('TEMPLATES', 'MATERIALS', 'SIZE_DXF_ADJUST', 'CUTTING', 'ASSEMBLY', 'GLUE_CURING', 'PACKAGING', 'DELIVERY', 'INSTALLATION');

-- CreateEnum
CREATE TYPE "ProjectStageStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'DONE', 'SKIPPED');

-- AlterTable
ALTER TABLE "ProductionJob" ADD COLUMN     "tileQuantity" INTEGER;

-- CreateTable
CREATE TABLE "ProjectStage" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "kind" "ProjectStageKind" NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "status" "ProjectStageStatus" NOT NULL DEFAULT 'PENDING',
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "quantity" INTEGER,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ProjectStage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProjectStage_jobId_idx" ON "ProjectStage"("jobId");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectStage_jobId_kind_key" ON "ProjectStage"("jobId", "kind");

-- AddForeignKey
ALTER TABLE "ProjectStage" ADD CONSTRAINT "ProjectStage_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "ProductionJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;
