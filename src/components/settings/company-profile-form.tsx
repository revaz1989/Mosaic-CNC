"use client";

import { useActionState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  updateCompanyProfileAction,
  type SettingsFormState,
} from "@/server/actions/settings";
import type { CompanyProfile } from "@/lib/company/company-profile.schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type TextField = Exclude<keyof CompanyProfile, "vatPayer" | "vatRate">;

const SECTIONS: { titleKey: string; fields: TextField[] }[] = [
  { titleKey: "company.sectionIdentity", fields: ["legalName", "legalNameEn", "taxId", "address"] },
  { titleKey: "company.sectionContact", fields: ["phone", "email", "website"] },
  { titleKey: "company.sectionBank", fields: ["bankName", "iban", "swift"] },
];

export function CompanyProfileForm({
  locale,
  profile,
}: {
  locale: string;
  profile: CompanyProfile;
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<SettingsFormState, FormData>(
    updateCompanyProfileAction,
    {},
  );

  useEffect(() => {
    if (state.success) toast.success(t("settings.saved"));
  }, [state, t]);

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <input type="hidden" name="locale" value={locale} />

      {SECTIONS.map((section) => (
        <div key={section.titleKey} className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold text-[var(--color-muted-foreground)]">
            {t(section.titleKey)}
          </h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {section.fields.map((f) => (
              <div key={f} className="flex flex-col gap-2">
                <Label htmlFor={f}>{t(`company.${f}`)}</Label>
                <Input
                  id={f}
                  name={f}
                  defaultValue={profile[f]}
                  maxLength={f === "address" ? 300 : 200}
                />
              </div>
            ))}
          </div>
        </div>
      ))}

      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-[var(--color-muted-foreground)]">
          {t("company.sectionVat")}
        </h3>
        <div className="flex flex-wrap items-end gap-6">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="vatPayer"
              defaultChecked={profile.vatPayer}
              className="size-4"
            />
            {t("company.vatPayer")}
          </label>
          <div className="flex flex-col gap-2">
            <Label htmlFor="vatRate">{t("company.vatRate")}</Label>
            <Input
              id="vatRate"
              name="vatRate"
              type="number"
              step="0.5"
              min="0"
              max="100"
              defaultValue={String(profile.vatRate)}
              className="w-28"
            />
          </div>
        </div>
        <p className="text-xs text-[var(--color-muted-foreground)]">
          {t("company.vatHint")}
        </p>
      </div>

      {state.error ? (
        <p className="text-sm text-[var(--color-destructive)]" role="alert">
          {t(state.error)}
        </p>
      ) : null}

      <div>
        <Button type="submit" disabled={pending}>
          {t("common.save")}
        </Button>
      </div>
    </form>
  );
}
