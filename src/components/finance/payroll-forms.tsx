"use client";

import { useActionState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  createEmployeeAction,
  paySalariesAction,
  runPayrollAction,
  type PayrollFormState,
} from "@/server/actions/payroll";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const controlClass =
  "h-9 rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

function formText(
  values: PayrollFormState["values"],
  key: string,
  fallback = "",
): string {
  const value = values?.[key];
  return typeof value === "string" ? value : fallback;
}

function formBool(
  values: PayrollFormState["values"],
  key: string,
  fallback = false,
): boolean {
  const value = values?.[key];
  return typeof value === "boolean" ? value : fallback;
}

export function NewEmployeeForm({ locale }: { locale: string }) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<PayrollFormState, FormData>(
    createEmployeeAction,
    {},
  );
  useEffect(() => {
    if (state.success) toast.success(t("settings.saved"));
  }, [state, t]);
  const nameValue = formText(state.values, "name");
  const positionValue = formText(state.values, "position");
  const grossValue = formText(state.values, "grossSalary");
  const personalNoValue = formText(state.values, "personalNo");
  const startedAtValue = formText(state.values, "startedAt");
  const pensionValue = formBool(state.values, "pensionOptIn", true);

  return (
    <form action={formAction} className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="emp-name">{t("payroll.employeeName")}</Label>
        <Input id="emp-name" name="name" defaultValue={nameValue} required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="emp-position">{t("payroll.position")}</Label>
        <Input id="emp-position" name="position" defaultValue={positionValue} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="emp-gross">{t("payroll.grossSalary")}</Label>
        <Input
          id="emp-gross"
          name="grossSalary"
          type="number"
          step="0.01"
          min="0.01"
          defaultValue={grossValue}
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="emp-personalNo">{t("payroll.personalNo")}</Label>
        <Input id="emp-personalNo" name="personalNo" defaultValue={personalNoValue} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="emp-started">{t("payroll.startedAt")}</Label>
        <Input id="emp-started" name="startedAt" type="date" defaultValue={startedAtValue} />
      </div>
      <div className="flex items-end">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="pensionOptIn" defaultChecked={pensionValue} />{" "}
          {t("payroll.pensionOptIn")}
        </label>
      </div>
      {state.error ? (
        <p className="text-sm text-[var(--color-destructive)] md:col-span-2" role="alert">
          {t(state.error)}
        </p>
      ) : null}
      <div className="md:col-span-2">
        <Button type="submit" disabled={pending}>
          {t("payroll.addEmployee")}
        </Button>
      </div>
    </form>
  );
}

export function RunPayrollForm({
  locale,
  defaultPeriod,
}: {
  locale: string;
  defaultPeriod: string;
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<PayrollFormState, FormData>(
    runPayrollAction,
    {},
  );
  useEffect(() => {
    if (state.success) toast.success(t("payroll.payrollRunCreated"));
  }, [state, t]);
  const periodValue = formText(state.values, "period", defaultPeriod);

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="locale" value={locale} />
      <div className="flex flex-col gap-1">
        <Label htmlFor="period" className="text-xs text-[var(--color-muted-foreground)]">
          {t("payroll.period")}
        </Label>
        <input
          id="period"
          key={`run-payroll-${periodValue}`}
          name="period"
          type="month"
          defaultValue={periodValue}
          className={controlClass}
          required
        />
      </div>
      <Button type="submit" disabled={pending}>
        {t("payroll.runPayroll")}
      </Button>
      {state.error ? (
        <p className="basis-full text-sm text-[var(--color-destructive)]" role="alert">
          {t(state.error)}
        </p>
      ) : null}
      {state.success ? (
        <p className="basis-full text-sm text-[var(--color-primary)]" role="status">
          {t("payroll.payrollRunCreated")}
        </p>
      ) : null}
    </form>
  );
}

export function PaySalariesForm({
  locale,
  period,
  today,
}: {
  locale: string;
  period: string;
  today: string;
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<PayrollFormState, FormData>(
    paySalariesAction,
    {},
  );
  useEffect(() => {
    if (state.success) toast.success(t("payroll.salaryPaymentPosted"));
  }, [state, t]);
  const paidAtValue = formText(state.values, "paidAt", today);

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="period" value={period} />
      <div className="flex flex-col gap-1">
        <Label htmlFor="salary-paid-at" className="text-xs text-[var(--color-muted-foreground)]">
          {t("payroll.paymentDate")}
        </Label>
        <input
          id="salary-paid-at"
          key={`salary-paid-at-${paidAtValue}`}
          name="paidAt"
          type="date"
          defaultValue={paidAtValue}
          className={controlClass}
          required
        />
      </div>
      <Button type="submit" disabled={pending}>
        {t("payroll.paySalaries")}
      </Button>
      {state.error ? (
        <p className="basis-full text-sm text-[var(--color-destructive)]" role="alert">
          {t(state.error)}
        </p>
      ) : null}
      {state.success ? (
        <p className="basis-full text-sm text-[var(--color-primary)]" role="status">
          {t("payroll.salaryPaymentPosted")}
        </p>
      ) : null}
    </form>
  );
}
