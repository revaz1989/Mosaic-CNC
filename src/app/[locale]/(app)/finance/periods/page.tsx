import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { listAccountingPeriods } from "@/server/services/accounting.service";
import { PeriodActionButton } from "@/components/accounting/period-actions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime } from "@/lib/format";

export default async function PeriodsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "ACCOUNTING_VIEW")) {
    redirect(`/${locale}/dashboard`);
  }
  const canClose = hasPermission(user.role, "PERIOD_CLOSE");
  const [t, periods] = await Promise.all([getTranslations(), listAccountingPeriods()]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">{t("accounting.periodsTitle")}</h1>
        <p className="text-sm text-[var(--color-muted-foreground)]">
          {t("accounting.periodsHint")}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("accounting.periods")}</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("accounting.period")}</TableHead>
                <TableHead>{t("accounting.status")}</TableHead>
                <TableHead>{t("accounting.closedAt")}</TableHead>
                {canClose ? <TableHead>{t("common.actions")}</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {periods.map((period) => (
                <TableRow key={period.id}>
                  <TableCell className="font-mono">{period.period}</TableCell>
                  <TableCell>{t(`accounting.periodStatus.${period.status}`)}</TableCell>
                  <TableCell className="text-[var(--color-muted-foreground)]">
                    {period.closedAt ? formatDateTime(period.closedAt, locale) : "—"}
                  </TableCell>
                  {canClose ? (
                    <TableCell>
                      <PeriodActionButton
                        locale={locale}
                        period={period.period}
                        status={period.status}
                        closeLabel={t("accounting.closePeriod")}
                        reopenLabel={t("accounting.reopenPeriod")}
                      />
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
