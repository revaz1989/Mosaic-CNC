-- AlterTable
ALTER TABLE "Pattern" ADD COLUMN     "cutLengthMm" DECIMAL(12,2),
ADD COLUMN     "defaultYieldPercent" DECIMAL(6,3),
ADD COLUMN     "figureAreaM2" DECIMAL(12,4),
ADD COLUMN     "geometry" JSONB,
ADD COLUMN     "pieceCount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Quote" ADD COLUMN     "overheadCost" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "title" TEXT;
