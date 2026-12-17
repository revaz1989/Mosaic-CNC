ALTER TABLE "PatternVariant" ADD COLUMN "configuration" JSONB;
CREATE TABLE "StudioBoard" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "ownerId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "options" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "StudioBoard_ownerId_createdAt_idx" ON "StudioBoard" ("ownerId", "createdAt");
