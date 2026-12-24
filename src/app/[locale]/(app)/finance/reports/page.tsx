import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Download } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import {
  getAccountCard,
  getChessStatement,
  getGeneralLedger,
  getJournalOrderSummary,
  getTrialBalance,
  listPostableAccounts,
} from "@/server/services/accounting.service";
import {
  buildCustomReportHref,
  listCustomReports,
  parseReportSections,
  serializeReportSections,
} from "@/server/services/custom-report.service";
import { ACCOUNTING_REPORT_SECTIONS } from "@/lib/validation/accounting";
import { CustomReportForms } from "@/components/accounting/custom-report-forms";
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

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const controlClass =
  "h-9 rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

function safeDate(value: unknown): string | undefined {
  return typeof value === "string" && ISO_DATE.test(value) ? value : undefined;
}

function safeId(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function stringParam(
  value: string | string[] | undefined,
): string | string[] | undefined {
  return typeof value === "string" || Array.isArray(value) ? value : undefined;
}

function localizedName(
  value: unknown,
  fallback: string,
  locale: string,
): string {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    const localized = record[locale];
    if (typeof localized === "string" && localized.trim()) return localized;
  }
  return fallback;
}

function sourceLabel(value: string): string {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatForeignAmount(
  value: { toString(): string } | string | null | undefined,
  currencyCode: string,
  locale: string,
): string {
  if (!value || Number(value.toString()) === 0) return "-";
  return formatCurrency(value.toString(), currencyCode, locale);
}

export default async function AccountingReportsPage({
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
  if (!user || !hasPermission(user.role, "ACCOUNTING_VIEW")) {
    redirect(`/${locale}/dashboard`);
  }
  const fromStr = safeDate(sp.from);
  const toStr = safeDate(sp.to);
  const sections = parseReportSections(stringParam(sp.sections));
  const sectionSet = new Set(sections);
  const filters = {
    from: fromStr ? new Date(fromStr) : undefined,
    to: toStr ? new Date(`${toStr}T23:59:59.999Z`) : undefined,
  };
  const [t, accounts, customReports] = await Promise.all([
    getTranslations(),
    listPostableAccounts(),
    listCustomReports(user.id),
  ]);
  const selectedAccountId =
    safeId(sp.accountId) &&
    accounts.some((account) => account.id === sp.accountId)
      ? String(sp.accountId)
      : accounts[0]?.id;
  const [trialBalance, generalLedger, accountCard, journalOrders, chess] =
    await Promise.all([
      getTrialBalance(filters),
      getGeneralLedger(filters),
      getAccountCard(selectedAccountId, filters),
      getJournalOrderSummary(filters),
      getChessStatement(filters),
    ]);
  const exportParams = new URLSearchParams();
  if (fromStr) exportParams.set("from", fromStr);
  if (toStr) exportParams.set("to", toStr);
  exportParams.set("sections", serializeReportSections(sections));
  exportParams.set("locale", locale);
  const exportHref = `/api/v1/export/accounting?${exportParams.toString()}`;
  const sectionOptions = ACCOUNTING_REPORT_SECTIONS.map((section) => ({
    key: section,
    label: t(`accounting.reportSection.${section}`),
  }));
  const reportAccountOptions = accounts.map((account) => ({
    id: account.id,
    label: `${account.code} - ${localizedName(account.nameI18n, account.name, locale)}`,
  }));
  const customReportItems = customReports.map((report) => {
    const reportSections = parseReportSections(report.sections);
    const from = report.fromDate?.toISOString().slice(0, 10);
    const to = report.toDate?.toISOString().slice(0, 10);
    const rangeLabel =
      from || to
        ? `${from ?? t("accounting.start")} - ${to ?? t("accounting.end")}`
        : t("accounting.allPeriods");
    return {
      id: report.id,
      name: report.name,
      description: report.description,
      href: buildCustomReportHref({
        fromDate: report.fromDate,
        toDate: report.toDate,
        accountId: report.accountId,
        sections: reportSections,
      }),
      rangeLabel,
      accountLabel: report.account
        ? `${report.account.code} - ${localizedName(report.account.nameI18n, report.account.name, locale)}`
        : t("accounting.firstAvailableAccount"),
      sectionLabels: reportSections.map((section) =>
        t(`accounting.reportSection.${section}`),
      ),
      ownerLabel: report.createdBy.name || report.createdBy.email,
      isShared: report.isShared,
      canDelete: report.createdById === user.id,
    };
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t("accounting.reportsTitle")}</h1>
          <p className="text-sm text-[var(--color-muted-foreground)]">
            {t("accounting.reportsHint")}
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <a href={exportHref}>
            <Download className="size-4" />
            {t("accounting.exportWorkbook")}
          </a>
        </Button>
      </div>

      <form
        action={`/${locale}/finance/reports`}
        method="get"
        className="flex flex-wrap items-end gap-3 [&>div]:max-w-full [&_select]:max-w-full"
      >
        <div className="flex flex-col gap-1">
          <label
            htmlFor="from"
            className="text-xs text-[var(--color-muted-foreground)]"
          >
            {t("finance.from")}
          </label>
          <input
            id="from"
            name="from"
            type="date"
            defaultValue={fromStr}
            className={controlClass}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label
            htmlFor="to"
            className="text-xs text-[var(--color-muted-foreground)]"
          >
            {t("finance.to")}
          </label>
          <input
            id="to"
            name="to"
            type="date"
            defaultValue={toStr}
            className={controlClass}
          />
        </div>
        <div className="flex min-w-64 flex-col gap-1">
          <label
            htmlFor="accountId"
            className="text-xs text-[var(--color-muted-foreground)]"
          >
            {t("accounting.accountCard")}
          </label>
          <select
            id="accountId"
            name="accountId"
            defaultValue={selectedAccountId}
            className={controlClass}
          >
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.code} -{" "}
                {localizedName(account.nameI18n, account.name, locale)}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" variant="outline" size="sm">
          {t("finance.apply")}
        </Button>
        <fieldset className="flex basis-full flex-wrap gap-3 pt-1">
          <legend className="sr-only">{t("accounting.reportSections")}</legend>
          {sectionOptions.map((section) => (
            <label
              key={section.key}
              className="flex items-center gap-2 text-sm"
            >
              <input
                type="checkbox"
                name="sections"
                value={section.key}
                defaultChecked={sectionSet.has(section.key)}
                className="size-4"
              />
              {section.label}
            </label>
          ))}
        </fieldset>
      </form>

      <Card>
        <CardHeader>
          <CardTitle>{t("accounting.customReportForms")}</CardTitle>
        </CardHeader>
        <CardContent>
          <CustomReportForms
            locale={locale}
            accounts={reportAccountOptions}
            sections={sectionOptions}
            current={{
              from: fromStr,
              to: toStr,
              accountId: selectedAccountId,
              sections,
            }}
            reports={customReportItems}
          />
        </CardContent>
      </Card>

      {sectionSet.has("trialBalance") ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("accounting.trialBalance")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("accounting.code")}</TableHead>
                    <TableHead>{t("accounting.name")}</TableHead>
                    <TableHead className="text-right">
                      {t("accounting.debit")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("accounting.credit")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("accounting.balance")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {trialBalance.rows.map(
                    ({ account, debit, credit, balance }) => (
                      <TableRow key={account.id}>
                        <TableCell className="font-mono">
                          {account.code}
                        </TableCell>
                        <TableCell>
                          {localizedName(
                            account.nameI18n,
                            account.name,
                            locale,
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(debit, "GEL", locale)}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(credit, "GEL", locale)}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {formatCurrency(balance, "GEL", locale)}
                        </TableCell>
                      </TableRow>
                    ),
                  )}
                  <TableRow className="font-semibold">
                    <TableCell colSpan={2}>{t("accounting.totals")}</TableCell>
                    <TableCell className="text-right">
                      {formatCurrency(trialBalance.totals.debit, "GEL", locale)}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatCurrency(
                        trialBalance.totals.credit,
                        "GEL",
                        locale,
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatCurrency(
                        trialBalance.totals.difference,
                        "GEL",
                        locale,
                      )}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {sectionSet.has("accountCard") && accountCard ? (
        <Card>
          <CardHeader>
            <CardTitle>
              {t("accounting.accountCard")} - {accountCard.account.code}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="mb-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
              <div>
                <p className="text-[var(--color-muted-foreground)]">
                  {t("accounting.openingBalance")}
                </p>
                <p className="font-semibold">
                  {formatCurrency(accountCard.openingBalance, "GEL", locale)}
                </p>
              </div>
              <div>
                <p className="text-[var(--color-muted-foreground)]">
                  {t("accounting.periodTurnover")}
                </p>
                <p className="font-semibold">
                  {formatCurrency(accountCard.totals.debit, "GEL", locale)} /{" "}
                  {formatCurrency(accountCard.totals.credit, "GEL", locale)}
                </p>
              </div>
              <div>
                <p className="text-[var(--color-muted-foreground)]">
                  {t("accounting.closingBalance")}
                </p>
                <p className="font-semibold">
                  {formatCurrency(accountCard.closingBalance, "GEL", locale)}
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("accounting.date")}</TableHead>
                    <TableHead>{t("accounting.entryNumber")}</TableHead>
                    <TableHead>{t("accounting.sourceNumber")}</TableHead>
                    <TableHead>{t("accounting.memo")}</TableHead>
                    <TableHead>{t("accounting.currency")}</TableHead>
                    <TableHead className="text-right">
                      {t("accounting.exchangeRate")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("accounting.foreignDebit")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("accounting.foreignCredit")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("accounting.baseDebit")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("accounting.baseCredit")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("accounting.runningBalance")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {accountCard.rows.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={11}
                        className="text-[var(--color-muted-foreground)]"
                      >
                        {t("accounting.noReportRows")}
                      </TableCell>
                    </TableRow>
                  ) : (
                    accountCard.rows.map((line) => (
                      <TableRow key={line.id}>
                        <TableCell className="whitespace-nowrap">
                          {formatDate(line.entry.date, locale)}
                        </TableCell>
                        <TableCell className="font-mono">
                          {line.entry.entryNumber}
                        </TableCell>
                        <TableCell className="font-mono text-[var(--color-muted-foreground)]">
                          {line.entry.sourceNumber ?? "-"}
                        </TableCell>
                        <TableCell>
                          {line.entry.memo ?? line.description ?? "-"}
                        </TableCell>
                        <TableCell className="font-mono">
                          {line.currencyCode}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {line.exchangeRate.toString()}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatForeignAmount(
                            line.foreignDebit,
                            line.currencyCode,
                            locale,
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatForeignAmount(
                            line.foreignCredit,
                            line.currencyCode,
                            locale,
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(line.debit.toString(), "GEL", locale)}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(
                            line.credit.toString(),
                            "GEL",
                            locale,
                          )}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {formatCurrency(line.runningBalance, "GEL", locale)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {sectionSet.has("generalLedger") ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("accounting.generalLedger")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("accounting.date")}</TableHead>
                    <TableHead>{t("accounting.entryNumber")}</TableHead>
                    <TableHead>{t("accounting.sourceNumber")}</TableHead>
                    <TableHead>{t("accounting.account")}</TableHead>
                    <TableHead>{t("accounting.description")}</TableHead>
                    <TableHead>{t("accounting.currency")}</TableHead>
                    <TableHead className="text-right">
                      {t("accounting.exchangeRate")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("accounting.foreignDebit")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("accounting.foreignCredit")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("accounting.baseDebit")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("accounting.baseCredit")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {generalLedger.rows.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={11}
                        className="text-[var(--color-muted-foreground)]"
                      >
                        {t("accounting.noReportRows")}
                      </TableCell>
                    </TableRow>
                  ) : (
                    generalLedger.rows.map((line) => (
                      <TableRow key={line.id}>
                        <TableCell className="whitespace-nowrap">
                          {formatDate(line.entry.date, locale)}
                        </TableCell>
                        <TableCell className="font-mono">
                          {line.entry.entryNumber}
                        </TableCell>
                        <TableCell className="font-mono text-[var(--color-muted-foreground)]">
                          {line.entry.sourceNumber ?? "-"}
                        </TableCell>
                        <TableCell>
                          <span className="font-mono">{line.account.code}</span>{" "}
                          {localizedName(
                            line.account.nameI18n,
                            line.account.name,
                            locale,
                          )}
                        </TableCell>
                        <TableCell>
                          {line.description ?? line.entry.memo ?? "-"}
                        </TableCell>
                        <TableCell className="font-mono">
                          {line.currencyCode}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {line.exchangeRate.toString()}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatForeignAmount(
                            line.foreignDebit,
                            line.currencyCode,
                            locale,
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatForeignAmount(
                            line.foreignCredit,
                            line.currencyCode,
                            locale,
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(line.debit.toString(), "GEL", locale)}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(
                            line.credit.toString(),
                            "GEL",
                            locale,
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                  <TableRow className="font-semibold">
                    <TableCell colSpan={9}>{t("accounting.totals")}</TableCell>
                    <TableCell className="text-right">
                      {formatCurrency(
                        generalLedger.totals.debit,
                        "GEL",
                        locale,
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatCurrency(
                        generalLedger.totals.credit,
                        "GEL",
                        locale,
                      )}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {sectionSet.has("journalOrders") ? (
          <Card>
            <CardHeader>
              <CardTitle>{t("accounting.journalOrderSummary")}</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("accounting.sourceType")}</TableHead>
                    <TableHead className="text-right">
                      {t("accounting.entries")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("accounting.debit")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("accounting.credit")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {journalOrders.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        className="text-[var(--color-muted-foreground)]"
                      >
                        {t("accounting.noReportRows")}
                      </TableCell>
                    </TableRow>
                  ) : (
                    journalOrders.map((row) => (
                      <TableRow key={row.sourceType}>
                        <TableCell>{sourceLabel(row.sourceType)}</TableCell>
                        <TableCell className="text-right">
                          {row.entryCount}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(row.debit, "GEL", locale)}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(row.credit, "GEL", locale)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        ) : null}

        {sectionSet.has("chess") ? (
          <Card>
            <CardHeader>
              <CardTitle>{t("accounting.chessStatement")}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("accounting.debitAccount")}</TableHead>
                      {chess.creditAccounts.map((account) => (
                        <TableHead
                          key={account.code}
                          className="min-w-32 text-right"
                        >
                          {account.code}
                        </TableHead>
                      ))}
                      <TableHead className="text-right">
                        {t("accounting.totals")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {chess.rows.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={chess.creditAccounts.length + 2}
                          className="text-[var(--color-muted-foreground)]"
                        >
                          {t("accounting.noReportRows")}
                        </TableCell>
                      </TableRow>
                    ) : (
                      chess.rows.map((row) => (
                        <TableRow key={row.debitAccount.code}>
                          <TableCell>
                            <span className="font-mono">
                              {row.debitAccount.code}
                            </span>{" "}
                            {localizedName(
                              row.debitAccount.nameI18n,
                              row.debitAccount.name,
                              locale,
                            )}
                          </TableCell>
                          {row.cells.map((cell) => (
                            <TableCell
                              key={cell.creditAccountCode}
                              className="text-right"
                            >
                              {Number(cell.amount) === 0
                                ? "-"
                                : formatCurrency(cell.amount, "GEL", locale)}
                            </TableCell>
                          ))}
                          <TableCell className="text-right font-semibold">
                            {formatCurrency(row.total, "GEL", locale)}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
              <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                {t("accounting.chessHint")}
              </p>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
