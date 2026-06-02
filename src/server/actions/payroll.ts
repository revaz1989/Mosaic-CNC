"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/current-user";
import { isAppError } from "@/lib/errors";
import {
  createEmployee,
  setEmployeeActive,
  runPayroll,
  paySalariesForPayroll,
} from "@/server/services/payroll.service";
import { recordAudit } from "@/server/services/audit.service";
import {
  createEmployeeSchema,
  payPayrollSchema,
  periodSchema,
} from "@/lib/validation/finance";
import { routing, type AppLocale } from "@/i18n/routing";

function getLocale(formData: FormData): AppLocale {
  const value = String(formData.get("locale") ?? "");
  return (routing.locales as readonly string[]).includes(value)
    ? (value as AppLocale)
    : routing.defaultLocale;
}

function optText(formData: FormData, key: string): string | undefined {
  const v = String(formData.get(key) ?? "").trim();
  return v === "" ? undefined : v;
}

function checkbox(formData: FormData, key: string): boolean {
  const v = formData.get(key);
  return v === "on" || v === "true";
}

export interface PayrollFormState {
  error?: string;
  success?: boolean;
  values?: Record<string, string | boolean | undefined>;
}

export async function createEmployeeAction(
  _prev: PayrollFormState,
  formData: FormData,
): Promise<PayrollFormState> {
  const locale = getLocale(formData);
  const values: NonNullable<PayrollFormState["values"]> = {
    name: optText(formData, "name"),
    position: optText(formData, "position"),
    personalNo: optText(formData, "personalNo"),
    grossSalary: optText(formData, "grossSalary"),
    pensionOptIn: checkbox(formData, "pensionOptIn"),
    startedAt: optText(formData, "startedAt"),
  };
  try {
    const actor = await requirePermission("FINANCE_MANAGE");
    const parsed = createEmployeeSchema.safeParse({
      name: values.name,
      position: values.position,
      personalNo: values.personalNo,
      grossSalary: values.grossSalary,
      pensionOptIn: values.pensionOptIn,
      startedAt: values.startedAt,
    });
    if (!parsed.success) return { error: "errors.validationError", values };
    const emp = await createEmployee(parsed.data);
    await recordAudit({
      actorId: actor.id,
      action: "employee.create",
      entityType: "Employee",
      entityId: emp.id,
      metadata: { name: emp.name },
    });
  } catch (error) {
    return { error: isAppError(error) ? error.messageKey : "errors.internalError", values };
  }
  revalidatePath(`/${locale}/finance/payroll`);
  return { success: true };
}

export async function setEmployeeActiveAction(formData: FormData): Promise<void> {
  const locale = getLocale(formData);
  const id = String(formData.get("id") ?? "");
  const isActive = formData.get("isActive") === "true";
  const actor = await requirePermission("FINANCE_MANAGE");
  if (!id) return;
  await setEmployeeActive(id, isActive);
  await recordAudit({
    actorId: actor.id,
    action: "employee.active",
    entityType: "Employee",
    entityId: id,
    metadata: { isActive },
  });
  revalidatePath(`/${locale}/finance/payroll`);
}

export async function runPayrollAction(
  _prev: PayrollFormState,
  formData: FormData,
): Promise<PayrollFormState> {
  const locale = getLocale(formData);
  const values: NonNullable<PayrollFormState["values"]> = {
    period: optText(formData, "period"),
  };
  try {
    const actor = await requirePermission("FINANCE_MANAGE");
    const parsed = periodSchema.safeParse(values.period ?? "");
    if (!parsed.success) return { error: "errors.validationError", values };
    const run = await runPayroll(parsed.data, actor.id);
    await recordAudit({
      actorId: actor.id,
      action: "payroll.run",
      entityType: "PayrollRun",
      entityId: run.id,
      metadata: { period: parsed.data },
    });
  } catch (error) {
    return { error: isAppError(error) ? error.messageKey : "errors.internalError", values };
  }
  revalidatePath(`/${locale}/finance/payroll`);
  revalidatePath(`/${locale}/finance/taxes`);
  revalidatePath(`/${locale}/finance/accounts`);
  revalidatePath(`/${locale}/finance/journal`);
  revalidatePath(`/${locale}/finance/reports`);
  return { success: true, values };
}

export async function paySalariesAction(
  _prev: PayrollFormState,
  formData: FormData,
): Promise<PayrollFormState> {
  const locale = getLocale(formData);
  const values: NonNullable<PayrollFormState["values"]> = {
    period: optText(formData, "period"),
    paidAt: optText(formData, "paidAt"),
  };
  try {
    const actor = await requirePermission("FINANCE_MANAGE");
    const parsed = payPayrollSchema.safeParse({
      period: values.period,
      paidAt: values.paidAt,
    });
    if (!parsed.success) return { error: "errors.validationError", values };
    const result = await paySalariesForPayroll(parsed.data, actor.id);
    await recordAudit({
      actorId: actor.id,
      action: "payroll.salary_payment",
      entityType: "PayrollRun",
      entityId: result.run.id,
      metadata: {
        period: result.run.period,
        entryNumber: result.entry.entryNumber,
        totalNet: result.run.totalNet.toString(),
      },
    });
  } catch (error) {
    return { error: isAppError(error) ? error.messageKey : "errors.internalError", values };
  }
  revalidatePath(`/${locale}/finance/payroll`);
  revalidatePath(`/${locale}/finance/accounts`);
  revalidatePath(`/${locale}/finance/journal`);
  revalidatePath(`/${locale}/finance/reports`);
  return { success: true, values };
}
