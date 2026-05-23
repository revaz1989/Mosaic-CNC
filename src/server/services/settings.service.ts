import { prisma } from "@/lib/db";
import {
  costingRatesSchema,
  type CostingRates,
} from "@/lib/costing/costing-input.schema";

const COSTING_RATES_KEY = "costingRates";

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
