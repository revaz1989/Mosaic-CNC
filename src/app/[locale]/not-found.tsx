import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export default async function NotFound() {
  const t = await getTranslations();
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-6xl font-bold text-[var(--color-muted-foreground)]">
        404
      </p>
      <p className="text-lg">{t("errors.notFound")}</p>
      <Link
        href="/dashboard"
        className="text-[var(--color-primary)] underline-offset-4 hover:underline"
      >
        {t("nav.dashboard")}
      </Link>
    </main>
  );
}
