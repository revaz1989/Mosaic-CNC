import "dotenv/config";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db";
import {
  createSlab,
  consumeArea,
  splitOffcut,
  getSlab,
  getSlabIdByBarcode,
} from "../src/server/services/inventory.service";
import { ConflictError } from "../src/lib/errors";

async function main() {
  const actor = await prisma.user.findFirstOrThrow({ where: { role: "ADMIN" } });
  const material = await prisma.material.create({
    data: { type: "smoke", name: "Smoke Marble", color: "White" },
  });
  const supplier = await prisma.supplier.create({ data: { name: "Smoke Supplier" } });

  // Capture the slab counter so we can restore the sequence after the run —
  // this smoke test must not leave the next real slab code advanced.
  const counterKey = `slab:${new Date().getUTCFullYear()}`;
  const counterBefore = await prisma.counter.findUnique({ where: { key: counterKey } });

  const createdSlabIds: string[] = [];
  try {
    // 1. Create slab: 2000x1000 mm = 2 m², cost 200 => 100/m²
    const slab = await createSlab(
      {
        materialId: material.id,
        supplierId: supplier.id,
        groupId: null,
        widthMm: 2000,
        heightMm: 1000,
        thicknessMm: 20,
        costAmount: 200,
        currency: "GEL",
        location: null,
        batchCode: "SMOKE-1",
        veiningNotes: null,
        notes: null,
      },
      actor.id,
    );
    createdSlabIds.push(slab.id);
    assert.match(slab.slabCode, /^SLB-\d{2}-\d{6}$/, "slab code format");
    assert.equal(slab.barcodeValue, slab.slabCode, "barcode == slab code");
    assert.equal(slab.originalAreaM2.toString(), "2", "original area 2 m²");
    assert.equal(slab.costPerM2.toString(), "100", "cost/m² = 100");

    const withMovements = await getSlab(slab.id);
    assert.ok(withMovements, "slab fetched");
    assert.equal(withMovements!.movements.length, 1, "one movement after create");
    assert.equal(withMovements!.movements[0].movementType, "RECEIVED", "RECEIVED movement");

    // 2. Barcode lookup
    const foundId = await getSlabIdByBarcode(slab.slabCode);
    assert.equal(foundId, slab.id, "barcode lookup returns slab");

    // 3. Consume 0.5 m²
    const afterConsume = await consumeArea(
      slab.id,
      { version: slab.version, areaUsedM2: 0.5, reason: "smoke" },
      actor.id,
    );
    assert.equal(afterConsume.remainingUsableAreaM2.toString(), "1.5", "remaining 1.5");
    assert.equal(afterConsume.status, "PARTLY_USED", "status PARTLY_USED");

    // 4. Over-consume must fail
    await assert.rejects(
      consumeArea(slab.id, { version: afterConsume.version, areaUsedM2: 999 }, actor.id),
      (err: unknown) => (err as { messageKey?: string }).messageKey === "errors.notEnoughArea",
      "over-consume rejected",
    );

    // 5. Stale version must conflict
    await assert.rejects(
      consumeArea(slab.id, { version: slab.version, areaUsedM2: 0.1 }, actor.id),
      (err: unknown) => err instanceof ConflictError,
      "stale version conflict",
    );

    // 6. Split offcut 500x500 = 0.25 m²
    const fresh = await prisma.slab.findUniqueOrThrow({ where: { id: slab.id } });
    const { child } = await splitOffcut(
      slab.id,
      { version: fresh.version, widthMm: 500, heightMm: 500, notes: "smoke offcut" },
      actor.id,
    );
    createdSlabIds.push(child.id);
    assert.equal(child.parentSlabId, slab.id, "child parent set");
    assert.equal(child.rootSlabId, slab.id, "child root set");
    assert.equal(child.originalAreaM2.toString(), "0.25", "offcut area 0.25");
    assert.equal(child.costPerM2.toString(), "100", "offcut carries cost/m²");

    const parentAfter = await prisma.slab.findUniqueOrThrow({ where: { id: slab.id } });
    assert.equal(parentAfter.remainingUsableAreaM2.toString(), "1.25", "parent remaining 1.25");

    const childMovements = await prisma.stockMovement.count({ where: { slabId: child.id } });
    assert.equal(childMovements, 1, "child has RECEIVED movement");

    console.log("SMOKE OK: create, RECEIVED movement, barcode lookup, consume, over-consume reject, stale-version conflict, split offcut all passed.");
  } finally {
    await prisma.stockMovement.deleteMany({ where: { slabId: { in: createdSlabIds } } });
    // delete children (parentSlabId FK) before parents
    for (const id of [...createdSlabIds].reverse()) {
      await prisma.slab.deleteMany({ where: { id } });
    }
    await prisma.supplier.deleteMany({ where: { id: supplier.id } });
    await prisma.material.deleteMany({ where: { id: material.id } });

    // Restore the slab counter to its pre-test value (or remove if it didn't exist).
    if (counterBefore) {
      await prisma.counter.update({
        where: { key: counterKey },
        data: { value: counterBefore.value },
      });
    } else {
      await prisma.counter.deleteMany({ where: { key: counterKey } });
    }
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
