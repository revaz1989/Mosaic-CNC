"use client";

import { useActionState, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import {
  updateCompanyProfileAction,
  type SettingsFormState,
} from "@/server/actions/settings";
import {
  resolveBankAccounts,
  type BankAccount,
  type CompanyProfile,
} from "@/lib/company/company-profile.schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type TextField = Exclude<
  keyof CompanyProfile,
  "vatPayer" | "vatRate" | "bankAccounts" | "bankName" | "iban" | "swift"
>;

const SECTIONS: { titleKey: string; fields: TextField[] }[] = [
  { titleKey: "company.sectionIdentity", fields: ["legalName", "legalNameEn", "taxId", "address"] },
  { titleKey: "company.sectionContact", fields: ["phone", "email", "website"] },
];

const EMPTY_ACCOUNT: BankAccount = { label: "", bankName: "", swift: "", iban: "" };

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
  const [accounts, setAccounts] = useState<BankAccount[]>(() => {
    const existing = resolveBankAccounts(profile);
    return existing.length > 0 ? existing : [{ ...EMPTY_ACCOUNT }];
  });

  useEffect(() => {
    if (state.success) toast.success(t("settings.saved"));
  }, [state, t]);

  function updateAccount(index: number, field: keyof BankAccount, value: string) {
    setAccounts((prev) =>
      prev.map((a, i) => (i === index ? { ...a, [field]: value } : a)),
    );
  }
  function addAccount() {
    setAccounts((prev) => [...prev, { ...EMPTY_ACCOUNT }]);
  }
  function removeAccount(index: number) {
    setAccounts((prev) => prev.filter((_, i) => i !== index));
  }

  // Only persist rows that carry an account number or a bank name.
  const serialized = JSON.stringify(
    accounts.filter((a) => a.iban.trim() !== "" || a.bankName.trim() !== ""),
  );

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="bankAccounts" value={serialized} />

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

      {/* Bank accounts */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-[var(--color-muted-foreground)]">
            {t("company.sectionBankAccounts")}
          </h3>
          <Button type="button" variant="outline" size="sm" onClick={addAccount}>
            <Plus className="size-4" />
            {t("company.addAccount")}
          </Button>
        </div>
        <p className="text-xs text-[var(--color-muted-foreground)]">
          {t("company.accountsHint")}
        </p>

        {accounts.map((account, index) => (
          <div
            key={index}
            className="rounded-lg border border-[var(--color-border)] p-4"
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-[var(--color-muted-foreground)]">
                {t("company.accountN", { n: index + 1 })}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => removeAccount(index)}
                disabled={accounts.length === 1}
                aria-label={t("company.removeAccount")}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor={`bankName-${index}`}>{t("company.bankName")}</Label>
                <Input
                  id={`bankName-${index}`}
                  value={account.bankName}
                  maxLength={200}
                  onChange={(e) => updateAccount(index, "bankName", e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor={`swift-${index}`}>{t("company.swift")}</Label>
                <Input
                  id={`swift-${index}`}
                  value={account.swift}
                  maxLength={20}
                  onChange={(e) => updateAccount(index, "swift", e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor={`iban-${index}`}>{t("company.iban")}</Label>
                <Input
                  id={`iban-${index}`}
                  value={account.iban}
                  maxLength={60}
                  onChange={(e) => updateAccount(index, "iban", e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor={`label-${index}`}>{t("company.accountLabel")}</Label>
                <Input
                  id={`label-${index}`}
                  value={account.label}
                  maxLength={60}
                  placeholder={t("company.accountLabelPlaceholder")}
                  onChange={(e) => updateAccount(index, "label", e.target.value)}
                />
              </div>
            </div>
          </div>
        ))}
      </div>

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
