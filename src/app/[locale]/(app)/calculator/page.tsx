import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { getCostingRates } from "@/server/services/settings.service";
import { materialOptionsWithCost } from "@/server/services/catalog.service";
import { patternOptions } from "@/server/services/pattern.service";
import { customerOptions } from "@/server/services/customer.service";
import { CalculatorClient } from "@/components/costing/calculator-client";

export default async function CalculatorPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "QUOTES_CREATE")) {
    redirect(`/${locale}/dashboard`);
  }

  const [t, rates, materials, patterns, customers] = await Promise.all([
    getTranslations(),
    getCostingRates(),
    materialOptionsWithCost(),
    patternOptions(),
    customerOptions(),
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
      />
    </div>
  );
}
