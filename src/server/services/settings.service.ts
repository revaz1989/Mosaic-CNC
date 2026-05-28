import { prisma } from "@/lib/db";
import {
  costingRatesSchema,
  type CostingRates,
} from "@/lib/costing/costing-input.schema";
import { taxSettingsSchema, type TaxSettings } from "@/lib/tax/tax-settings.schema";
import { machineProfileSchema, type MachineProfile } from "@/lib/costing/machine";

const COSTING_RATES_KEY = "costingRates";
const TAX_SETTINGS_KEY = "taxSettings";
const MACHINE_PROFILE_KEY = "machineProfile";

/** Read workshop costing rates, merging any stored overrides over defaults. */
export async function getCostingRates(): Promise<CostingRates> {
  const row = await prisma.appSetting.findUnique({
    where: { key: COSTING_RATES_KEY },
  });
  return costingRatesSchema.parse(
    row?.value && typeof row.value === "object" ? row.value : {},
  );
}

export async function updateCostingRates(input: unknown): Promise<CostingRates> {
  const parsed = costingRatesSchema.parse(input);
  await prisma.appSetting.upsert({
    where: { key: COSTING_RATES_KEY },
    create: { key: COSTING_RATES_KEY, value: parsed as never },
    update: { value: parsed as never },
  });
  return parsed;
}

/** Read Georgian tax parameters, merging any stored overrides over defaults. */
export async function getTaxSettings(): Promise<TaxSettings> {
  const row = await prisma.appSetting.findUnique({
    where: { key: TAX_SETTINGS_KEY },
  });
  return taxSettingsSchema.parse(
    row?.value && typeof row.value === "object" ? row.value : {},
  );
}

export async function updateTaxSettings(input: unknown): Promise<TaxSettings> {
  const parsed = taxSettingsSchema.parse(input);
  await prisma.appSetting.upsert({
    where: { key: TAX_SETTINGS_KEY },
    create: { key: TAX_SETTINGS_KEY, value: parsed as never },
    update: { value: parsed as never },
  });
  return parsed;
}

/** Read the waterjet machine profile + cutting table, merging stored over defaults. */
export async function getMachineProfile(): Promise<MachineProfile> {
  const row = await prisma.appSetting.findUnique({
    where: { key: MACHINE_PROFILE_KEY },
  });
  return machineProfileSchema.parse(
    row?.value && typeof row.value === "object" ? row.value : {},
  );
}

export async function updateMachineProfile(input: unknown): Promise<MachineProfile> {
  const parsed = machineProfileSchema.parse(input);
  await prisma.appSetting.upsert({
    where: { key: MACHINE_PROFILE_KEY },
    create: { key: MACHINE_PROFILE_KEY, value: parsed as never },
    update: { value: parsed as never },
  });
  return parsed;
}
