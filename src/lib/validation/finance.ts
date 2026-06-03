import { z } from "zod";

// Mirror of the ExpenseCategory enum (prisma/schema.prisma).
export const EXPENSE_CATEGORIES = [
  "MATERIAL",
  "CONSUMABLE",
  "SALARY",
  "RENT",
  "UTILITIES",
  "SERVICES",
  "SERVICES_NONRES",
  "FIXED_ASSET",
  "REPRESENTATION",
  "TAX",
  "OTHER",
] as const;
export type ExpenseCategoryValue = (typeof EXPENSE_CATEGORIES)[number];

export const createRevenueSchema = z.object({
  date: z.coerce.date(),
  customerId: z.string().min(1).nullish(),
  orderId: z.string().min(1).nullish(),
  description: z.string().max(500).nullish(),
  netAmount: z.coerce.number().positive(),
  vatRate: z.coerce.number().min(0).max(100).default(18),
  isVatExempt: z.boolean().default(false),
  isExport: z.boolean().default(false),
});
export type CreateRevenueInput = z.infer<typeof createRevenueSchema>;

export const createInvoiceFromOrderSchema = z.object({
  orderId: z.string().min(1),
  date: z.coerce.date(),
});
export type CreateInvoiceFromOrderInput = z.infer<
  typeof createInvoiceFromOrderSchema
>;

// "YYYY-MM" — a VAT/payroll filing period.
export const periodSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

export const DIVIDEND_RECIPIENTS = [
  "INDIVIDUAL_RESIDENT",
  "NON_RESIDENT",
  "GE_COMPANY",
  "STATE",
] as const;
export type DividendRecipientValue = (typeof DIVIDEND_RECIPIENTS)[number];

export const recordDividendSchema = z.object({
  date: z.coerce.date(),
  recipientType: z.enum(DIVIDEND_RECIPIENTS),
  recipientName: z.string().max(200).nullish(),
  netDividend: z.coerce.number().positive(),
  notes: z.string().max(500).nullish(),
});
export type RecordDividendInput = z.infer<typeof recordDividendSchema>;

export const createFixedAssetSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    acquiredAt: z.coerce.date(),
    cost: z.coerce.number().positive(),
    bookValue: z.coerce.number().nonnegative(),
    depreciationRatePercent: z.coerce.number().min(0).max(100).default(0),
    isRealEstate: z.boolean().default(false),
    notes: z.string().max(500).nullish(),
  })
  .refine((value) => value.bookValue <= value.cost, {
    path: ["bookValue"],
    message: "asset.bookValueExceedsCost",
  });
export type CreateFixedAssetInput = z.infer<typeof createFixedAssetSchema>;

export const yearSchema = z.coerce.number().int().min(2000).max(2100);

export const postFixedAssetDepreciationSchema = z.object({
  assetId: z.string().min(1),
  year: yearSchema,
});
export type PostFixedAssetDepreciationInput = z.infer<
  typeof postFixedAssetDepreciationSchema
>;

export const createEmployeeSchema = z.object({
  name: z.string().trim().min(1).max(200),
  position: z.string().max(200).nullish(),
  personalNo: z.string().max(20).nullish(),
  grossSalary: z.coerce.number().positive(),
  pensionOptIn: z.boolean().default(true),
  startedAt: z.coerce.date().nullish(),
});
export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;

export const payPayrollSchema = z.object({
  period: periodSchema,
  paidAt: z.coerce.date(),
});
export type PayPayrollInput = z.infer<typeof payPayrollSchema>;

export const createExpenseSchema = z
  .object({
    date: z.coerce.date(),
    supplierId: z.string().min(1).nullish(),
    slabId: z.string().min(1).nullish(),
    category: z.enum(EXPENSE_CATEGORIES),
    description: z.string().max(500).nullish(),
    netAmount: z.coerce.number().positive(),
    vatRate: z.coerce.number().min(0).max(100).default(18),
    vatDeductible: z.boolean().default(true),
    isBusinessRelated: z.boolean().default(true),
    reverseCharge: z.boolean().default(false),
    documentRef: z.string().max(100).nullish(),
  })
  .superRefine((value, ctx) => {
    if (!value.isBusinessRelated && value.vatDeductible) {
      ctx.addIssue({
        code: "custom",
        path: ["vatDeductible"],
        message: "finance.nonBusinessVatNotDeductible",
      });
    }
    if (value.reverseCharge && value.category !== "SERVICES_NONRES") {
      ctx.addIssue({
        code: "custom",
        path: ["reverseCharge"],
        message: "finance.reverseChargeRequiresNonResidentServices",
      });
    }
  });
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
