import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { ChangePasswordForm } from "@/components/auth/change-password-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default async function ChangePasswordPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const user = await getCurrentUser();
  if (!user) {
    redirect(`/${locale}/login`);
  }

  const t = await getTranslations();

  return (
    <main className="olive-entry flex min-h-screen items-center justify-center bg-[var(--color-muted)] p-4">
      <div className="w-full max-w-sm">
        <Card>
          <CardHeader>
            <CardTitle>{t("auth.changePasswordTitle")}</CardTitle>
            <CardDescription>
              {t("auth.changePasswordSubtitle")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ChangePasswordForm locale={locale} />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
