"use client";

import { useActionState, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { computeDividend, type DividendRecipient } from "@/lib/tax/dividend";
import { DIVIDEND_RECIPIENTS } from "@/lib/validation/finance";
import {
  recordDividendAction,
  createFixedAssetAction,
  postFixedAssetDepreciationAction,
  type TaxFormState,
} from "@/server/actions/tax";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCurrency } from "@/lib/format";

const selectClass =
  "h-9 rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

export function DividendPlanner({
  locale,
  today,
  currency,
  citRate,
  grossUpDivisor,
  dividendWhtRate,
  canRecord,
}: {
  locale: string;
  today: string;
  currency: string;
  citRate: number;
  grossUpDivisor: number;
  dividendWhtRate: number;
  canRecord: boolean;
}) {
  const t = useTranslations();
  const [amount, setAmount] = useState("");
  const [recipient, setRecipient] = useState<DividendRecipient>("INDIVIDUAL_RESIDENT");
  const [state, formAction, pending] = useActionState<TaxFormState, FormData>(
    recordDividendAction,
    {},
  );
  useEffect(() => {
    if (state.success) toast.success(t("dividend.recorded"));
  }, [state, t]);

  const n = Number(amount);
  const preview =
    Number.isFinite(n) && n > 0
      ? computeDividend({
          netDividend: n,
          recipientType: recipient,
          citRate,
          grossUpDivisor,
          dividendWhtRate,
        })
      : null;

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="div-amount">{t("dividend.amount")}</Label>
          <Input
            id="div-amount"
            name="netDividend"
            type="number"
            step="0.01"
            min="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="div-recipient">{t("dividend.recipient")}</Label>
          <select
            id="div-recipient"
            name="recipientType"
            value={recipient}
            onChange={(e) => setRecipient(e.target.value as DividendRecipient)}
            className={selectClass}
          >
            {DIVIDEND_RECIPIENTS.map((r) => (
              <option key={r} value={r}>
                {t(`recipientType.${r}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="div-name">{t("dividend.recipientName")}</Label>
          <Input id="div-name" name="recipientName" />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="div-date">{t("finance.date")}</Label>
          <Input id="div-date" name="date" type="date" defaultValue={today} />
        </div>
      </div>

      {preview ? (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-md border border-[var(--color-border)] p-4 text-sm sm:grid-cols-4">
          <div className="flex flex-col">
            <dt className="text-[var(--color-muted-foreground)]">
              {t("dividend.recipientReceives")}
            </dt>
            <dd className="text-lg font-bold text-[var(--color-primary)]">
              {formatCurrency(preview.recipientReceives, currency, locale)}
            </dd>
          </div>
          <div className="flex flex-col">
            <dt className="text-[var(--color-muted-foreground)]">
              {t("dividend.withholdingTax")}
            </dt>
            <dd className="text-lg font-semibold">
              {formatCurrency(preview.withholdingTax, currency, locale)}
            </dd>
          </div>
          <div className="flex flex-col">
            <dt className="text-[var(--color-muted-foreground)]">
              {t("dividend.profitTax")}
            </dt>
            <dd className="text-lg font-semibold">
              {formatCurrency(preview.profitTax, currency, locale)}
            </dd>
          </div>
          <div className="flex flex-col">
            <dt className="text-[var(--color-muted-foreground)]">
              {t("dividend.totalCashOut")}
            </dt>
            <dd className="text-lg font-semibold">
              {formatCurrency(preview.totalCashOut, currency, locale)}
            </dd>
          </div>
        </dl>
      ) : null}

      {preview && preview.warnings.length > 0 ? (
        <p className="text-xs text-[var(--color-muted-foreground)]">
          {preview.warnings.map((w) => t(w)).join(" ")}
        </p>
      ) : null}
      {state.error ? (
        <p className="text-sm text-[var(--color-destructive)]" role="alert">
          {t(state.error)}
        </p>
      ) : null}

      {canRecord ? (
        <div>
          <Button type="submit" disabled={pending || !preview}>
            {t("dividend.record")}
          </Button>
        </div>
      ) : (
        <p className="text-xs text-[var(--color-muted-foreground)]">
          {t("dividend.ownerOnly")}
        </p>
      )}
    </form>
  );
}

export function NewFixedAssetForm({
  locale,
  today,
}: {
  locale: string;
  today: string;
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<TaxFormState, FormData>(
    createFixedAssetAction,
    {},
  );
  useEffect(() => {
    if (state.success) toast.success(t("settings.saved"));
  }, [state, t]);
  const [cost, setCost] = useState("");
  const [bookValue, setBookValue] = useState("");

  return (
    <form action={formAction} className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="fa-name">{t("asset.name")}</Label>
        <Input id="fa-name" name="name" required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="fa-acquired">{t("asset.acquiredAt")}</Label>
        <Input id="fa-acquired" name="acquiredAt" type="date" defaultValue={today} required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="fa-cost">{t("asset.cost")}</Label>
        <Input
          id="fa-cost"
          name="cost"
          type="number"
          step="0.01"
          min="0"
          value={cost}
          onChange={(event) => setCost(event.target.value)}
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="fa-book">{t("asset.bookValue")}</Label>
        <Input
          id="fa-book"
          name="bookValue"
          type="number"
          step="0.01"
          min="0"
          max={cost || undefined}
          value={bookValue}
          onChange={(event) => setBookValue(event.target.value)}
          required
        />
        <p className="text-xs text-[var(--color-muted-foreground)]">
          {t("asset.bookValueHint")}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="fa-deprec">{t("asset.depreciationRate")}</Label>
        <Input
          id="fa-deprec"
          name="depreciationRatePercent"
          type="number"
          step="0.1"
          min="0"
          max="100"
          defaultValue="0"
        />
        <p className="text-xs text-[var(--color-muted-foreground)]">
          {t("asset.depreciationRateHint")}
        </p>
      </div>
      <div className="flex items-end">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="isRealEstate" /> {t("asset.realEstate")}
        </label>
      </div>
      {state.error ? (
        <p className="text-sm text-[var(--color-destructive)] md:col-span-2" role="alert">
          {t(state.error)}
        </p>
      ) : null}
      <div className="md:col-span-2">
        <Button type="submit" disabled={pending}>
          {t("asset.addAsset")}
        </Button>
      </div>
    </form>
  );
}

export interface FixedAssetDepreciationOption {
  id: string;
  name: string;
  bookValue: string;
  depreciationRatePercent: string;
}

function stateText(
  values: TaxFormState["values"],
  key: string,
  fallback = "",
): string {
  const value = values?.[key];
  return typeof value === "string" ? value : fallback;
}

export function FixedAssetDepreciationForm({
  locale,
  year,
  assets,
}: {
  locale: string;
  year: number;
  assets: FixedAssetDepreciationOption[];
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<TaxFormState, FormData>(
    postFixedAssetDepreciationAction,
    {},
  );
  useEffect(() => {
    if (state.success) toast.success(t("asset.depreciationPosted"));
  }, [state, t]);
  const assetIdValue = stateText(state.values, "assetId", assets[0]?.id ?? "");
  const yearValue = stateText(state.values, "year", String(year));

  if (assets.length === 0) {
    return (
      <p className="text-sm text-[var(--color-muted-foreground)]">
        {t("asset.noDepreciableAssets")}
      </p>
    );
  }

  return (
    <form action={formAction} className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <input type="hidden" name="locale" value={locale} />
      <div className="flex flex-col gap-2 md:col-span-2">
        <Label htmlFor="asset-depr-asset">{t("asset.asset")}</Label>
        <select
          id="asset-depr-asset"
          key={`asset-depr-asset-${assetIdValue}`}
          name="assetId"
          className={selectClass}
          defaultValue={assetIdValue}
          required
        >
          {assets.map((asset) => (
            <option key={asset.id} value={asset.id}>
              {asset.name} - {t("asset.bookValue")} {asset.bookValue} -{" "}
              {t("asset.depreciationRate")} {asset.depreciationRatePercent}%
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="asset-depr-year">{t("summary.year")}</Label>
        <Input
          id="asset-depr-year"
          name="year"
          type="number"
          min="2000"
          max="2100"
          defaultValue={yearValue}
          required
        />
      </div>
      {state.error ? (
        <p className="text-sm text-[var(--color-destructive)] md:col-span-3" role="alert">
          {t(state.error)}
        </p>
      ) : null}
      {state.success ? (
        <p className="text-sm text-[var(--color-primary)] md:col-span-3" role="status">
          {t("asset.depreciationPosted")}
        </p>
      ) : null}
      <div className="md:col-span-3">
        <Button type="submit" disabled={pending}>
          {t("asset.postDepreciation")}
        </Button>
      </div>
    </form>
  );
}
