"use client";

import { useActionState } from "react";
import { ExternalLink, Save, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import {
  createCustomReportAction,
  deleteCustomReportAction,
  type CustomReportFormState,
} from "@/server/actions/accounting";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const controlClass =
  "h-10 rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

export interface ReportAccountOption {
  id: string;
  label: string;
}

export interface ReportSectionOption {
  key: string;
  label: string;
}

export interface CustomReportListItem {
  id: string;
  name: string;
  description?: string | null;
  href: string;
  rangeLabel: string;
  accountLabel: string;
  sectionLabels: string[];
  ownerLabel: string;
  isShared: boolean;
  canDelete: boolean;
}

export function CustomReportForms({
  locale,
  accounts,
  sections,
  current,
  reports,
}: {
  locale: string;
  accounts: ReportAccountOption[];
  sections: ReportSectionOption[];
  current: {
    from?: string;
    to?: string;
    accountId?: string;
    sections: string[];
  };
  reports: CustomReportListItem[];
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<
    CustomReportFormState,
    FormData
  >(createCustomReportAction, {});
  const values = state.values;
  const selectedSections = values?.sections ?? current.sections;

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(280px,0.9fr)_minmax(0,1.1fr)]">
      <form action={formAction} className="flex flex-col gap-4">
        <input type="hidden" name="locale" value={locale} />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="flex flex-col gap-2 md:col-span-2">
            <Label htmlFor="custom-report-name">
              {t("accounting.reportFormName")}
            </Label>
            <Input
              id="custom-report-name"
              name="name"
              maxLength={120}
              defaultValue={values?.name ?? ""}
              required
            />
          </div>
          <div className="flex flex-col gap-2 md:col-span-2">
            <Label htmlFor="custom-report-description">
              {t("accounting.description")}
            </Label>
            <Input
              id="custom-report-description"
              name="description"
              maxLength={500}
              defaultValue={values?.description ?? ""}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="custom-report-from">{t("finance.from")}</Label>
            <Input
              id="custom-report-from"
              name="from"
              type="date"
              defaultValue={values?.from ?? current.from ?? ""}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="custom-report-to">{t("finance.to")}</Label>
            <Input
              id="custom-report-to"
              name="to"
              type="date"
              defaultValue={values?.to ?? current.to ?? ""}
            />
          </div>
          <div className="flex flex-col gap-2 md:col-span-2">
            <Label htmlFor="custom-report-account">
              {t("accounting.accountCard")}
            </Label>
            <select
              id="custom-report-account"
              name="accountId"
              defaultValue={values?.accountId ?? current.accountId ?? ""}
              className={controlClass}
            >
              <option value="">{t("accounting.firstAvailableAccount")}</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium">
            {t("accounting.reportSections")}
          </legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {sections.map((section) => (
              <label
                key={section.key}
                className="flex items-center gap-2 text-sm"
              >
                <input
                  type="checkbox"
                  name="sections"
                  value={section.key}
                  defaultChecked={selectedSections.includes(section.key)}
                  className="size-4"
                />
                {section.label}
              </label>
            ))}
          </div>
        </fieldset>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="isShared"
            defaultChecked={values?.isShared ?? false}
            className="size-4"
          />
          {t("accounting.shareReportForm")}
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={pending}>
            <Save className="size-4" />
            {t("accounting.saveReportForm")}
          </Button>
          {state.error ? (
            <p className="text-sm text-[var(--color-destructive)]" role="alert">
              {t(state.error)}
            </p>
          ) : null}
          {state.success ? (
            <p className="text-sm text-[var(--color-primary)]" role="status">
              {t("accounting.reportFormSaved")}
            </p>
          ) : null}
        </div>
      </form>

      <div className="flex flex-col gap-3">
        {reports.length === 0 ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            {t("accounting.noReportForms")}
          </p>
        ) : (
          reports.map((report) => (
            <div
              key={report.id}
              className="rounded-md border border-[var(--color-border)] p-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{report.name}</p>
                  {report.description ? (
                    <p className="text-sm text-[var(--color-muted-foreground)]">
                      {report.description}
                    </p>
                  ) : null}
                </div>
                <div className="flex gap-2">
                  <Button asChild variant="outline" size="sm">
                    <Link href={report.href}>
                      <ExternalLink className="size-4" />
                      {t("accounting.openReportForm")}
                    </Link>
                  </Button>
                  {report.canDelete ? (
                    <form action={deleteCustomReportAction}>
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="id" value={report.id} />
                      <Button
                        type="submit"
                        variant="ghost"
                        size="sm"
                        aria-label={t("accounting.deleteReportForm")}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </form>
                  ) : null}
                </div>
              </div>
              <dl className="mt-3 grid gap-2 text-xs text-[var(--color-muted-foreground)] sm:grid-cols-2">
                <div>
                  <dt>{t("accounting.range")}</dt>
                  <dd className="text-[var(--color-foreground)]">
                    {report.rangeLabel}
                  </dd>
                </div>
                <div>
                  <dt>{t("accounting.accountCard")}</dt>
                  <dd className="text-[var(--color-foreground)]">
                    {report.accountLabel}
                  </dd>
                </div>
                <div>
                  <dt>{t("accounting.reportSections")}</dt>
                  <dd className="text-[var(--color-foreground)]">
                    {report.sectionLabels.join(", ")}
                  </dd>
                </div>
                <div>
                  <dt>{t("accounting.owner")}</dt>
                  <dd className="text-[var(--color-foreground)]">
                    {report.ownerLabel}
                    {report.isShared ? ` - ${t("accounting.shared")}` : ""}
                  </dd>
                </div>
              </dl>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
