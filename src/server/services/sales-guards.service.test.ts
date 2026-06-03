import { describe, expect, it, vi } from "vitest";
import { assertCustomerDeleteAllowed } from "./customer.service";
import { nextOrderStatuses } from "@/lib/validation/crm";
import { assertOrderStatusTransition } from "./order.service";

vi.mock("@/lib/db", () => ({ prisma: {} }));

describe("customer delete guard", () => {
  it("rejects deletion when quotes still reference the customer", () => {
    expect(() =>
      assertCustomerDeleteAllowed({ quotes: 1, orders: 0, revenues: 0 }),
    ).toThrow("errors.deleteBlocked");
  });

  it("rejects deletion when orders still reference the customer", () => {
    expect(() =>
      assertCustomerDeleteAllowed({ quotes: 0, orders: 1, revenues: 0 }),
    ).toThrow("errors.deleteBlocked");
  });

  it("rejects deletion when revenue still references the customer", () => {
    expect(() =>
      assertCustomerDeleteAllowed({ quotes: 0, orders: 0, revenues: 1 }),
    ).toThrow("errors.deleteBlocked");
  });

  it("allows deletion when no sales or finance records reference the customer", () => {
    expect(() =>
      assertCustomerDeleteAllowed({ quotes: 0, orders: 0, revenues: 0 }),
    ).not.toThrow();
  });
});

describe("order status transitions", () => {
  it("allows only forward workflow transitions and cancellation before terminal states", () => {
    expect(nextOrderStatuses("NEW")).toEqual(["IN_PRODUCTION", "CANCELLED"]);
    expect(nextOrderStatuses("IN_PRODUCTION")).toEqual(["READY", "CANCELLED"]);
    expect(nextOrderStatuses("READY")).toEqual(["COMPLETED", "CANCELLED"]);
  });

  it("rejects jumping ahead or moving backwards", () => {
    expect(() => assertOrderStatusTransition("NEW", "COMPLETED")).toThrow(
      "production.invalidTransition",
    );
    expect(() => assertOrderStatusTransition("COMPLETED", "NEW")).toThrow(
      "production.invalidTransition",
    );
    expect(() => assertOrderStatusTransition("READY", "IN_PRODUCTION")).toThrow(
      "production.invalidTransition",
    );
  });

  it("keeps completed and cancelled terminal", () => {
    expect(nextOrderStatuses("COMPLETED")).toEqual([]);
    expect(nextOrderStatuses("CANCELLED")).toEqual([]);
    expect(() => assertOrderStatusTransition("CANCELLED", "NEW")).toThrow(
      "production.invalidTransition",
    );
  });
});
