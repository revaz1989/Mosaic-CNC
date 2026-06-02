import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import {
  listOpeningBalanceEntries,
  listPostableAccounts,
} from "@/server/services/accounting.service";
import { OpeningBalancesForm } from "@/components/accounting/opening-balances-form";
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
import { ledgerTotals } from "@/lib/accounting/accounting-core";

function localizedName(value: unknown, fallback: string, locale: string): string {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    const localized = record[locale];
    if (typeof localized === "string" && localized.trim()) return localized;
  }
  return fallback;
}

export default async function OpeningBalancesPage({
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
  const [t, accounts, entries] = await Promise.all([
    getTranslations(),
    listPostableAccounts(),
    listOpeningBalanceEntries(),
  ]);
  const defaultDate = `${new Date().getUTCFullYear()}-01-01`;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">{t("accounting.openingBalancesTitle")}</h1>
        <p className="text-sm text-[var(--color-muted-foreground)]">
          {t("accounting.openingBalancesHint")}
        </p>
      </div>

      {canManage ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("accounting.postOpeningBalances")}</CardTitle>
          </CardHeader>
          <CardContent>
            <OpeningBalancesForm
              locale={locale}
              defaultDate={defaultDate}
              accounts={accounts.map((account) => ({
                id: account.id,
                code: account.code,
                name: localizedName(account.nameI18n, account.name, locale),
              }))}
            />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{t("accounting.openingBalancesExisting")}</CardTitle>
        </CardHeader>
        <CardContent>
          {entries.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("accounting.noOpeningBalances")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("accounting.date")}</TableHead>
                  <TableHead>{t("accounting.entryNumber")}</TableHead>
                  <TableHead>{t("accounting.sourceNumber")}</TableHead>
                  <TableHead>{t("accounting.memo")}</TableHead>
                  <TableHead className="text-right">{t("accounting.debit")}</TableHead>
                  <TableHead className="text-right">{t("accounting.credit")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.map((entry) => {
                  const totals = ledgerTotals(entry.lines);
                  return (
                    <TableRow key={entry.id}>
                      <TableCell className="whitespace-nowrap text-[var(--color-muted-foreground)]">
                        {formatDate(entry.date, locale)}
                      </TableCell>
                      <TableCell className="font-mono">{entry.entryNumber}</TableCell>
                      <TableCell className="font-mono text-[var(--color-muted-foreground)]">
                        {entry.sourceNumber ?? "-"}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{entry.memo ?? "-"}</div>
                        <div className="text-xs text-[var(--color-muted-foreground)]">
                          {entry.lines
                            .slice(0, 4)
                            .map((line) => line.account.code)
                            .join(" - ")}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        {formatCurrency(totals.debit, "GEL", locale)}
                      </TableCell>
                      <TableCell className="text-right">
                        {formatCurrency(totals.credit, "GEL", locale)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
