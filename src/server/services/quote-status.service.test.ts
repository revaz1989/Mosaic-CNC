import { describe, expect, it, vi } from "vitest";
import { assertQuoteCanBeAccepted } from "./order.service";
import { assertQuoteStatusTransition } from "./quote.service";

vi.mock("@/lib/db", () => ({ prisma: {} }));

describe("quote status guards", () => {
  it("allows draft and sent quotes to be accepted", () => {
    expect(() => assertQuoteCanBeAccepted("DRAFT")).not.toThrow();
    expect(() => assertQuoteCanBeAccepted("SENT")).not.toThrow();
  });

  it("rejects accepting terminal non-order statuses", () => {
    for (const status of ["REJECTED", "EXPIRED", "CANCELLED"] as const) {
      expect(() => assertQuoteCanBeAccepted(status)).toThrow(
        "production.invalidTransition",
      );
    }
  });

  it("rejects direct status changes to accepted", () => {
    expect(() =>
      assertQuoteStatusTransition({ current: "SENT", next: "ACCEPTED", orderCount: 0 }),
    ).toThrow("production.invalidTransition");
  });

  it("rejects moving accepted or ordered quotes back to another status", () => {
    expect(() =>
      assertQuoteStatusTransition({ current: "ACCEPTED", next: "REJECTED", orderCount: 1 }),
    ).toThrow("production.invalidTransition");
    expect(() =>
      assertQuoteStatusTransition({ current: "SENT", next: "CANCELLED", orderCount: 1 }),
    ).toThrow("production.invalidTransition");
  });

  it("rejects reviving rejected, expired, or cancelled quotes", () => {
    for (const status of ["REJECTED", "EXPIRED", "CANCELLED"] as const) {
      expect(() =>
        assertQuoteStatusTransition({ current: status, next: "SENT", orderCount: 0 }),
      ).toThrow("production.invalidTransition");
    }
  });

  it("allows ordinary non-accepted status transitions before order creation", () => {
    expect(() =>
      assertQuoteStatusTransition({ current: "DRAFT", next: "SENT", orderCount: 0 }),
    ).not.toThrow();
    expect(() =>
      assertQuoteStatusTransition({ current: "SENT", next: "CANCELLED", orderCount: 0 }),
    ).not.toThrow();
  });
});
