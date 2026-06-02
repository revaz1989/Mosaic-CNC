"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/current-user";
import { isAppError } from "@/lib/errors";
import {
  computeAndSaveVatReturn,
  markTaxReturnFiled,
  markTaxReturnPaid,
  recordDividend,
  createFixedAsset,
  postFixedAssetDepreciation,
} from "@/server/services/tax.service";
import { recordAudit } from "@/server/services/audit.service";
import {
  periodSchema,
  recordDividendSchema,
  createFixedAssetSchema,
  postFixedAssetDepreciationSchema,
} from "@/lib/validation/finance";
import { routing, type AppLocale } from "@/i18n/routing";

function optText(formData: FormData, key: string): string | undefined {
  const v = String(formData.get(key) ?? "").trim();
  return v === "" ? undefined : v;
}

function checkbox(formData: FormData, key: string): boolean {
  const v = formData.get(key);
  return v === "on" || v === "true";
}

export interface TaxFormState {
  error?: string;
  success?: boolean;
  values?: Record<string, string | boolean | undefined>;
}

function getLocale(formData: FormData): AppLocale {
  const value = String(formData.get("locale") ?? "");
  return (routing.locales as readonly string[]).includes(value)
    ? (value as AppLocale)
    : routing.defaultLocale;
}

export async function computeVatReturnAction(formData: FormData): Promise<void> {
  const locale = getLocale(formData);
  const actor = await requirePermission("TAX_MANAGE");
  const parsed = periodSchema.safeParse(String(formData.get("period") ?? ""));
  if (!parsed.success) return;
  const ret = await computeAndSaveVatReturn(parsed.data);
  await recordAudit({
    actorId: actor.id,
    action: "tax.vat.compute",
    entityType: "TaxReturn",
    entityId: ret.id,
    metadata: { period: parsed.data, amountDue: ret.amountDue.toString() },
  });
  revalidatePath(`/${locale}/finance/taxes`);
  revalidatePath(`/${locale}/finance`);
}

export async function markVatFiledAction(formData: FormData): Promise<void> {
  const locale = getLocale(formData);
  const id = String(formData.get("id") ?? "");
  const actor = await requirePermission("TAX_MANAGE");
  if (!id) return;
  await markTaxReturnFiled(id);
  await recordAudit({
    actorId: actor.id,
    action: "tax.return.filed",
    entityType: "TaxReturn",
    entityId: id,
  });
  revalidatePath(`/${locale}/finance/taxes`);
}

export async function markVatPaidAction(formData: FormData): Promise<void> {
  const locale = getLocale(formData);
  const id = String(formData.get("id") ?? "");
  const actor = await requirePermission("TAX_MANAGE");
  if (!id) return;
  await markTaxReturnPaid(id, actor.id);
  await recordAudit({
    actorId: actor.id,
    action: "tax.return.paid",
    entityType: "TaxReturn",
    entityId: id,
  });
  revalidatePath(`/${locale}/finance/taxes`);
  revalidatePath(`/${locale}/finance/accounts`);
  revalidatePath(`/${locale}/finance/journal`);
  revalidatePath(`/${locale}/finance/reports`);
}

export async function recordDividendAction(
  _prev: TaxFormState,
  formData: FormData,
): Promise<TaxFormState> {
  const locale = getLocale(formData);
  try {
    const actor = await requirePermission("DIVIDENDS_MANAGE");
    const parsed = recordDividendSchema.safeParse({
      date: optText(formData, "date"),
      recipientType: optText(formData, "recipientType"),
      recipientName: optText(formData, "recipientName"),
      netDividend: formData.get("netDividend"),
      notes: optText(formData, "notes"),
    });
    if (!parsed.success) return { error: "errors.validationError" };
    const dist = await recordDividend(parsed.data, actor.id);
    await recordAudit({
      actorId: actor.id,
      action: "dividend.record",
      entityType: "DividendDistribution",
      entityId: dist.id,
      metadata: { docNumber: dist.docNumber, netDividend: dist.netDividend.toString() },
    });
  } catch (error) {
    return { error: isAppError(error) ? error.messageKey : "errors.internalError" };
  }
  revalidatePath(`/${locale}/finance/dividends`);
  revalidatePath(`/${locale}/finance/taxes`);
  revalidatePath(`/${locale}/finance/summary`);
  revalidatePath(`/${locale}/finance/accounts`);
  revalidatePath(`/${locale}/finance/journal`);
  revalidatePath(`/${locale}/finance/reports`);
  return { success: true };
}

export async function createFixedAssetAction(
  _prev: TaxFormState,
  formData: FormData,
): Promise<TaxFormState> {
  const locale = getLocale(formData);
  try {
    const actor = await requirePermission("FINANCE_MANAGE");
    const parsed = createFixedAssetSchema.safeParse({
      name: optText(formData, "name"),
      acquiredAt: optText(formData, "acquiredAt"),
      cost: formData.get("cost"),
      bookValue: formData.get("bookValue"),
      depreciationRatePercent: formData.get("depreciationRatePercent") ?? 0,
      isRealEstate: checkbox(formData, "isRealEstate"),
      notes: optText(formData, "notes"),
    });
    if (!parsed.success) return { error: "errors.validationError" };
    const asset = await createFixedAsset(parsed.data, actor.id);
    await recordAudit({
      actorId: actor.id,
      action: "asset.create",
      entityType: "FixedAsset",
      entityId: asset.id,
      metadata: { name: asset.name },
    });
  } catch (error) {
    return { error: isAppError(error) ? error.messageKey : "errors.internalError" };
  }
  revalidatePath(`/${locale}/finance/assets`);
  revalidatePath(`/${locale}/finance/summary`);
  revalidatePath(`/${locale}/finance/accounts`);
  revalidatePath(`/${locale}/finance/journal`);
  revalidatePath(`/${locale}/finance/reports`);
  return { success: true };
}

export async function postFixedAssetDepreciationAction(
  _prev: TaxFormState,
  formData: FormData,
): Promise<TaxFormState> {
  const locale = getLocale(formData);
  const values: NonNullable<TaxFormState["values"]> = {
    assetId: optText(formData, "assetId"),
    year: optText(formData, "year"),
  };
  try {
    const actor = await requirePermission("FINANCE_MANAGE");
    const parsed = postFixedAssetDepreciationSchema.safeParse({
      assetId: values.assetId,
      year: values.year,
    });
    if (!parsed.success) return { error: "errors.validationError", values };
    const result = await postFixedAssetDepreciation(parsed.data, actor.id);
    await recordAudit({
      actorId: actor.id,
      action: result.alreadyPosted
        ? "asset.depreciation_existing"
        : "asset.depreciation_post",
      entityType: "FixedAsset",
      entityId: result.asset.id,
      metadata: {
        year: parsed.data.year,
        amount: result.amount,
        entryNumber: result.entry.entryNumber,
      },
    });
  } catch (error) {
    return { error: isAppError(error) ? error.messageKey : "errors.internalError", values };
  }
  revalidatePath(`/${locale}/finance/assets`);
  revalidatePath(`/${locale}/finance/summary`);
  revalidatePath(`/${locale}/finance/accounts`);
  revalidatePath(`/${locale}/finance/journal`);
  revalidatePath(`/${locale}/finance/reports`);
  return { success: true, values };
}
