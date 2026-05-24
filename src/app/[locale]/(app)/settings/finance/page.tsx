import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { getTaxSettings } from "@/server/services/settings.service";
import { TaxSettingsForm } from "@/components/settings/tax-settings-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default async function FinanceSettingsPage({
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

  const [t, settings] = await Promise.all([getTranslations(), getTaxSettings()]);

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <h1 className="text-2xl font-bold">{t("tax.ratesTitle")}</h1>
      <Card>
        <CardHeader>
          <CardTitle>{t("tax.ratesTitle")}</CardTitle>
          <CardDescription>{t("tax.ratesHint")}</CardDescription>
        </CardHeader>
        <CardContent>
          <TaxSettingsForm locale={locale} settings={settings} />
        </CardContent>
      </Card>
    </div>
  );
}
