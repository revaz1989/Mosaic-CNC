"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth/current-user";
import { isAppError } from "@/lib/errors";
import {
  createInvoiceFromOrder,
  createRevenue,
  createExpense,
} from "@/server/services/finance.service";
import { recordAudit } from "@/server/services/audit.service";
import {
  createInvoiceFromOrderSchema,
  createRevenueSchema,
  createExpenseSchema,
} from "@/lib/validation/finance";
import { routing, type AppLocale } from "@/i18n/routing";

function getLocale(formData: FormData): AppLocale {
  const value = String(formData.get("locale") ?? "");
  return (routing.locales as readonly string[]).includes(value)
    ? (value as AppLocale)
    : routing.defaultLocale;
}

function optText(formData: FormData, key: string): string | undefined {
  const v = String(formData.get(key) ?? "").trim();
  return v === "" ? undefined : v;
}

function checkbox(formData: FormData, key: string): boolean {
  const v = formData.get(key);
  return v === "on" || v === "true";
}

export interface FinanceFormState {
  error?: string;
  success?: boolean;
  values?: Record<string, string | boolean | undefined>;
}

export async function createRevenueAction(
  _prev: FinanceFormState,
  formData: FormData,
): Promise<FinanceFormState> {
  const locale = getLocale(formData);
  const values: NonNullable<FinanceFormState["values"]> = {
    date: optText(formData, "date"),
    customerId: optText(formData, "customerId"),
    orderId: optText(formData, "orderId"),
    description: optText(formData, "description"),
    netAmount: optText(formData, "netAmount"),
    vatRate: optText(formData, "vatRate"),
    isVatExempt: checkbox(formData, "isVatExempt"),
    isExport: checkbox(formData, "isExport"),
  };
  try {
    const actor = await requirePermission("FINANCE_MANAGE");
    const parsed = createRevenueSchema.safeParse({
      date: values.date,
      customerId: values.customerId,
      orderId: values.orderId,
      description: values.description,
      netAmount: values.netAmount,
      vatRate: values.vatRate,
      isVatExempt: values.isVatExempt,
      isExport: values.isExport,
    });
    if (!parsed.success) return { error: "errors.validationError", values };
    const entry = await createRevenue(parsed.data, actor.id);
    await recordAudit({
      actorId: actor.id,
      action: "revenue.create",
      entityType: "RevenueEntry",
      entityId: entry.id,
      metadata: { docNumber: entry.docNumber, netAmount: entry.netAmount.toString() },
    });
  } catch (error) {
    return { error: isAppError(error) ? error.messageKey : "errors.internalError", values };
  }
  revalidatePath(`/${locale}/finance`);
  revalidatePath(`/${locale}/finance/revenue`);
  revalidatePath(`/${locale}/finance/accounts`);
  revalidatePath(`/${locale}/finance/journal`);
  revalidatePath(`/${locale}/finance/reports`);
  redirect(`/${locale}/finance/revenue`);
}

export async function createInvoiceFromOrderAction(
  _prev: FinanceFormState,
  formData: FormData,
): Promise<FinanceFormState> {
  const locale = getLocale(formData);
  const values: NonNullable<FinanceFormState["values"]> = {
    orderId: optText(formData, "orderId"),
    date: optText(formData, "date"),
  };
  let invoiceId: string;
  try {
    const actor = await requirePermission("FINANCE_MANAGE");
    const parsed = createInvoiceFromOrderSchema.safeParse({
      orderId: values.orderId,
      date: values.date,
    });
    if (!parsed.success) return { error: "errors.validationError", values };
    const result = await createInvoiceFromOrder(parsed.data, actor.id);
    invoiceId = result.entry.id;
    await recordAudit({
      actorId: actor.id,
      action: result.created ? "invoice.create" : "invoice.reopen_existing",
      entityType: "RevenueEntry",
      entityId: result.entry.id,
      metadata: {
        docNumber: result.entry.docNumber,
        orderId: parsed.data.orderId,
        grossAmount: result.entry.grossAmount.toString(),
      },
    });
  } catch (error) {
    return { error: isAppError(error) ? error.messageKey : "errors.internalError", values };
  }
  revalidatePath(`/${locale}/orders/${values.orderId ?? ""}`);
  revalidatePath(`/${locale}/orders`);
  revalidatePath(`/${locale}/finance`);
  revalidatePath(`/${locale}/finance/revenue`);
  revalidatePath(`/${locale}/finance/accounts`);
  revalidatePath(`/${locale}/finance/journal`);
  revalidatePath(`/${locale}/finance/reports`);
  redirect(`/${locale}/finance/revenue/${invoiceId}`);
}

export async function createExpenseAction(
  _prev: FinanceFormState,
  formData: FormData,
): Promise<FinanceFormState> {
  const locale = getLocale(formData);
  const values: NonNullable<FinanceFormState["values"]> = {
    date: optText(formData, "date"),
    supplierId: optText(formData, "supplierId"),
    slabId: optText(formData, "slabId"),
    category: optText(formData, "category"),
    description: optText(formData, "description"),
    netAmount: optText(formData, "netAmount"),
    vatRate: optText(formData, "vatRate"),
    vatDeductible: checkbox(formData, "vatDeductible"),
    isBusinessRelated: checkbox(formData, "isBusinessRelated"),
    reverseCharge: checkbox(formData, "reverseCharge"),
    documentRef: optText(formData, "documentRef"),
  };
  try {
    const actor = await requirePermission("FINANCE_MANAGE");
    const parsed = createExpenseSchema.safeParse({
      date: values.date,
      supplierId: values.supplierId,
      slabId: values.slabId,
      category: values.category,
      description: values.description,
      netAmount: values.netAmount,
      vatRate: values.vatRate,
      vatDeductible: values.vatDeductible,
      isBusinessRelated: values.isBusinessRelated,
      reverseCharge: values.reverseCharge,
      documentRef: values.documentRef,
    });
    if (!parsed.success) return { error: "errors.validationError", values };
    const entry = await createExpense(parsed.data, actor.id);
    await recordAudit({
      actorId: actor.id,
      action: "expense.create",
      entityType: "ExpenseEntry",
      entityId: entry.id,
      metadata: {
        docNumber: entry.docNumber,
        category: entry.category,
        netAmount: entry.netAmount.toString(),
      },
    });
  } catch (error) {
    return { error: isAppError(error) ? error.messageKey : "errors.internalError", values };
  }
  revalidatePath(`/${locale}/finance`);
  revalidatePath(`/${locale}/finance/expenses`);
  revalidatePath(`/${locale}/finance/accounts`);
  revalidatePath(`/${locale}/finance/journal`);
  revalidatePath(`/${locale}/finance/reports`);
  redirect(`/${locale}/finance/expenses`);
}
