"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/current-user";
import { isAppError } from "@/lib/errors";
import {
  updateCostingRates,
  updateTaxSettings,
  updateMachineProfile,
  updateCompanyProfile,
} from "@/server/services/settings.service";
import { recordAudit } from "@/server/services/audit.service";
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
    const actor = await requirePermission("SETTINGS_MANAGE");
    const input: Record<string, unknown> = {
      currency: String(formData.get("currency") ?? "GEL").trim() || "GEL",
    };
    for (const f of NUMERIC_FIELDS) input[f] = formData.get(f);
    await updateCostingRates(input);
    await recordAudit({
      actorId: actor.id,
      action: "settings.costing.update",
      entityType: "AppSetting",
      entityId: "costingRates",
      metadata: { key: "costingRates" },
    });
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
    const actor = await requirePermission("SETTINGS_MANAGE");
    const input: Record<string, unknown> = {
      currency: String(formData.get("currency") ?? "GEL").trim() || "GEL",
    };
    for (const f of TAX_NUMERIC_FIELDS) input[f] = formData.get(f);
    await updateTaxSettings(input);
    await recordAudit({
      actorId: actor.id,
      action: "settings.tax.update",
      entityType: "AppSetting",
      entityId: "taxSettings",
      metadata: { key: "taxSettings" },
    });
  } catch (error) {
    return {
      error: isAppError(error) ? error.messageKey : "errors.validationError",
    };
  }
  revalidatePath(`/${locale}/settings/finance`);
  return { success: true };
}

const MACHINE_NUMERIC_FIELDS = [
  "bedWidthMm",
  "bedHeightMm",
  "maxThicknessMm",
  "minHoleMm",
  "minInternalRadiusMm",
  "minPartMm",
  "edgeMarginMm",
  "pressureMpa",
  "orificeMm",
  "mixingTubeMm",
  "abrasiveMesh",
  "kerfWidthMm",
  "standoffMm",
  "rapidSpeedMmMin",
  "setupMinutes",
  "pierceSecondsDefault",
  "cutSpeedDefaultMmMin",
] as const;

export async function updateMachineProfileAction(
  _prev: SettingsFormState,
  formData: FormData,
): Promise<SettingsFormState> {
  const locale = getLocale(formData);
  try {
    const actor = await requirePermission("SETTINGS_MANAGE");
    const input: Record<string, unknown> = {};
    for (const f of MACHINE_NUMERIC_FIELDS) input[f] = formData.get(f);

    // The cut-rate table is submitted as a JSON array (built client-side).
    let cutRates: unknown = [];
    const raw = formData.get("cutRates");
    if (typeof raw === "string" && raw.trim() !== "") {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) cutRates = parsed;
      } catch {
        return { error: "errors.validationError" };
      }
    }
    input.cutRates = cutRates;

    await updateMachineProfile(input);
    await recordAudit({
      actorId: actor.id,
      action: "settings.machine.update",
      entityType: "AppSetting",
      entityId: "machineProfile",
      metadata: { key: "machineProfile" },
    });
  } catch (error) {
    return {
      error: isAppError(error) ? error.messageKey : "errors.validationError",
    };
  }
  revalidatePath(`/${locale}/settings/machine`);
  return { success: true };
}

const COMPANY_TEXT_FIELDS = [
  "legalName",
  "legalNameEn",
  "taxId",
  "address",
  "phone",
  "email",
  "website",
] as const;

export async function updateCompanyProfileAction(
  _prev: SettingsFormState,
  formData: FormData,
): Promise<SettingsFormState> {
  const locale = getLocale(formData);
  try {
    const actor = await requirePermission("SETTINGS_MANAGE");
    const input: Record<string, unknown> = {
      vatPayer: formData.get("vatPayer") === "on",
      vatRate: formData.get("vatRate"),
    };
    for (const f of COMPANY_TEXT_FIELDS) {
      input[f] = String(formData.get(f) ?? "").trim();
    }

    // Bank accounts are submitted as a JSON array (built client-side).
    let bankAccounts: unknown = [];
    const raw = formData.get("bankAccounts");
    if (typeof raw === "string" && raw.trim() !== "") {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) bankAccounts = parsed;
      } catch {
        return { error: "errors.validationError" };
      }
    }
    input.bankAccounts = bankAccounts;

    await updateCompanyProfile(input);
    await recordAudit({
      actorId: actor.id,
      action: "settings.company.update",
      entityType: "AppSetting",
      entityId: "companyProfile",
      metadata: { key: "companyProfile" },
    });
  } catch (error) {
    return {
      error: isAppError(error) ? error.messageKey : "errors.validationError",
    };
  }
  revalidatePath(`/${locale}/settings/company`);
  return { success: true };
}
