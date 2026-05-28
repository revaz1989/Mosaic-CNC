-- CreateTable
CREATE TABLE "SlabImage" (
    "id" TEXT NOT NULL,
    "slabId" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "mimeType" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SlabImage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SlabImage_slabId_key" ON "SlabImage"("slabId");

-- AddForeignKey
ALTER TABLE "SlabImage" ADD CONSTRAINT "SlabImage_slabId_fkey" FOREIGN KEY ("slabId") REFERENCES "Slab"("id") ON DELETE CASCADE ON UPDATE CASCADE;
