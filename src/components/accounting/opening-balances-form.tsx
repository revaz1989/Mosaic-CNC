"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import {
  postOpeningBalancesAction,
  type AccountingFormState,
} from "@/server/actions/accounting";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AccountOption } from "@/components/accounting/journal-entry-form";

const selectClass =
  "h-10 rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

export function OpeningBalancesForm({
  locale,
  defaultDate,
  accounts,
}: {
  locale: string;
  defaultDate: string;
  accounts: AccountOption[];
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<AccountingFormState, FormData>(
    postOpeningBalancesAction,
    {},
  );
  const values = state.values;
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor="opening-date">{t("accounting.openingBalanceDate")}</Label>
          <Input
            id="opening-date"
            name="date"
            type="date"
            defaultValue={values?.date ?? defaultDate}
            required
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="opening-source">{t("accounting.sourceNumber")}</Label>
          <Input
            id="opening-source"
            name="sourceNumber"
            maxLength={100}
            placeholder="OPENING-YYYY-MM-DD"
            defaultValue={values?.sourceNumber ?? ""}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="opening-memo">{t("accounting.memo")}</Label>
          <Input
            id="opening-memo"
            name="memo"
            maxLength={500}
            defaultValue={values?.memo ?? t("accounting.openingBalances")}
          />
        </div>
      </div>

      <p className="text-sm text-[var(--color-muted-foreground)]">
        {t("accounting.openingBalancesReplaceHint")}
      </p>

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
            {Array.from({ length: 12 }, (_, index) => (
              <tr key={index} className="border-b border-[var(--color-border)]">
                <td className="px-2 py-2">
                  <select
                    key={`${index}-${values?.lines[index]?.accountId ?? "empty"}`}
                    name={`lineAccountId_${index}`}
                    className={`${selectClass} w-full`}
                    defaultValue={values?.lines[index]?.accountId ?? ""}
                  >
                    <option value="">-</option>
                    {accounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.code} - {account.name}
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
          {t("accounting.openingBalancesPosted")}
        </p>
      ) : null}
      <div>
        <Button type="submit" disabled={pending}>
          {t("accounting.postOpeningBalances")}
        </Button>
      </div>
    </form>
  );
}
