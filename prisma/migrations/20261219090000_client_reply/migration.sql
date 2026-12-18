ALTER TABLE "Customer" ADD COLUMN "referenceId" VARCHAR(64);
CREATE UNIQUE INDEX "Customer_referenceId_key" ON "Customer"("referenceId");

CREATE TYPE "ClientReply" AS ENUM ('CONFIRMED', 'DECLINED', 'CHANGES');
ALTER TABLE "Quote"
  ADD COLUMN "clientReply" "ClientReply",
  ADD COLUMN "clientNote" VARCHAR(1500),
  ADD COLUMN "repliedAt" TIMESTAMP(3),
  ADD COLUMN "repliedById" TEXT,
  ADD CONSTRAINT "Quote_reply_complete" CHECK (
    ("clientReply" IS NULL AND "repliedAt" IS NULL AND "repliedById" IS NULL AND "clientNote" IS NULL)
    OR ("clientReply" IS NOT NULL AND "repliedAt" IS NOT NULL AND "repliedById" IS NOT NULL
        AND ("clientReply" <> 'CHANGES' OR coalesce(length(trim("clientNote")),0) > 0))
  );
