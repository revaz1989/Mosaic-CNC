import { z } from "zod";
import { isAccountingPeriod } from "@/lib/accounting/accounting-core";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function emptyToUndefined(value: unknown) {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

export const journalLineSchema = z.object({
  accountId: z.string().min(1),
  projectId: z.string().min(1).nullish(),
  description: z.string().max(300).nullish(),
  debit: z.coerce.number().nonnegative().default(0),
  credit: z.coerce.number().nonnegative().default(0),
});

export const createManualJournalEntrySchema = z.object({
  date: z.coerce.date(),
  memo: z.string().max(500).nullish(),
  sourceNumber: z.string().max(100).nullish(),
  currencyCode: z.string().min(1).max(8).default("GEL"),
  exchangeRate: z.coerce.number().positive().default(1),
  lines: z.array(journalLineSchema).min(2),
});

export type CreateManualJournalEntryInput = z.infer<
  typeof createManualJournalEntrySchema
>;

export const postOpeningBalancesSchema = createManualJournalEntrySchema.omit({
  currencyCode: true,
  exchangeRate: true,
});

export type PostOpeningBalancesInput = z.infer<
  typeof postOpeningBalancesSchema
>;

export const accountingPeriodSchema = z
  .string()
  .refine(isAccountingPeriod, "accounting.invalidPeriod");

export const JOURNAL_ENTRY_STATUSES = [
  "DRAFT",
  "POSTED",
  "REVERSED",
  "VOID",
] as const;

export const JOURNAL_ENTRY_SIDES = ["any", "debit", "credit"] as const;

export const ACCOUNTING_REPORT_SECTIONS = [
  "trialBalance",
  "accountCard",
  "generalLedger",
  "journalOrders",
  "chess",
] as const;

export const DEFAULT_ACCOUNTING_REPORT_SECTIONS = [
  ...ACCOUNTING_REPORT_SECTIONS,
] as const;

export type AccountingReportSection =
  (typeof ACCOUNTING_REPORT_SECTIONS)[number];

const optionalText = (max: number) =>
  z.preprocess(emptyToUndefined, z.string().max(max).optional());

const optionalIsoDate = z.preprocess(
  emptyToUndefined,
  z.string().regex(ISO_DATE).optional(),
);

const optionalAmount = z.preprocess(
  emptyToUndefined,
  z.coerce.number().nonnegative().optional(),
);

export const journalEntryFilterSchema = z.object({
  q: optionalText(200),
  from: optionalIsoDate,
  to: optionalIsoDate,
  sourceType: optionalText(80),
  sourceNumber: optionalText(100),
  currencyCode: optionalText(8),
  status: z.preprocess(
    emptyToUndefined,
    z.enum(JOURNAL_ENTRY_STATUSES).optional(),
  ),
  accountId: optionalText(100),
  side: z
    .preprocess(emptyToUndefined, z.enum(JOURNAL_ENTRY_SIDES).optional())
    .default("any"),
  amountMin: optionalAmount,
  amountMax: optionalAmount,
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(10).max(200).default(50),
});

export type JournalEntryFilterInput = z.infer<typeof journalEntryFilterSchema>;

export const customReportFormSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    description: z.string().trim().max(500).optional(),
    from: optionalIsoDate,
    to: optionalIsoDate,
    accountId: optionalText(100),
    sections: z.array(z.enum(ACCOUNTING_REPORT_SECTIONS)).min(1),
    isShared: z.coerce.boolean().default(false),
  })
  .refine(
    (value) => !value.from || !value.to || value.from <= value.to,
    "accounting.invalidReportRange",
  );

export type CustomReportFormInput = z.infer<typeof customReportFormSchema>;

export const upsertExchangeRateSchema = z.object({
  currencyCode: z.string().min(1).max(8),
  validOn: z.coerce.date(),
  rateToGel: z.coerce.number().positive(),
  source: z.string().max(100).nullish(),
});

export type UpsertExchangeRateInput = z.infer<typeof upsertExchangeRateSchema>;
