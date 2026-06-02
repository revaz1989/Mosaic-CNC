import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { listAccountingAccountsWithBalances } from "@/server/services/accounting.service";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency } from "@/lib/format";

function localizedName(value: unknown, fallback: string, locale: string): string {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    const localized = record[locale];
    if (typeof localized === "string" && localized.trim()) return localized;
  }
  return fallback;
}

export default async function AccountsPage({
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
  const [t, accounts] = await Promise.all([
    getTranslations(),
    listAccountingAccountsWithBalances(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">{t("accounting.accountsTitle")}</h1>
        <p className="text-sm text-[var(--color-muted-foreground)]">
          {t("accounting.accountsHint")}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("accounting.chartOfAccounts")}</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("accounting.code")}</TableHead>
                <TableHead>{t("accounting.name")}</TableHead>
                <TableHead>{t("accounting.type")}</TableHead>
                <TableHead>{t("accounting.normalBalance")}</TableHead>
                <TableHead className="text-right">{t("accounting.debit")}</TableHead>
                <TableHead className="text-right">{t("accounting.credit")}</TableHead>
                <TableHead className="text-right">{t("accounting.balance")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {accounts.map((account) => (
                <TableRow key={account.id}>
                  <TableCell className="font-mono">{account.code}</TableCell>
                  <TableCell>
                    {localizedName(account.nameI18n, account.name, locale)}
                    {!account.isActive ? (
                      <span className="ml-2 text-xs text-[var(--color-muted-foreground)]">
                        {t("settings.inactive")}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell>{t(`accounting.accountType.${account.type}`)}</TableCell>
                  <TableCell>{t(`accounting.normal.${account.normalBalance}`)}</TableCell>
                  <TableCell className="text-right">
                    {formatCurrency(account.debit, "GEL", locale)}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatCurrency(account.credit, "GEL", locale)}
                  </TableCell>
                  <TableCell className="text-right font-medium">
                    {formatCurrency(account.balance, "GEL", locale)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
