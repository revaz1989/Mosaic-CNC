import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import {
  getLatestExchangeRateMap,
  listAccountingCurrencies,
  listExchangeRates,
} from "@/server/services/accounting.service";
import {
  ExchangeRateForm,
  ExchangeRateImportExportPanel,
} from "@/components/accounting/exchange-rate-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate } from "@/lib/format";

export default async function ExchangeRatesPage({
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
  const canManage = hasPermission(user.role, "ACCOUNTING_MANAGE");
  const [t, currencies, latestRates, rates] = await Promise.all([
    getTranslations(),
    listAccountingCurrencies(),
    getLatestExchangeRateMap(),
    listExchangeRates(),
  ]);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">{t("accounting.exchangeRatesTitle")}</h1>
        <p className="text-sm text-[var(--color-muted-foreground)]">
          {t("accounting.exchangeRatesHint")}
        </p>
      </div>

      {canManage ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("accounting.exchangeRates")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ExchangeRateForm
              locale={locale}
              today={today}
              currencies={currencies.map((currency) => ({
                code: currency.code,
                name: currency.name,
                isBase: currency.isBase,
                latestRateToGel: latestRates.get(currency.code) ?? "",
              }))}
            />
            <div className="mt-6 border-t border-[var(--color-border)] pt-6">
              <ExchangeRateImportExportPanel locale={locale} />
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{t("accounting.recentExchangeRates")}</CardTitle>
        </CardHeader>
        <CardContent>
          {rates.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("accounting.noExchangeRates")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("accounting.validOn")}</TableHead>
                  <TableHead>{t("accounting.currency")}</TableHead>
                  <TableHead className="text-right">{t("accounting.rateToGel")}</TableHead>
                  <TableHead>{t("accounting.source")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rates.map((rate) => (
                  <TableRow key={rate.id}>
                    <TableCell className="whitespace-nowrap">
                      {formatDate(rate.validOn, locale)}
                    </TableCell>
                    <TableCell>
                      <span className="font-mono">{rate.currencyCode}</span>{" "}
                      <span className="text-[var(--color-muted-foreground)]">
                        {rate.currency.name}
                      </span>
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {rate.rateToGel.toString()}
                    </TableCell>
                    <TableCell>{rate.source ?? "-"}</TableCell>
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
