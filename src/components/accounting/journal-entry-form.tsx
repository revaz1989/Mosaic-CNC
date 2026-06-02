"use client";

import { useActionState, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import {
  createManualJournalEntryAction,
  type AccountingFormState,
} from "@/server/actions/accounting";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const selectClass =
  "h-10 rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

export interface AccountOption {
  id: string;
  code: string;
  name: string;
}

export interface CurrencyOption {
  code: string;
  name: string;
  symbol?: string | null;
  isBase: boolean;
  latestRateToGel?: string;
}

export function JournalEntryForm({
  locale,
  today,
  accounts,
  currencies,
}: {
  locale: string;
  today: string;
  accounts: AccountOption[];
  currencies: CurrencyOption[];
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<AccountingFormState, FormData>(
    createManualJournalEntryAction,
    {},
  );
  const values = state.values;
  const initialCurrency = values?.currencyCode ?? "GEL";
  const rateByCurrency = useMemo(
    () => new Map(currencies.map((currency) => [
      currency.code,
      currency.isBase ? "1" : (currency.latestRateToGel || ""),
    ])),
    [currencies],
  );
  const [currencyCode, setCurrencyCode] = useState(initialCurrency);
  const [exchangeRate, setExchangeRate] = useState(
    values?.exchangeRate ?? rateByCurrency.get(initialCurrency) ?? "1",
  );
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-5">
        <div className="flex flex-col gap-2">
          <Label htmlFor="journal-date">{t("accounting.date")}</Label>
          <Input
            id="journal-date"
            name="date"
            type="date"
            defaultValue={values?.date ?? today}
            required
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="journal-source">{t("accounting.sourceNumber")}</Label>
          <Input
            id="journal-source"
            name="sourceNumber"
            maxLength={100}
            defaultValue={values?.sourceNumber ?? ""}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="journal-memo">{t("accounting.memo")}</Label>
          <Input
            id="journal-memo"
            name="memo"
            maxLength={500}
            defaultValue={values?.memo ?? ""}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="journal-currency">{t("accounting.currency")}</Label>
          <select
            id="journal-currency"
            name="currencyCode"
            className={selectClass}
            value={currencyCode}
            onChange={(event) => {
              const next = event.target.value;
              setCurrencyCode(next);
              setExchangeRate(rateByCurrency.get(next) || "");
            }}
          >
            {currencies.map((currency) => (
              <option key={currency.code} value={currency.code}>
                {currency.code} - {currency.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="journal-exchange-rate">{t("accounting.exchangeRate")}</Label>
          <Input
            id="journal-exchange-rate"
            name="exchangeRate"
            type="number"
            min="0.000001"
            step="0.000001"
            value={exchangeRate}
            readOnly={currencyCode === "GEL"}
            onChange={(event) => setExchangeRate(event.target.value)}
            required
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-[var(--color-border)]">
              <th className="px-2 py-2 text-left text-xs font-semibold uppercase text-[var(--color-muted-foreground)]">
                {t("accounting.account")}
              </th>
              <th className="px-2 py-2 text-left text-xs font-semibold uppercase text-[var(--color-muted-foreground)]">
                {t("accounting.description")}
              </th>
              <th className="w-32 px-2 py-2 text-right text-xs font-semibold uppercase text-[var(--color-muted-foreground)]">
                {t("accounting.debit")}
              </th>
              <th className="w-32 px-2 py-2 text-right text-xs font-semibold uppercase text-[var(--color-muted-foreground)]">
                {t("accounting.credit")}
              </th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 6 }, (_, index) => (
              <tr key={index} className="border-b border-[var(--color-border)]">
                <td className="px-2 py-2">
                  <select
                    key={`${index}-${values?.lines[index]?.accountId ?? "empty"}`}
                    name={`lineAccountId_${index}`}
                    className={`${selectClass} w-full`}
                    defaultValue={values?.lines[index]?.accountId ?? ""}
                  >
                    <option value="">—</option>
                    {accounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.code} · {account.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-2 py-2">
                  <Input
                    name={`lineDescription_${index}`}
                    maxLength={300}
                    defaultValue={values?.lines[index]?.description ?? ""}
                  />
                </td>
                <td className="px-2 py-2">
                  <Input
                    name={`lineDebit_${index}`}
                    type="number"
                    min="0"
                    step="0.01"
                    className="text-right"
                    defaultValue={values?.lines[index]?.debit ?? ""}
                  />
                </td>
                <td className="px-2 py-2">
                  <Input
                    name={`lineCredit_${index}`}
                    type="number"
                    min="0"
                    step="0.01"
                    className="text-right"
                    defaultValue={values?.lines[index]?.credit ?? ""}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {state.error ? (
        <p className="text-sm text-[var(--color-destructive)]" role="alert">
          {t(state.error)}
        </p>
      ) : null}
      {state.success ? (
        <p className="text-sm text-[var(--color-primary)]" role="status">
          {t("accounting.entryCreated")}
        </p>
      ) : null}
      <div>
        <Button type="submit" disabled={pending}>
          {t("accounting.postEntry")}
        </Button>
      </div>
    </form>
  );
}
