import { z } from "zod";

export const createCustomerSchema = z.object({
  referenceId: z
    .string()
    .trim()
    .transform((s) => s.replace(/\s+/g, "").toUpperCase())
    .pipe(z.string().min(1).max(64))
    .nullish(),
  displayName: z.string().trim().min(1).max(200),
  contactName: z.string().max(200).nullish(),
  phone: z.string().max(50).nullish(),
  email: z.string().email().max(200).nullish(),
  address: z.string().max(500).nullish(),
  notes: z.string().max(2000).nullish(),
});
export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;

export const updateCustomerSchema = createCustomerSchema.extend({
  editNote: z.string().trim().min(1).max(2000),
});
export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;

export const QUOTE_STATUSES = [
  "DRAFT",
  "SENT",
  "ACCEPTED",
  "REJECTED",
  "EXPIRED",
  "CANCELLED",
] as const;
export type QuoteStatusValue = (typeof QUOTE_STATUSES)[number];

export const updateQuoteStatusSchema = z.object({
  status: z.enum(QUOTE_STATUSES),
});

// Order status is stored as a String column; validated against this app-level set.
export const ORDER_STATUSES = [
  "NEW",
  "IN_PRODUCTION",
  "READY",
  "COMPLETED",
  "CANCELLED",
] as const;
export type OrderStatusValue = (typeof ORDER_STATUSES)[number];

export const updateOrderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES),
});

const ORDER_STATUS_TRANSITIONS: Record<
  OrderStatusValue,
  readonly OrderStatusValue[]
> = {
  NEW: ["IN_PRODUCTION", "CANCELLED"],
  IN_PRODUCTION: ["READY", "CANCELLED"],
  READY: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

export function nextOrderStatuses(
  current: OrderStatusValue,
): readonly OrderStatusValue[] {
  return ORDER_STATUS_TRANSITIONS[current] ?? [];
}

export function canTransitionOrderStatus(
  current: OrderStatusValue,
  next: OrderStatusValue,
): boolean {
  return current === next || nextOrderStatuses(current).includes(next);
}
