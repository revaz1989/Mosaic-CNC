import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { getCostingRates, getMachineProfile } from "@/server/services/settings.service";
import {
  materialOptionsWithCost,
  consumableOptions,
} from "@/server/services/catalog.service";
import { patternOptions } from "@/server/services/pattern.service";
import { customerOptions } from "@/server/services/customer.service";
import { CalculatorClient } from "@/components/costing/calculator-client";

export default async function CalculatorPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const initialPatternId =
    typeof sp.patternId === "string" ? sp.patternId : undefined;

  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "QUOTES_CREATE")) {
    redirect(`/${locale}/dashboard`);
  }

  const [t, rates, materials, patterns, customers, consumables, machineProfile] =
    await Promise.all([
      getTranslations(),
      getCostingRates(),
      materialOptionsWithCost(),
      patternOptions(),
      customerOptions(),
      consumableOptions(),
      getMachineProfile(),
    ]);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">{t("nav.calculator")}</h1>
      <CalculatorClient
        locale={locale}
        rates={rates}
        materialOptions={materials}
        patternOptions={patterns}
        customers={customers}
        canSavePattern={hasPermission(user.role, "PATTERNS_MANAGE")}
        initialPatternId={initialPatternId}
        consumableOptions={consumables}
        canEditRates={hasPermission(user.role, "SETTINGS_MANAGE")}
        machineProfile={machineProfile}
      />
    </div>
  );
}
