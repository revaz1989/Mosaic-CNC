import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { listQuotes } from "@/server/services/quote.service";
import { NewJobForm } from "@/components/production/production-forms";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function NewJobPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "JOBS_MANAGE")) {
    redirect(`/${locale}/production/jobs`);
  }

  const [t, quotes] = await Promise.all([getTranslations(), listQuotes()]);

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <h1 className="text-2xl font-bold">{t("production.newJob")}</h1>
      <Card>
        <CardHeader>
          <CardTitle>{t("production.newJob")}</CardTitle>
        </CardHeader>
        <CardContent>
          <NewJobForm
            locale={locale}
            quotes={quotes.map((q) => ({
              id: q.id,
              quoteNumber: q.quoteNumber,
              title: q.title,
            }))}
          />
        </CardContent>
      </Card>
    </div>
  );
}
