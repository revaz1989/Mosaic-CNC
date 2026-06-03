import { describe, expect, it, vi } from "vitest";
import {
  assertExpenseTaxTreatment,
  buildOrderInvoiceRevenueInput,
} from "@/server/services/finance.service";

vi.mock("@/lib/db", () => ({ prisma: {} }));

describe("buildOrderInvoiceRevenueInput", () => {
  it("builds a confirmed invoice payload from accepted order pricing", () => {
    const date = new Date("2026-06-02T00:00:00.000Z");

    expect(
      buildOrderInvoiceRevenueInput({
        orderId: "order_1",
        orderNumber: "ORD-26-000001",
        customerId: "customer_1",
        date,
        quoteTitle: "Lobby mosaic",
        quotedPrice: "1000",
        vatRate: 18,
      }),
    ).toEqual({
      date,
      customerId: "customer_1",
      orderId: "order_1",
      description: "Lobby mosaic",
      netAmount: 1000,
      vatRate: 18,
      isVatExempt: false,
      isExport: false,
    });
  });

  it("falls back to the order number when the quote has no title", () => {
    const payload = buildOrderInvoiceRevenueInput({
      orderId: "order_1",
      orderNumber: "ORD-26-000001",
      customerId: "customer_1",
      date: new Date("2026-06-02T00:00:00.000Z"),
      quoteTitle: " ",
      quotedPrice: "250.5",
      vatRate: "18",
    });

    expect(payload.description).toBe("Invoice for ORD-26-000001");
    expect(payload.netAmount).toBe(250.5);
  });
});

describe("assertExpenseTaxTreatment", () => {
  it("rejects deductible VAT on non-business expenses", () => {
    expect(() =>
      assertExpenseTaxTreatment({
        category: "REPRESENTATION",
        vatDeductible: true,
        isBusinessRelated: false,
        reverseCharge: false,
      }),
    ).toThrow("finance.nonBusinessVatNotDeductible");
  });

  it("rejects reverse charge outside non-resident services", () => {
    expect(() =>
      assertExpenseTaxTreatment({
        category: "RENT",
        vatDeductible: true,
        isBusinessRelated: true,
        reverseCharge: true,
      }),
    ).toThrow("finance.reverseChargeRequiresNonResidentServices");
  });

  it("allows reverse charge for non-resident services", () => {
    expect(() =>
      assertExpenseTaxTreatment({
        category: "SERVICES_NONRES",
        vatDeductible: true,
        isBusinessRelated: true,
        reverseCharge: true,
      }),
    ).not.toThrow();
  });
});
