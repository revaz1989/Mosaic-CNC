"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/current-user";
import { isAppError } from "@/lib/errors";
import {
  createEmployee,
  setEmployeeActive,
  runPayroll,
} from "@/server/services/payroll.service";
import { recordAudit } from "@/server/services/audit.service";
import { createEmployeeSchema, periodSchema } from "@/lib/validation/finance";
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
}

export async function createEmployeeAction(
  _prev: PayrollFormState,
  formData: FormData,
): Promise<PayrollFormState> {
  const locale = getLocale(formData);
  try {
    const actor = await requirePermission("FINANCE_MANAGE");
    const parsed = createEmployeeSchema.safeParse({
      name: optText(formData, "name"),
      position: optText(formData, "position"),
      personalNo: optText(formData, "personalNo"),
      grossSalary: formData.get("grossSalary"),
      pensionOptIn: checkbox(formData, "pensionOptIn"),
      startedAt: optText(formData, "startedAt"),
    });
    if (!parsed.success) return { error: "errors.validationError" };
    const emp = await createEmployee(parsed.data);
    await recordAudit({
      actorId: actor.id,
      action: "employee.create",
      entityType: "Employee",
      entityId: emp.id,
      metadata: { name: emp.name },
    });
  } catch (error) {
    return { error: isAppError(error) ? error.messageKey : "errors.internalError" };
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

export async function runPayrollAction(formData: FormData): Promise<void> {
  const locale = getLocale(formData);
  const actor = await requirePermission("FINANCE_MANAGE");
  const parsed = periodSchema.safeParse(String(formData.get("period") ?? ""));
  if (!parsed.success) return;
  const run = await runPayroll(parsed.data);
  await recordAudit({
    actorId: actor.id,
    action: "payroll.run",
    entityType: "PayrollRun",
    entityId: run.id,
    metadata: { period: parsed.data },
  });
  revalidatePath(`/${locale}/finance/payroll`);
  revalidatePath(`/${locale}/finance/taxes`);
}
