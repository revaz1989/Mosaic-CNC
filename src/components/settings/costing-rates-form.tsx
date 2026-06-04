"use client";

import { useActionState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  updateCostingRatesAction,
  type SettingsFormState,
} from "@/server/actions/settings";
import type { CostingRates } from "@/lib/costing/costing-input.schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const NUMERIC_FIELDS: {
  name: keyof CostingRates;
  step: string;
  min?: string;
  max?: string;
}[] = [
  { name: "garnetPrice", step: "0.01" },
  { name: "garnetRate", step: "0.01" },
  { name: "elecPrice", step: "0.01" },
  { name: "machinePower", step: "0.5" },
  { name: "waterCost", step: "0.01" },
  { name: "wearCost", step: "0.01" },
  { name: "laborRate", step: "0.5" },
  { name: "overheadPerTile", step: "0.5" },
  { name: "marginPercent", step: "1" },
  { name: "cutSpeed", step: "any", min: "0.000001" },
  { name: "assemblyMinPerPiece", step: "0.5" },
  { name: "pierceSeconds", step: "1" },
  { name: "defaultYieldPercent", step: "1", min: "1", max: "100" },
];

export function CostingRatesForm({
  locale,
  rates,
}: {
  locale: string;
  rates: CostingRates;
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<
    SettingsFormState,
    FormData
  >(updateCostingRatesAction, {});

  useEffect(() => {
    if (state.success) toast.success(t("settings.saved"));
  }, [state, t]);

  return (
    <form action={formAction} className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <input type="hidden" name="locale" value={locale} />

      {NUMERIC_FIELDS.map((f) => (
        <div key={f.name} className="flex flex-col gap-2">
          <Label htmlFor={f.name}>{t(`costing.${f.name}`)}</Label>
          <Input
            id={f.name}
            name={f.name}
            type="number"
            step={f.step}
            min={f.min ?? "0"}
            max={f.max}
            defaultValue={String(rates[f.name])}
            required
          />
        </div>
      ))}

      <div className="flex flex-col gap-2">
        <Label htmlFor="currency">{t("inventory.currency")}</Label>
        <Input
          id="currency"
          name="currency"
          defaultValue={rates.currency}
          maxLength={8}
          required
        />
      </div>

      {state.error ? (
        <p className="text-sm text-[var(--color-destructive)] md:col-span-3" role="alert">
          {t(state.error)}
        </p>
      ) : null}

      <div className="md:col-span-3">
        <Button type="submit" disabled={pending}>
          {t("common.save")}
        </Button>
      </div>
    </form>
  );
}
