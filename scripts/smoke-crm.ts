import "dotenv/config";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db";
import { createCustomer } from "../src/server/services/customer.service";
import { createQuoteDraft } from "../src/server/services/quote.service";
import {
  acceptQuoteCreateOrder,
  updateOrderStatus,
  createJobForOrder,
} from "../src/server/services/order.service";
import { getCostingRates } from "../src/server/services/settings.service";

async function main() {
  const actor = await prisma.user.findFirstOrThrow({ where: { role: "ADMIN" } });
  const year = new Date().getUTCFullYear();
  const counters: Record<string, { value: number } | null> = {};
  for (const key of [`quote:${year}`, `order:${year}`, `job:${year}`]) {
    counters[key] = await prisma.counter.findUnique({ where: { key } });
  }

  let customerId: string | null = null;
  let quoteId: string | null = null;
  let orderId: string | null = null;
  let jobId: string | null = null;
  try {
    const customer = await createCustomer({ displayName: "Smoke Customer", contactName: "Tester" });
    customerId = customer.id;

    const rates = await getCostingRates();
    const quote = await createQuoteDraft(
      {
        title: "smoke quote",
        customerId: customer.id,
        input: {
          design: { figureAreaM2: 1, cutLengthMm: 1000, pieceCount: 2, yieldPercent: 80 },
          materials: [{ materialId: null, name: "x", costPerM2: 100, sharePercent: 100, isMetal: false }],
          rates,
        },
      },
      actor.id,
    );
    quoteId = quote.id;
    assert.equal(quote.customerId, customer.id, "quote linked to customer");
    assert.equal(quote.status, "DRAFT", "quote starts DRAFT");

    // accept -> creates order + sets quote ACCEPTED
    const order = await acceptQuoteCreateOrder(quote.id);
    orderId = order.id;
    assert.match(order.orderNumber, /^ORD-\d{2}-\d{6}$/, "order number format");
    assert.equal(order.customerId, customer.id, "order carries customer");
    assert.equal(order.quoteId, quote.id, "order links quote");
    assert.equal(order.status, "NEW", "order starts NEW");

    const acceptedQuote = await prisma.quote.findUniqueOrThrow({ where: { id: quote.id } });
    assert.equal(acceptedQuote.status, "ACCEPTED", "quote marked ACCEPTED");

    // idempotent: accepting again returns the same order
    const again = await acceptQuoteCreateOrder(quote.id);
    assert.equal(again.id, order.id, "accept is idempotent (no duplicate order)");

    // order status update
    const inProd = await updateOrderStatus(order.id, "IN_PRODUCTION");
    assert.equal(inProd.status, "IN_PRODUCTION", "order status updated");

    // create production job from order
    const job = await createJobForOrder(order.id);
    jobId = job.id;
    assert.equal(job.orderId, order.id, "job linked to order");
    assert.equal(job.quoteId, quote.id, "job carries quote");
    assert.equal(job.status, "PLANNED", "job starts PLANNED");

    console.log("SMOKE OK: customer -> quote(with customer) -> accept->order(idempotent) -> order status -> job-from-order.");
  } finally {
    if (jobId) await prisma.productionJob.deleteMany({ where: { id: jobId } });
    if (orderId) await prisma.order.deleteMany({ where: { id: orderId } });
    if (quoteId) await prisma.quote.deleteMany({ where: { id: quoteId } });
    if (customerId) await prisma.customer.deleteMany({ where: { id: customerId } });
    for (const [key, before] of Object.entries(counters)) {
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
