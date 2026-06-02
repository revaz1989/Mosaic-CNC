"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Download, Upload } from "lucide-react";
import {
  importExchangeRatesAction,
  upsertExchangeRateAction,
  type ExchangeRateFormState,
} from "@/server/actions/accounting";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const selectClass =
  "h-10 rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

export interface ExchangeRateCurrencyOption {
  code: string;
  name: string;
  isBase: boolean;
  latestRateToGel?: string;
}

export function ExchangeRateForm({
  locale,
  today,
  currencies,
}: {
  locale: string;
  today: string;
  currencies: ExchangeRateCurrencyOption[];
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<ExchangeRateFormState, FormData>(
    upsertExchangeRateAction,
    {},
  );
  const values = state.values;
  const defaultCurrency =
    values?.currencyCode ??
    currencies.find((currency) => !currency.isBase)?.code ??
    currencies[0]?.code ??
    "GEL";
  const defaultRate =
    values?.rateToGel ??
    currencies.find((currency) => currency.code === defaultCurrency)?.latestRateToGel ??
    (defaultCurrency === "GEL" ? "1" : "");

  return (
    <form action={formAction} className="grid grid-cols-1 gap-4 md:grid-cols-5">
      <input type="hidden" name="locale" value={locale} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="rate-currency">{t("accounting.currency")}</Label>
        <select
          id="rate-currency"
          name="currencyCode"
          className={selectClass}
          defaultValue={defaultCurrency}
          required
        >
          {currencies.map((currency) => (
            <option key={currency.code} value={currency.code}>
              {currency.code} - {currency.name}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="rate-valid-on">{t("accounting.validOn")}</Label>
        <Input
          id="rate-valid-on"
          name="validOn"
          type="date"
          defaultValue={values?.validOn ?? today}
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="rate-to-gel">{t("accounting.rateToGel")}</Label>
        <Input
          id="rate-to-gel"
          name="rateToGel"
          type="number"
          min="0.000001"
          step="0.000001"
          defaultValue={defaultRate}
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="rate-source">{t("accounting.source")}</Label>
        <Input
          id="rate-source"
          name="source"
          maxLength={100}
          defaultValue={values?.source ?? ""}
        />
      </div>
      <div className="flex flex-col justify-end gap-2">
        <Button type="submit" disabled={pending}>
          {t("accounting.saveExchangeRate")}
        </Button>
        {state.error ? (
          <p className="text-sm text-[var(--color-destructive)]" role="alert">
            {t(state.error)}
          </p>
        ) : null}
        {state.success ? (
          <p className="text-sm text-[var(--color-primary)]" role="status">
            {t("accounting.exchangeRateSaved")}
          </p>
        ) : null}
      </div>
    </form>
  );
}

export function ExchangeRateImportExportPanel({ locale }: { locale: string }) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<ExchangeRateFormState, FormData>(
    importExchangeRatesAction,
    {},
  );

  return (
    <div className="grid gap-4 md:grid-cols-[1fr_1fr]">
      <div className="flex flex-wrap gap-2">
        <form action="/api/v1/export/exchange-rates" method="get">
          <input type="hidden" name="template" value="1" />
          <Button type="submit" variant="outline" size="sm">
            <Download className="size-4" />
            {t("accounting.downloadRateTemplate")}
          </Button>
        </form>
        <form action="/api/v1/export/exchange-rates" method="get">
          <Button type="submit" variant="outline" size="sm">
            <Download className="size-4" />
            {t("accounting.exportExchangeRates")}
          </Button>
        </form>
      </div>
      <form action={formAction} className="flex flex-col gap-2">
        <input type="hidden" name="locale" value={locale} />
        <Label htmlFor="exchange-rate-import">
          {t("accounting.importExchangeRates")}
        </Label>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            id="exchange-rate-import"
            name="file"
            type="file"
            accept=".csv,text/csv"
            className="max-w-sm"
            required
          />
          <Button type="submit" variant="outline" size="sm" disabled={pending}>
            <Upload className="size-4" />
            {t("accounting.importCsv")}
          </Button>
        </div>
        <p className="text-xs text-[var(--color-muted-foreground)]">
          {t("accounting.exchangeRateImportHint")}
        </p>
        {state.error ? (
          <p className="text-sm text-[var(--color-destructive)]" role="alert">
            {t(state.error)}
            {state.detail ? ` ${state.detail}` : ""}
          </p>
        ) : null}
        {state.success ? (
          <p className="text-sm text-[var(--color-primary)]" role="status">
            {t("accounting.exchangeRatesImported", {
              imported: state.imported ?? 0,
              created: state.created ?? 0,
              updated: state.updated ?? 0,
            })}
          </p>
        ) : null}
      </form>
    </div>
  );
}
