import "dotenv/config";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db";
import { createSlab } from "../src/server/services/inventory.service";
import {
  createJob,
  updateJobStatus,
  consumeForJob,
  findRemnantMatches,
} from "../src/server/services/production.service";

async function main() {
  const actor = await prisma.user.findFirstOrThrow({ where: { role: "ADMIN" } });
  const material = await prisma.material.create({ data: { type: "smoke", name: "Smoke Stone" } });
  const supplier = await prisma.supplier.create({ data: { name: "Smoke Supplier" } });
  const year = new Date().getUTCFullYear();
  const jobCounter = await prisma.counter.findUnique({ where: { key: `job:${year}` } });
  const slabCounter = await prisma.counter.findUnique({ where: { key: `slab:${year}` } });

  let slabId: string | null = null;
  let jobId: string | null = null;
  try {
    const slab = await createSlab(
      {
        materialId: material.id, supplierId: supplier.id, groupId: null,
        widthMm: 2000, heightMm: 1000, thicknessMm: 20, costAmount: 200,
        currency: "GEL", location: null, batchCode: null, veiningNotes: null, notes: null,
      },
      actor.id,
    );
    slabId = slab.id;

    const job = await createJob({ quoteId: null, notes: "smoke job" }, actor.id);
    jobId = job.id;
    assert.match(job.jobNumber, /^JOB-\d{2}-\d{6}$/, "job number format");
    assert.equal(job.status, "PLANNED", "starts PLANNED");

    // valid transition
    const confirmed = await updateJobStatus(job.id, { version: job.version, status: "STOCK_CONFIRMED" }, actor.id);
    assert.equal(confirmed.status, "STOCK_CONFIRMED", "moved to STOCK_CONFIRMED");
    assert.equal(confirmed.version, job.version + 1, "version bumped");

    // invalid transition
    await assert.rejects(
      updateJobStatus(job.id, { version: confirmed.version, status: "COMPLETED" }, actor.id),
      (e: unknown) => (e as { messageKey?: string }).messageKey === "production.invalidTransition",
      "illegal transition rejected",
    );

    // consume 0.5 m² against the job
    const fresh = await prisma.slab.findUniqueOrThrow({ where: { id: slab.id } });
    const afterConsume = await consumeForJob(
      job.id,
      { slabId: slab.id, slabVersion: fresh.version, areaUsedM2: 0.5, notes: "cut" },
      actor.id,
    );
    assert.equal(afterConsume.remainingUsableAreaM2.toString(), "1.5", "slab remaining reduced");

    const movement = await prisma.stockMovement.findFirst({
      where: { slabId: slab.id, movementType: "CONSUMED_BY_JOB" },
    });
    assert.ok(movement, "CONSUMED_BY_JOB movement written");
    assert.equal(movement!.jobId, job.id, "movement linked to job");

    const consumption = await prisma.jobConsumption.findFirst({ where: { jobId: job.id, slabId: slab.id } });
    assert.ok(consumption, "JobConsumption row written");
    assert.equal(consumption!.areaUsedM2.toString(), "0.5", "consumption area recorded");

    // remnant matching finds the partly-used slab (1.5 remaining >= 0.1)
    const matches = await findRemnantMatches({ materialId: material.id, requiredAreaM2: 0.1 });
    assert.ok(matches.some((m) => m.id === slab.id), "remnant match includes our slab");

    console.log("SMOKE OK: job create, valid+invalid transitions, job consumption (slab + CONSUMED_BY_JOB movement + JobConsumption), remnant match.");
  } finally {
    if (jobId) await prisma.jobConsumption.deleteMany({ where: { jobId } });
    if (slabId) await prisma.stockMovement.deleteMany({ where: { slabId } });
    if (jobId) await prisma.productionJob.deleteMany({ where: { id: jobId } });
    if (slabId) await prisma.slab.deleteMany({ where: { id: slabId } });
    await prisma.supplier.deleteMany({ where: { id: supplier.id } });
    await prisma.material.deleteMany({ where: { id: material.id } });
    // restore counters
    for (const [key, before] of [
      [`job:${year}`, jobCounter] as const,
      [`slab:${year}`, slabCounter] as const,
    ]) {
      if (before) await prisma.counter.update({ where: { key }, data: { value: before.value } });
      else await prisma.counter.deleteMany({ where: { key } });
    }
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
