-- CreateEnum
CREATE TYPE "ConsumableUnit" AS ENUM ('KG', 'LITER', 'METER', 'M2', 'PIECE');

-- AlterTable
ALTER TABLE "Quote" ADD COLUMN     "consumablesCost" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "Consumable" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" "ConsumableUnit" NOT NULL DEFAULT 'PIECE',
    "unitCost" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'GEL',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "Consumable_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Consumable_isActive_idx" ON "Consumable"("isActive");
