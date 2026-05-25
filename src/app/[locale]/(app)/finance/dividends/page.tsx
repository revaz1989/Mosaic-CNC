import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { listDividends } from "@/server/services/tax.service";
import { getTaxSettings } from "@/server/services/settings.service";
import { DividendPlanner } from "@/components/finance/dividend-forms";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency, formatDate } from "@/lib/format";

export default async function DividendsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "TAX_VIEW")) {
    redirect(`/${locale}/dashboard`);
  }
  const canRecord = hasPermission(user.role, "DIVIDENDS_MANAGE");

  const [t, settings, dividends] = await Promise.all([
    getTranslations(),
    getTaxSettings(),
    listDividends(),
  ]);
  const cur = settings.currency;
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/finance">
            <ArrowLeft className="size-4" />
            {t("common.back")}
          </Link>
        </Button>
        <h1 className="text-2xl font-bold">{t("dividend.title")}</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("dividend.planner")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm text-[var(--color-muted-foreground)]">
            {t("dividend.plannerHint")}
          </p>
          <DividendPlanner
            locale={locale}
            today={today}
            currency={cur}
            citRate={settings.citRate}
            grossUpDivisor={settings.citGrossUpDivisor}
            dividendWhtRate={settings.dividendWhtRate}
            canRecord={canRecord}
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6">
          {dividends.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("dividend.noDividends")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("finance.date")}</TableHead>
                  <TableHead>{t("finance.docNumber")}</TableHead>
                  <TableHead>{t("dividend.recipient")}</TableHead>
                  <TableHead className="text-right">{t("dividend.amount")}</TableHead>
                  <TableHead className="text-right">{t("dividend.profitTax")}</TableHead>
                  <TableHead className="text-right">{t("dividend.withholdingTax")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dividends.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="whitespace-nowrap text-[var(--color-muted-foreground)]">
                      {formatDate(d.date, locale)}
                    </TableCell>
                    <TableCell className="font-mono">{d.docNumber}</TableCell>
                    <TableCell>
                      {t(`recipientType.${d.recipientType}`)}
                      {d.recipientName ? ` · ${d.recipientName}` : ""}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatCurrency(d.netDividend.toString(), cur, locale)}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatCurrency(d.citAmount.toString(), cur, locale)}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatCurrency(d.withholdingAmount.toString(), cur, locale)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
