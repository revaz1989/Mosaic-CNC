import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getProtectedUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/db";
import { NewJobForm } from "@/components/production/production-forms";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function NewJobPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const user = await getProtectedUser();
  if (!user || !hasPermission(user.role, "JOBS_MANAGE")) {
    redirect(`/${locale}/production/jobs`);
  }

  const [t, patterns] = await Promise.all([
    getTranslations(),
    prisma.pattern.findMany({
      where: { isActive: true },
      select: { id: true, name: true, code: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <h1 className="text-2xl font-bold">{t("production.newJob")}</h1>
      <Card>
        <CardHeader>
          <CardTitle>{t("production.newJob")}</CardTitle>
        </CardHeader>
        <CardContent>
          <NewJobForm locale={locale} patterns={patterns} />
        </CardContent>
      </Card>
    </div>
  );
}
