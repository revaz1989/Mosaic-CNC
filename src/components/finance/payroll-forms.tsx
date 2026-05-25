"use client";

import { useActionState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  createEmployeeAction,
  type PayrollFormState,
} from "@/server/actions/payroll";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function NewEmployeeForm({ locale }: { locale: string }) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<PayrollFormState, FormData>(
    createEmployeeAction,
    {},
  );
  useEffect(() => {
    if (state.success) toast.success(t("settings.saved"));
  }, [state, t]);

  return (
    <form action={formAction} className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="emp-name">{t("payroll.employeeName")}</Label>
        <Input id="emp-name" name="name" required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="emp-position">{t("payroll.position")}</Label>
        <Input id="emp-position" name="position" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="emp-gross">{t("payroll.grossSalary")}</Label>
        <Input id="emp-gross" name="grossSalary" type="number" step="0.01" min="0" required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="emp-personalNo">{t("payroll.personalNo")}</Label>
        <Input id="emp-personalNo" name="personalNo" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="emp-started">{t("payroll.startedAt")}</Label>
        <Input id="emp-started" name="startedAt" type="date" />
      </div>
      <div className="flex items-end">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="pensionOptIn" defaultChecked />{" "}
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
