import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { getAnnualSummary } from "@/server/services/tax.service";
import { getTaxSettings } from "@/server/services/settings.service";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";

const controlClass =
  "h-9 w-28 rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

export default async function SummaryPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;

  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "TAX_VIEW")) {
    redirect(`/${locale}/dashboard`);
  }

  const nowYear = new Date().getUTCFullYear();
  const parsed = typeof sp.year === "string" ? parseInt(sp.year, 10) : NaN;
  const year =
    Number.isFinite(parsed) && parsed >= 2000 && parsed <= 2100 ? parsed : nowYear;

  const [t, settings, s] = await Promise.all([
    getTranslations(),
    getTaxSettings(),
    getAnnualSummary(year),
  ]);
  const cur = settings.currency;
  const row = (label: string, value: string, muted = false) => (
    <div className="flex justify-between border-b border-[var(--color-border)] py-1.5">
      <dt className={muted ? "text-[var(--color-muted-foreground)]" : ""}>{label}</dt>
      <dd className={muted ? "text-[var(--color-muted-foreground)]" : "font-medium"}>
        {value}
      </dd>
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/finance">
            <ArrowLeft className="size-4" />
            {t("common.back")}
          </Link>
        </Button>
        <h1 className="text-2xl font-bold">{t("summary.title")}</h1>
      </div>

      <form className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="year" className="text-xs text-[var(--color-muted-foreground)]">
            {t("summary.year")}
          </label>
          <input
            id="year"
            name="year"
            type="number"
            min="2000"
            max="2100"
            defaultValue={year}
            className={controlClass}
          />
        </div>
        <Button type="submit" variant="outline" size="sm">
          {t("finance.apply")}
        </Button>
      </form>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-[var(--color-muted-foreground)]">
              {t("finance.revenueNet")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xl font-bold">{formatCurrency(s.revenueNet, cur, locale)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-[var(--color-muted-foreground)]">
              {t("finance.grossProfit")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xl font-bold">{formatCurrency(s.grossProfit, cur, locale)}</p>
          </CardContent>
        </Card>
        <Card className="border-[var(--color-primary)]">
          <CardHeader>
            <CardTitle className="text-sm font-medium text-[var(--color-muted-foreground)]">
              {t("summary.totalTax")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xl font-bold text-[var(--color-primary)]">
              {formatCurrency(s.totalTax, cur, locale)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-[var(--color-muted-foreground)]">
              {t("summary.effectiveRate")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xl font-bold">{s.effectiveRatePercent}%</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("summary.taxBreakdown")}</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="text-sm">
            {row(t("summary.vatPaid"), formatCurrency(s.vatPaid, cur, locale))}
            {row(t("summary.payrollPaid"), formatCurrency(s.payrollPaid, cur, locale))}
            {row(t("summary.dividendCit"), formatCurrency(s.dividendCit, cur, locale))}
            {row(
              `${t("summary.deemedCit")} (${formatCurrency(s.nonBusinessNet, cur, locale)})`,
              formatCurrency(s.deemedCit, cur, locale),
            )}
            {row(t("summary.dividendWht"), formatCurrency(s.dividendWht, cur, locale))}
            {row(
              `${t("summary.propertyTax")} (${formatCurrency(s.propertyBase, cur, locale)})`,
              formatCurrency(s.propertyTax, cur, locale),
            )}
            <div className="flex justify-between pt-2 text-base font-bold">
              <dt>{t("summary.totalTax")}</dt>
              <dd>{formatCurrency(s.totalTax, cur, locale)}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("summary.distribution")}</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="text-sm">
            {row(t("summary.distributed"), formatCurrency(s.dividendsNet, cur, locale))}
            {row(t("summary.reinvested"), formatCurrency(s.reinvested, cur, locale))}
          </dl>
          <p className="mt-4 text-xs text-[var(--color-muted-foreground)]">
            {t("summary.note")}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
