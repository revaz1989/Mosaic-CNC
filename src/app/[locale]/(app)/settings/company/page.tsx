import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { getCompanyProfile } from "@/server/services/settings.service";
import { CompanyProfileForm } from "@/components/settings/company-profile-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default async function CompanySettingsPage({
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

  const [t, profile] = await Promise.all([getTranslations(), getCompanyProfile()]);

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <h1 className="text-2xl font-bold">{t("company.title")}</h1>
      <Card>
        <CardHeader>
          <CardTitle>{t("company.title")}</CardTitle>
          <CardDescription>{t("company.hint")}</CardDescription>
        </CardHeader>
        <CardContent>
          <CompanyProfileForm locale={locale} profile={profile} />
        </CardContent>
      </Card>
    </div>
  );
}
