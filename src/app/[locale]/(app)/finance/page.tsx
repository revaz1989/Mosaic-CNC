import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Download } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import {
  getProfitAndLoss,
  getVatThresholdStatus,
} from "@/server/services/finance.service";
import { getTaxSettings } from "@/server/services/settings.service";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";

const controlClass =
  "h-9 rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function safeDate(value: unknown, fallback: string): string {
  return typeof value === "string" && ISO_DATE.test(value) ? value : fallback;
}

export default async function FinanceOverviewPage({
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
  if (!user || !hasPermission(user.role, "FINANCE_VIEW")) {
    redirect(`/${locale}/dashboard`);
  }

  const year = new Date().getUTCFullYear();
  const fromStr = safeDate(sp.from, `${year}-01-01`);
  const toStr = safeDate(sp.to, `${year}-12-31`);

  const [t, settings, pl, threshold] = await Promise.all([
    getTranslations(),
    getTaxSettings(),
    getProfitAndLoss({
      from: new Date(fromStr),
      to: new Date(`${toStr}T23:59:59.999Z`),
    }),
    getVatThresholdStatus(),
  ]);
  const cur = settings.currency;
  const canManage = hasPermission(user.role, "FINANCE_MANAGE");
  const canViewTax = hasPermission(user.role, "TAX_VIEW");
  const exportHref = `/api/v1/export/finance?from=${encodeURIComponent(fromStr)}&to=${encodeURIComponent(toStr)}`;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("finance.overview")}</h1>
        <div className="flex flex-wrap gap-2">
          {canManage ? (
            <>
              <Button asChild variant="outline" size="sm">
                <Link href="/finance/revenue">{t("finance.recordRevenue")}</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/finance/expenses">{t("finance.recordExpense")}</Link>
              </Button>
            </>
          ) : null}
          {canViewTax ? (
            <>
              <Button asChild variant="outline" size="sm">
                <a href={exportHref} aria-label={`${t("common.export")} Excel`}>
                  <Download className="size-4" />
                  {t("common.export")}
                </a>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/finance/taxes">{t("tax.vatReturns")}</Link>
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {threshold.status !== "ok" ? (
        <div
          className={`rounded-md border px-4 py-3 text-sm ${
            threshold.status === "over"
              ? "border-[var(--color-primary)]"
              : "border-[var(--color-destructive)]"
          }`}
        >
          <span className="font-medium">
            {threshold.status === "over"
              ? t("tax.thresholdRegistered")
              : t("tax.thresholdNear")}
          </span>{" "}
          <span className="text-[var(--color-muted-foreground)]">
            {t("tax.turnover12m")}: {formatCurrency(threshold.turnover, cur, locale)} /{" "}
            {formatCurrency(String(threshold.threshold), cur, locale)} ({threshold.percent}%)
          </span>
        </div>
      ) : null}

      <form className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="from" className="text-xs text-[var(--color-muted-foreground)]">
            {t("finance.from")}
          </label>
          <input id="from" name="from" type="date" defaultValue={fromStr} className={controlClass} />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="to" className="text-xs text-[var(--color-muted-foreground)]">
            {t("finance.to")}
          </label>
          <input id="to" name="to" type="date" defaultValue={toStr} className={controlClass} />
        </div>
        <Button type="submit" variant="outline" size="sm">
          {t("finance.apply")}
        </Button>
      </form>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-[var(--color-muted-foreground)]">
              {t("finance.revenueNet")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{formatCurrency(pl.revenueNet, cur, locale)}</p>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {pl.revenueCount} · {t("finance.vat")} {formatCurrency(pl.outputVat, cur, locale)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-[var(--color-muted-foreground)]">
              {t("finance.expenseNet")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{formatCurrency(pl.expenseNetBusiness, cur, locale)}</p>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {pl.expenseCount} · {t("finance.vat")} {formatCurrency(pl.inputVat, cur, locale)}
            </p>
          </CardContent>
        </Card>
        <Card className="border-[var(--color-primary)]">
          <CardHeader>
            <CardTitle className="text-sm font-medium text-[var(--color-muted-foreground)]">
              {t("finance.grossProfit")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-[var(--color-primary)]">
              {formatCurrency(pl.grossProfit, cur, locale)}
            </p>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {t("finance.margin")}: {pl.marginPercent}%
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("finance.breakdown")}</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-1 gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
            <div className="flex justify-between border-b border-[var(--color-border)] py-1">
              <dt className="text-[var(--color-muted-foreground)]">{t("finance.revenueGross")}</dt>
              <dd>{formatCurrency(pl.revenueGross, cur, locale)}</dd>
            </div>
            <div className="flex justify-between border-b border-[var(--color-border)] py-1">
              <dt className="text-[var(--color-muted-foreground)]">{t("finance.expenseTotal")}</dt>
              <dd>{formatCurrency(pl.expenseNetTotal, cur, locale)}</dd>
            </div>
            <div className="flex justify-between border-b border-[var(--color-border)] py-1">
              <dt className="text-[var(--color-muted-foreground)]">{t("finance.outputVat")}</dt>
              <dd>{formatCurrency(pl.outputVat, cur, locale)}</dd>
            </div>
            <div className="flex justify-between border-b border-[var(--color-border)] py-1">
              <dt className="text-[var(--color-muted-foreground)]">{t("finance.inputVat")}</dt>
              <dd>{formatCurrency(pl.inputVat, cur, locale)}</dd>
            </div>
            {Number(pl.expenseNetNonBusiness) > 0 ? (
              <div className="flex justify-between border-b border-[var(--color-border)] py-1 sm:col-span-2">
                <dt className="text-[var(--color-destructive)]">{t("finance.nonBusiness")}</dt>
                <dd className="text-[var(--color-destructive)]">
                  {formatCurrency(pl.expenseNetNonBusiness, cur, locale)}
                </dd>
              </div>
            ) : null}
          </dl>
          <p className="mt-4 text-xs text-[var(--color-muted-foreground)]">{t("finance.profitNote")}</p>
        </CardContent>
      </Card>
    </div>
  );
}
