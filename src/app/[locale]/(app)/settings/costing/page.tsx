import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { getCostingRates } from "@/server/services/settings.service";
import { CostingRatesForm } from "@/components/settings/costing-rates-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default async function CostingSettingsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "SETTINGS_MANAGE")) {
    redirect(`/${locale}/dashboard`);
  }

  const [t, rates] = await Promise.all([getTranslations(), getCostingRates()]);

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <h1 className="text-2xl font-bold">{t("costing.ratesTitle")}</h1>
      <Card>
        <CardHeader>
          <CardTitle>{t("costing.ratesTitle")}</CardTitle>
          <CardDescription>{t("costing.ratesHint")}</CardDescription>
        </CardHeader>
        <CardContent>
          <CostingRatesForm locale={locale} rates={rates} />
        </CardContent>
      </Card>
    </div>
  );
}
