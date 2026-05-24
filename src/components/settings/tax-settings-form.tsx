"use client";

import { useActionState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  updateTaxSettingsAction,
  type SettingsFormState,
} from "@/server/actions/settings";
import type { TaxSettings } from "@/lib/tax/tax-settings.schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const NUMERIC_FIELDS: {
  name: keyof TaxSettings;
  step: string;
  min?: string;
  max?: string;
}[] = [
  { name: "vatRate", step: "0.5" },
  { name: "vatThreshold", step: "1000" },
  { name: "citRate", step: "0.5" },
  { name: "citGrossUpDivisor", step: "0.01", min: "0.01", max: "1" },
  { name: "dividendWhtRate", step: "0.5" },
  { name: "pitRate", step: "0.5" },
  { name: "pensionEmployeeRate", step: "0.5" },
  { name: "pensionEmployerRate", step: "0.5" },
  { name: "propertyTaxRate", step: "0.1" },
  { name: "representationCapPercent", step: "0.1" },
];

export function TaxSettingsForm({
  locale,
  settings,
}: {
  locale: string;
  settings: TaxSettings;
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<
    SettingsFormState,
    FormData
  >(updateTaxSettingsAction, {});

  useEffect(() => {
    if (state.success) toast.success(t("settings.saved"));
  }, [state, t]);

  return (
    <form action={formAction} className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <input type="hidden" name="locale" value={locale} />

      {NUMERIC_FIELDS.map((f) => (
        <div key={f.name} className="flex flex-col gap-2">
          <Label htmlFor={f.name}>{t(`tax.${f.name}`)}</Label>
          <Input
            id={f.name}
            name={f.name}
            type="number"
            step={f.step}
            min={f.min ?? "0"}
            max={f.max}
            defaultValue={String(settings[f.name])}
            required
          />
        </div>
      ))}

      <div className="flex flex-col gap-2">
        <Label htmlFor="currency">{t("inventory.currency")}</Label>
        <Input
          id="currency"
          name="currency"
          defaultValue={settings.currency}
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
