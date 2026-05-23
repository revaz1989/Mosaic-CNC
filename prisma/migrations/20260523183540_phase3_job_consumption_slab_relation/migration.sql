-- AddForeignKey
ALTER TABLE "JobConsumption" ADD CONSTRAINT "JobConsumption_slabId_fkey" FOREIGN KEY ("slabId") REFERENCES "Slab"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
