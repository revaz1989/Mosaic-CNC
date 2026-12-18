import { redirect } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { getProtectedUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { designs } from "@/server/services/studio.service";
import { PatternLibrary } from "@/components/studio/library";

export default async function PatternsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await getProtectedUser();
  if (!user || !hasPermission(user.role, "PATTERNS_VIEW"))
    redirect(`/${locale}/dashboard`);
  if (hasPermission(user.role, "QUOTES_CREATE"))
    redirect(`/${locale}/calculator`);
  return <PatternLibrary designs={await designs()} ka={locale === "ka"} />;
}
