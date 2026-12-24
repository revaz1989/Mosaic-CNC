import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Search, X } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import {
  getLatestExchangeRateMap,
  listAccountingCurrencies,
  listJournalEntries,
  listJournalSourceTypes,
  listPostableAccounts,
} from "@/server/services/accounting.service";
import { JournalEntryForm } from "@/components/accounting/journal-entry-form";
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
import { ledgerTotals } from "@/lib/accounting/accounting-core";
import {
  JOURNAL_ENTRY_STATUSES,
  journalEntryFilterSchema,
  type JournalEntryFilterInput,
} from "@/lib/validation/accounting";

const controlClass =
  "h-9 rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

const pageSizeOptions = [25, 50, 100, 200] as const;

function stringParam(value: string | string[] | undefined) {
  return typeof value === "string" ? value : undefined;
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

function journalParams(filter: JournalEntryFilterInput, page?: number) {
  const params = new URLSearchParams();
  if (filter.q) params.set("q", filter.q);
  if (filter.from) params.set("from", filter.from);
  if (filter.to) params.set("to", filter.to);
  if (filter.sourceType) params.set("sourceType", filter.sourceType);
  if (filter.sourceNumber) params.set("sourceNumber", filter.sourceNumber);
  if (filter.currencyCode) params.set("currencyCode", filter.currencyCode);
  if (filter.status) params.set("status", filter.status);
  if (filter.accountId) params.set("accountId", filter.accountId);
  if (filter.side !== "any") params.set("side", filter.side);
  if (filter.amountMin !== undefined) {
    params.set("amountMin", String(filter.amountMin));
  }
  if (filter.amountMax !== undefined) {
    params.set("amountMax", String(filter.amountMax));
  }
  if (filter.pageSize !== 50) params.set("pageSize", String(filter.pageSize));
  if (page && page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/finance/journal?${query}` : "/finance/journal";
}

export default async function JournalPage({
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

  const parsedFilter = journalEntryFilterSchema.safeParse({
    q: stringParam(sp.q),
    from: stringParam(sp.from),
    to: stringParam(sp.to),
    sourceType: stringParam(sp.sourceType),
    sourceNumber: stringParam(sp.sourceNumber),
    currencyCode: stringParam(sp.currencyCode),
    status: stringParam(sp.status),
    accountId: stringParam(sp.accountId),
    side: stringParam(sp.side),
    amountMin: stringParam(sp.amountMin),
    amountMax: stringParam(sp.amountMax),
    page: stringParam(sp.page),
    pageSize: stringParam(sp.pageSize),
  });
  const filter = parsedFilter.success
    ? parsedFilter.data
    : journalEntryFilterSchema.parse({});

  const canManage = hasPermission(user.role, "ACCOUNTING_MANAGE");
  const [t, accounts, currencies, latestRates, sourceTypes, entries] =
    await Promise.all([
      getTranslations(),
      listPostableAccounts(),
      listAccountingCurrencies(),
      getLatestExchangeRateMap(),
      listJournalSourceTypes(),
      listJournalEntries(filter),
    ]);
  const today = new Date().toISOString().slice(0, 10);
  const { rows, total, page, pageSize } = entries;
  const from = rows.length === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = rows.length === 0 ? 0 : from + rows.length - 1;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const hasPrevious = page > 1;
  const hasNext = page < totalPages;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">{t("accounting.journalTitle")}</h1>
        <p className="text-sm text-[var(--color-muted-foreground)]">
          {t("accounting.journalHint")}
        </p>
      </div>

      {canManage ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("accounting.newEntry")}</CardTitle>
          </CardHeader>
          <CardContent>
            <JournalEntryForm
              locale={locale}
              today={today}
              accounts={accounts.map((account) => ({
                id: account.id,
                code: account.code,
                name: account.name,
              }))}
              currencies={currencies.map((currency) => ({
                code: currency.code,
                name: currency.name,
                symbol: currency.symbol,
                isBase: currency.isBase,
                latestRateToGel: latestRates.get(currency.code) ?? "",
              }))}
            />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{t("accounting.searchEntries")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <form
            action={`/${locale}/finance/journal`}
            method="get"
            className="grid grid-cols-1 gap-3 md:grid-cols-4 xl:grid-cols-6"
          >
            <div className="flex flex-col gap-1 md:col-span-2">
              <label
                htmlFor="journal-q"
                className="text-xs text-[var(--color-muted-foreground)]"
              >
                {t("common.search")}
              </label>
              <input
                id="journal-q"
                name="q"
                defaultValue={filter.q}
                placeholder={t("accounting.searchEntriesPlaceholder")}
                className={controlClass}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label
                htmlFor="journal-from"
                className="text-xs text-[var(--color-muted-foreground)]"
              >
                {t("finance.from")}
              </label>
              <input
                id="journal-from"
                name="from"
                type="date"
                defaultValue={filter.from}
                className={controlClass}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label
                htmlFor="journal-to"
                className="text-xs text-[var(--color-muted-foreground)]"
              >
                {t("finance.to")}
              </label>
              <input
                id="journal-to"
                name="to"
                type="date"
                defaultValue={filter.to}
                className={controlClass}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label
                htmlFor="journal-source-type"
                className="text-xs text-[var(--color-muted-foreground)]"
              >
                {t("accounting.sourceType")}
              </label>
              <select
                id="journal-source-type"
                name="sourceType"
                defaultValue={filter.sourceType}
                className={controlClass}
              >
                <option value="">{t("common.all")}</option>
                {filter.sourceType &&
                !sourceTypes.includes(filter.sourceType) ? (
                  <option value={filter.sourceType}>
                    {sourceLabel(filter.sourceType)}
                  </option>
                ) : null}
                {sourceTypes.map((sourceType) => (
                  <option key={sourceType} value={sourceType}>
                    {sourceLabel(sourceType)}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label
                htmlFor="journal-source-number"
                className="text-xs text-[var(--color-muted-foreground)]"
              >
                {t("accounting.sourceNumber")}
              </label>
              <input
                id="journal-source-number"
                name="sourceNumber"
                defaultValue={filter.sourceNumber}
                className={controlClass}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label
                htmlFor="journal-status"
                className="text-xs text-[var(--color-muted-foreground)]"
              >
                {t("accounting.status")}
              </label>
              <select
                id="journal-status"
                name="status"
                defaultValue={filter.status}
                className={controlClass}
              >
                <option value="">{t("common.all")}</option>
                {JOURNAL_ENTRY_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {t(`accounting.entryStatus.${status}`)}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label
                htmlFor="journal-currency-filter"
                className="text-xs text-[var(--color-muted-foreground)]"
              >
                {t("accounting.currency")}
              </label>
              <select
                id="journal-currency-filter"
                name="currencyCode"
                defaultValue={filter.currencyCode}
                className={controlClass}
              >
                <option value="">{t("common.all")}</option>
                {filter.currencyCode &&
                !currencies.some(
                  (currency) => currency.code === filter.currencyCode,
                ) ? (
                  <option value={filter.currencyCode}>
                    {filter.currencyCode}
                  </option>
                ) : null}
                {currencies.map((currency) => (
                  <option key={currency.code} value={currency.code}>
                    {currency.code}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1 md:col-span-2">
              <label
                htmlFor="journal-account"
                className="text-xs text-[var(--color-muted-foreground)]"
              >
                {t("accounting.account")}
              </label>
              <select
                id="journal-account"
                name="accountId"
                defaultValue={filter.accountId}
                className={controlClass}
              >
                <option value="">{t("common.all")}</option>
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.code} -{" "}
                    {localizedName(account.nameI18n, account.name, locale)}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label
                htmlFor="journal-side"
                className="text-xs text-[var(--color-muted-foreground)]"
              >
                {t("accounting.side")}
              </label>
              <select
                id="journal-side"
                name="side"
                defaultValue={filter.side}
                className={controlClass}
              >
                <option value="any">{t("accounting.sideAny")}</option>
                <option value="debit">{t("accounting.debitOnly")}</option>
                <option value="credit">{t("accounting.creditOnly")}</option>
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label
                htmlFor="journal-amount-min"
                className="text-xs text-[var(--color-muted-foreground)]"
              >
                {t("accounting.amountMin")}
              </label>
              <input
                id="journal-amount-min"
                name="amountMin"
                type="number"
                min="0"
                step="0.01"
                defaultValue={filter.amountMin}
                className={controlClass}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label
                htmlFor="journal-amount-max"
                className="text-xs text-[var(--color-muted-foreground)]"
              >
                {t("accounting.amountMax")}
              </label>
              <input
                id="journal-amount-max"
                name="amountMax"
                type="number"
                min="0"
                step="0.01"
                defaultValue={filter.amountMax}
                className={controlClass}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label
                htmlFor="journal-page-size"
                className="text-xs text-[var(--color-muted-foreground)]"
              >
                {t("accounting.pageSize")}
              </label>
              <select
                id="journal-page-size"
                name="pageSize"
                defaultValue={filter.pageSize}
                className={controlClass}
              >
                {pageSizeOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end gap-2">
              <Button type="submit" variant="outline" size="sm">
                <Search className="size-4" />
                {t("finance.apply")}
              </Button>
              <Button asChild type="button" variant="ghost" size="sm">
                <a href={`/${locale}/finance/journal`}>
                  <X className="size-4" />
                  {t("common.clear")}
                </a>
              </Button>
            </div>
          </form>

          <div className="overflow-x-auto">
            {rows.length === 0 ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {t("accounting.noEntries")}
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("accounting.date")}</TableHead>
                    <TableHead>{t("accounting.entryNumber")}</TableHead>
                    <TableHead>{t("accounting.sourceType")}</TableHead>
                    <TableHead>{t("accounting.sourceNumber")}</TableHead>
                    <TableHead>{t("accounting.memo")}</TableHead>
                    <TableHead>{t("accounting.currency")}</TableHead>
                    <TableHead className="text-right">
                      {t("accounting.exchangeRate")}
                    </TableHead>
                    <TableHead>{t("accounting.status")}</TableHead>
                    <TableHead className="text-right">
                      {t("accounting.debit")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("accounting.credit")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((entry) => {
                    const totals = ledgerTotals(entry.lines);
                    return (
                      <TableRow key={entry.id}>
                        <TableCell className="whitespace-nowrap text-[var(--color-muted-foreground)]">
                          {formatDate(entry.date, locale)}
                        </TableCell>
                        <TableCell className="font-mono">
                          {entry.entryNumber}
                        </TableCell>
                        <TableCell>{sourceLabel(entry.sourceType)}</TableCell>
                        <TableCell className="font-mono text-[var(--color-muted-foreground)]">
                          {entry.sourceNumber ?? "-"}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium">{entry.memo ?? "-"}</div>
                          <div className="text-xs text-[var(--color-muted-foreground)]">
                            {entry.lines
                              .slice(0, 3)
                              .map((line) => line.account.code)
                              .join(" / ")}
                          </div>
                        </TableCell>
                        <TableCell className="font-mono">
                          {entry.currencyCode}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {entry.exchangeRate.toString()}
                        </TableCell>
                        <TableCell>
                          {t(`accounting.entryStatus.${entry.status}`)}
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
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <span className="text-[var(--color-muted-foreground)]">
              {t("accounting.showingEntries", { from, to, total })}
            </span>
            <div className="flex gap-2">
              {hasPrevious ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={journalParams(filter, page - 1)}>
                    {t("common.previous")}
                  </Link>
                </Button>
              ) : (
                <Button variant="outline" size="sm" disabled>
                  {t("common.previous")}
                </Button>
              )}
              {hasNext ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={journalParams(filter, page + 1)}>
                    {t("common.next")}
                  </Link>
                </Button>
              ) : (
                <Button variant="outline" size="sm" disabled>
                  {t("common.next")}
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
