"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/current-user";
import { isAppError } from "@/lib/errors";
import {
  updateCostingRates,
  updateTaxSettings,
} from "@/server/services/settings.service";
import { routing, type AppLocale } from "@/i18n/routing";

function getLocale(formData: FormData): AppLocale {
  const value = String(formData.get("locale") ?? "");
  return (routing.locales as readonly string[]).includes(value)
    ? (value as AppLocale)
    : routing.defaultLocale;
}

export interface SettingsFormState {
  error?: string;
  success?: boolean;
}

const NUMERIC_FIELDS = [
  "garnetPrice",
  "garnetRate",
  "elecPrice",
  "machinePower",
  "waterCost",
  "wearCost",
  "laborRate",
  "overheadPerTile",
  "marginPercent",
  "cutSpeed",
  "assemblyMinPerPiece",
  "pierceSeconds",
  "defaultYieldPercent",
] as const;

export async function updateCostingRatesAction(
  _prev: SettingsFormState,
  formData: FormData,
): Promise<SettingsFormState> {
  const locale = getLocale(formData);
  try {
    await requirePermission("SETTINGS_MANAGE");
    const input: Record<string, unknown> = {
      currency: String(formData.get("currency") ?? "GEL").trim() || "GEL",
    };
    for (const f of NUMERIC_FIELDS) input[f] = formData.get(f);
    await updateCostingRates(input);
  } catch (error) {
    return {
      error: isAppError(error) ? error.messageKey : "errors.validationError",
    };
  }
  revalidatePath(`/${locale}/settings/costing`);
  return { success: true };
}

const TAX_NUMERIC_FIELDS = [
  "vatRate",
  "vatThreshold",
  "citRate",
  "citGrossUpDivisor",
  "dividendWhtRate",
  "pitRate",
  "pensionEmployeeRate",
  "pensionEmployerRate",
  "propertyTaxRate",
  "representationCapPercent",
] as const;

export async function updateTaxSettingsAction(
  _prev: SettingsFormState,
  formData: FormData,
): Promise<SettingsFormState> {
  const locale = getLocale(formData);
  try {
    await requirePermission("SETTINGS_MANAGE");
    const input: Record<string, unknown> = {
      currency: String(formData.get("currency") ?? "GEL").trim() || "GEL",
    };
    for (const f of TAX_NUMERIC_FIELDS) input[f] = formData.get(f);
    await updateTaxSettings(input);
  } catch (error) {
    return {
      error: isAppError(error) ? error.messageKey : "errors.validationError",
    };
  }
  revalidatePath(`/${locale}/settings/finance`);
  return { success: true };
}
