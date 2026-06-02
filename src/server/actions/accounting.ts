"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/current-user";
import { isAppError } from "@/lib/errors";
import {
  closeAccountingPeriod,
  createManualJournalEntry,
  importExchangeRates,
  postOpeningBalances,
  reopenAccountingPeriod,
  upsertExchangeRate,
} from "@/server/services/accounting.service";
import { recordAudit } from "@/server/services/audit.service";
import { parseExchangeRatesCsv } from "@/lib/csv/exchange-rates";
import {
  createCustomReport,
  deleteCustomReport,
} from "@/server/services/custom-report.service";
import {
  accountingPeriodSchema,
  customReportFormSchema,
  createManualJournalEntrySchema,
  postOpeningBalancesSchema,
  upsertExchangeRateSchema,
} from "@/lib/validation/accounting";
import { routing, type AppLocale } from "@/i18n/routing";

export interface AccountingFormState {
  error?: string;
  success?: boolean;
  values?: {
    date?: string;
    memo?: string;
    sourceNumber?: string;
    currencyCode?: string;
    exchangeRate?: string;
    lines: {
      accountId?: string;
      description?: string;
      debit?: string;
      credit?: string;
    }[];
  };
}

export interface ExchangeRateFormState {
  error?: string;
  detail?: string;
  success?: boolean;
  imported?: number;
  created?: number;
  updated?: number;
  values?: {
    currencyCode?: string;
    validOn?: string;
    rateToGel?: string;
    source?: string;
  };
}

export interface CustomReportFormState {
  error?: string;
  success?: boolean;
  values?: {
    name?: string;
    description?: string;
    from?: string;
    to?: string;
    accountId?: string;
    sections?: string[];
    isShared?: boolean;
  };
}

function getLocale(formData: FormData): AppLocale {
  const value = String(formData.get("locale") ?? "");
  return (routing.locales as readonly string[]).includes(value)
    ? (value as AppLocale)
    : routing.defaultLocale;
}

function optText(formData: FormData, key: string): string | undefined {
  const value = String(formData.get(key) ?? "").trim();
  return value === "" ? undefined : value;
}

export async function createManualJournalEntryAction(
  _prev: AccountingFormState,
  formData: FormData,
): Promise<AccountingFormState> {
  const locale = getLocale(formData);
  const values: NonNullable<AccountingFormState["values"]> = {
    date: optText(formData, "date"),
    memo: optText(formData, "memo"),
    sourceNumber: optText(formData, "sourceNumber"),
    currencyCode: optText(formData, "currencyCode") ?? "GEL",
    exchangeRate: optText(formData, "exchangeRate") ?? "1",
    lines: Array.from({ length: 6 }, (_, index) => ({
      accountId: optText(formData, `lineAccountId_${index}`),
      description: optText(formData, `lineDescription_${index}`),
      debit: optText(formData, `lineDebit_${index}`),
      credit: optText(formData, `lineCredit_${index}`),
    })),
  };
  try {
    const actor = await requirePermission("ACCOUNTING_MANAGE");
    const lines = values.lines.filter(
      (line) => line.accountId || Number(line.debit) > 0 || Number(line.credit) > 0,
    );

    const parsed = createManualJournalEntrySchema.safeParse({
      date: values.date,
      memo: values.memo,
      sourceNumber: values.sourceNumber,
      currencyCode: values.currencyCode,
      exchangeRate: values.exchangeRate,
      lines,
    });
    if (!parsed.success) return { error: "errors.validationError", values };
    const entry = await createManualJournalEntry(parsed.data, actor.id);
    await recordAudit({
      actorId: actor.id,
      action: "accounting.journal_create",
      entityType: "JournalEntry",
      entityId: entry.id,
      metadata: { entryNumber: entry.entryNumber },
    });
  } catch (error) {
    return {
      error: isAppError(error) ? error.messageKey : "errors.internalError",
      values,
    };
  }
  revalidatePath(`/${locale}/finance/journal`);
  revalidatePath(`/${locale}/finance/accounts`);
  revalidatePath(`/${locale}/finance/reports`);
  return { success: true };
}

export async function postOpeningBalancesAction(
  _prev: AccountingFormState,
  formData: FormData,
): Promise<AccountingFormState> {
  const locale = getLocale(formData);
  const values: NonNullable<AccountingFormState["values"]> = {
    date: optText(formData, "date"),
    memo: optText(formData, "memo"),
    sourceNumber: optText(formData, "sourceNumber"),
    lines: Array.from({ length: 12 }, (_, index) => ({
      accountId: optText(formData, `lineAccountId_${index}`),
      description: optText(formData, `lineDescription_${index}`),
      debit: optText(formData, `lineDebit_${index}`),
      credit: optText(formData, `lineCredit_${index}`),
    })),
  };
  try {
    const actor = await requirePermission("ACCOUNTING_MANAGE");
    const lines = values.lines.filter(
      (line) => line.accountId || Number(line.debit) > 0 || Number(line.credit) > 0,
    );

    const parsed = postOpeningBalancesSchema.safeParse({
      date: values.date,
      memo: values.memo,
      sourceNumber: values.sourceNumber,
      lines,
    });
    if (!parsed.success) return { error: "errors.validationError", values };
    const entry = await postOpeningBalances(parsed.data, actor.id);
    await recordAudit({
      actorId: actor.id,
      action: "accounting.opening_balances_post",
      entityType: "JournalEntry",
      entityId: entry.id,
      metadata: { entryNumber: entry.entryNumber, sourceId: entry.sourceId },
    });
  } catch (error) {
    return {
      error: isAppError(error) ? error.messageKey : "errors.internalError",
      values,
    };
  }
  revalidatePath(`/${locale}/finance/opening-balances`);
  revalidatePath(`/${locale}/finance/journal`);
  revalidatePath(`/${locale}/finance/accounts`);
  revalidatePath(`/${locale}/finance/reports`);
  return { success: true };
}

export async function upsertExchangeRateAction(
  _prev: ExchangeRateFormState,
  formData: FormData,
): Promise<ExchangeRateFormState> {
  const locale = getLocale(formData);
  const values: NonNullable<ExchangeRateFormState["values"]> = {
    currencyCode: optText(formData, "currencyCode"),
    validOn: optText(formData, "validOn"),
    rateToGel: optText(formData, "rateToGel"),
    source: optText(formData, "source"),
  };
  const parsed = upsertExchangeRateSchema.safeParse({
    currencyCode: values.currencyCode,
    validOn: values.validOn,
    rateToGel: values.rateToGel,
    source: values.source,
  });
  if (!parsed.success) return { error: "errors.validationError", values };
  try {
    const actor = await requirePermission("ACCOUNTING_MANAGE");
    const rate = await upsertExchangeRate(parsed.data);
    await recordAudit({
      actorId: actor.id,
      action: "accounting.exchange_rate_upsert",
      entityType: "ExchangeRate",
      entityId: rate.id,
      metadata: {
        currencyCode: rate.currencyCode,
        validOn: rate.validOn.toISOString().slice(0, 10),
        rateToGel: rate.rateToGel.toString(),
      },
    });
  } catch (error) {
    return {
      error: isAppError(error) ? error.messageKey : "errors.internalError",
      values,
    };
  }
  revalidatePath(`/${locale}/finance/exchange-rates`);
  revalidatePath(`/${locale}/finance/journal`);
  revalidatePath(`/${locale}/finance/reports`);
  return { success: true, values };
}

export async function importExchangeRatesAction(
  _prev: ExchangeRateFormState,
  formData: FormData,
): Promise<ExchangeRateFormState> {
  const locale = getLocale(formData);
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "accounting.exchangeRateImportMissingFile" };
  }
  if (file.size > 512 * 1024) {
    return { error: "accounting.exchangeRateImportTooLarge" };
  }

  const parsed = parseExchangeRatesCsv(await file.text());
  if (!parsed.ok) {
    return {
      error: "accounting.exchangeRateImportFailed",
      detail: parsed.errors.slice(0, 5).join(" "),
    };
  }

  try {
    const actor = await requirePermission("ACCOUNTING_MANAGE");
    const result = await importExchangeRates(parsed.rows);
    await recordAudit({
      actorId: actor.id,
      action: "accounting.exchange_rates_import",
      entityType: "ExchangeRate",
      entityId: "bulk",
      metadata: result,
    });
    revalidatePath(`/${locale}/finance/exchange-rates`);
    revalidatePath(`/${locale}/finance/journal`);
    revalidatePath(`/${locale}/finance/reports`);
    return { success: true, ...result };
  } catch (error) {
    return {
      error: isAppError(error) ? error.messageKey : "errors.internalError",
    };
  }
}

export async function createCustomReportAction(
  _prev: CustomReportFormState,
  formData: FormData,
): Promise<CustomReportFormState> {
  const locale = getLocale(formData);
  const values: NonNullable<CustomReportFormState["values"]> = {
    name: optText(formData, "name"),
    description: optText(formData, "description"),
    from: optText(formData, "from"),
    to: optText(formData, "to"),
    accountId: optText(formData, "accountId"),
    sections: formData.getAll("sections").map((value) => String(value)),
    isShared: formData.get("isShared") === "on",
  };
  const parsed = customReportFormSchema.safeParse(values);
  if (!parsed.success) return { error: "errors.validationError", values };

  try {
    const actor = await requirePermission("ACCOUNTING_MANAGE");
    const report = await createCustomReport(parsed.data, actor.id);
    await recordAudit({
      actorId: actor.id,
      action: "accounting.custom_report_create",
      entityType: "CustomReport",
      entityId: report.id,
      metadata: { name: report.name, sections: report.sections },
    });
    revalidatePath(`/${locale}/finance/reports`);
    return { success: true };
  } catch (error) {
    return {
      error: isAppError(error) ? error.messageKey : "errors.internalError",
      values,
    };
  }
}

export async function deleteCustomReportAction(formData: FormData): Promise<void> {
  const locale = getLocale(formData);
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  const actor = await requirePermission("ACCOUNTING_MANAGE");
  const report = await deleteCustomReport(id, actor.id);
  await recordAudit({
    actorId: actor.id,
    action: "accounting.custom_report_delete",
    entityType: "CustomReport",
    entityId: report.id,
    metadata: { name: report.name },
  });
  revalidatePath(`/${locale}/finance/reports`);
}

export async function closeAccountingPeriodAction(formData: FormData): Promise<void> {
  const actor = await requirePermission("PERIOD_CLOSE");
  const locale = getLocale(formData);
  const parsed = accountingPeriodSchema.safeParse(formData.get("period"));
  if (!parsed.success) return;
  const period = await closeAccountingPeriod(parsed.data, actor.id);
  await recordAudit({
    actorId: actor.id,
    action: "accounting.period_close",
    entityType: "AccountingPeriod",
    entityId: period.id,
    metadata: { period: period.period },
  });
  revalidatePath(`/${locale}/finance/periods`);
}

export async function reopenAccountingPeriodAction(formData: FormData): Promise<void> {
  const actor = await requirePermission("PERIOD_CLOSE");
  const locale = getLocale(formData);
  const parsed = accountingPeriodSchema.safeParse(formData.get("period"));
  if (!parsed.success) return;
  const period = await reopenAccountingPeriod(parsed.data);
  await recordAudit({
    actorId: actor.id,
    action: "accounting.period_reopen",
    entityType: "AccountingPeriod",
    entityId: period.id,
    metadata: { period: period.period },
  });
  revalidatePath(`/${locale}/finance/periods`);
}
