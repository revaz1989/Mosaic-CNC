import "dotenv/config";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db";
import { createQuoteDraft } from "../src/server/services/quote.service";
import { measureDxf } from "../src/lib/dxf/measure";
import type { CostingRates } from "../src/lib/costing/costing-input.schema";

const rates: CostingRates = {
  garnetPrice: 2,
  garnetRate: 0.5,
  elecPrice: 0.4,
  machinePower: 30,
  waterCost: 0.1,
  wearCost: 0.5,
  laborRate: 12,
  overheadPerTile: 5,
  marginPercent: 25,
  cutSpeed: 200,
  assemblyMinPerPiece: 4,
  pierceSeconds: 6,
  defaultYieldPercent: 70,
  currency: "GEL",
};

// Minimal DXF: one closed 100×100 mm square (LWPOLYLINE).
const SQUARE_DXF = [
  "0", "SECTION", "2", "ENTITIES",
  "0", "LWPOLYLINE", "8", "0", "90", "4", "70", "1",
  "10", "0", "20", "0",
  "10", "100", "20", "0",
  "10", "100", "20", "100",
  "10", "0", "20", "100",
  "0", "ENDSEC", "0", "EOF",
].join("\n");

async function main() {
  const actor = await prisma.user.findFirstOrThrow({ where: { role: "ADMIN" } });
  const year = new Date().getUTCFullYear();
  const counterKey = `quote:${year}`;
  const counterBefore = await prisma.counter.findUnique({ where: { key: counterKey } });

  let quoteId: string | null = null;
  try {
    const quote = await createQuoteDraft(
      {
        title: "smoke",
        input: {
          design: { figureAreaM2: 1, cutLengthMm: 4000, pieceCount: 5, yieldPercent: 50 },
          materials: [
            { materialId: null, name: "Marble", costPerM2: 100, sharePercent: 100, isMetal: false },
          ],
          rates,
        },
      },
      actor.id,
    );
    quoteId = quote.id;

    assert.match(quote.quoteNumber, /^Q-\d{2}-\d{6}$/, "quote number format");
    assert.equal(quote.materialCost.toString(), "200", "materialCost");
    assert.equal(quote.machineCost.toString(), "36.9", "machineCost (cutting)");
    assert.equal(quote.labourCost.toString(), "4", "labourCost");
    assert.equal(quote.overheadCost.toString(), "5", "overheadCost");
    assert.equal(quote.productionCost.toString(), "245.9", "productionCost");
    assert.equal(quote.quotedPrice.toString(), "307.38", "quotedPrice");
    assert.equal(quote.status, "DRAFT", "status DRAFT");

    // DXF measurement (library works server-side)
    const m = measureDxf(SQUARE_DXF);
    console.log("DXF measure:", JSON.stringify({ area: m.areaM2, cut: m.cutLengthMm, pieces: m.pieceCount, svgLen: m.svg.length }));
    assert.ok(m.pieceCount >= 1, "dxf piece count >= 1");
    assert.ok(Number(m.cutLengthMm) > 0, "dxf cut length > 0");
    assert.ok(m.svg.includes("<svg") || m.svg.includes("<path") || m.svg.length > 0, "dxf svg produced");

    console.log("SMOKE OK: quote draft persisted with correct itemized costs; DXF parsed + measured.");
  } finally {
    if (quoteId) await prisma.quote.deleteMany({ where: { id: quoteId } });
    if (counterBefore) {
      await prisma.counter.update({ where: { key: counterKey }, data: { value: counterBefore.value } });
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
