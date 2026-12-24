"use server";

import {
  changeDesignLink,
  type DesignCommand,
} from "@/server/services/design-link.service";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth/current-user";
import { isAppError } from "@/lib/errors";
import { z } from "zod";
import {
  bindCncSlab,
  deleteTestProject,
  setProjectArchived,
  createJob,
  runJobCommand,
} from "@/server/services/production.service";
import {
  createJobSchema,
  workflowCommandSchema,
} from "@/lib/validation/production";
import { routing, type AppLocale } from "@/i18n/routing";
import { issues } from "@/lib/production/workflow";

function fields(formData: FormData) {
  const { locale, jobId, ...data } = Object.fromEntries(
    [...formData.entries()].filter(
      ([name, value]) => !name.startsWith("$ACTION_") && value !== "",
    ),
  );
  return {
    locale: (routing.locales as readonly string[]).includes(String(locale))
      ? (locale as AppLocale)
      : routing.defaultLocale,
    id: typeof jobId === "string" ? jobId : "",
    data,
  };
}

export interface JobFormState {
  error?: string;
  issue?: keyof typeof issues;
  success?: boolean;
}

function failed(error: unknown): JobFormState {
  if (!isAppError(error)) return { error: "errors.internalError" };
  if (
    typeof error.details === "string" &&
    Object.hasOwn(issues, error.details)
  ) {
    return { issue: error.details as keyof typeof issues };
  }
  return { error: error.messageKey };
}

export async function createJobAction(
  _prev: JobFormState,
  formData: FormData,
): Promise<JobFormState> {
  const { locale, data } = fields(formData);
  let jobId: string;
  try {
    const user = await requirePermission("JOBS_MANAGE");
    const parsed = createJobSchema.safeParse(data);
    if (!parsed.success) return { error: "errors.validationError" };
    const job = await createJob(parsed.data, user.id);
    jobId = job.id;
  } catch (error) {
    return failed(error);
  }
  revalidatePath("/[locale]/production/jobs", "page");
  redirect(`/${locale}/production/jobs/${jobId}`);
}

export async function jobCommandAction(
  _prev: JobFormState,
  formData: FormData,
): Promise<JobFormState> {
  const { id, data } = fields(formData);
  const parsed = workflowCommandSchema.safeParse(data);
  if (!parsed.success || !id) return { error: "errors.validationError" };
  try {
    const user = await requirePermission("JOBS_MANAGE");
    const result = await runJobCommand(id, parsed.data, user);
    for (const path of [
      "production/jobs",
      "production/jobs/" + id,
      "dashboard",
      "inventory/slabs",
      "orders",
    ]) {
      revalidatePath("/[locale]/" + path, "page");
    }
    if (result.orderId)
      revalidatePath("/[locale]/orders/" + result.orderId, "page");
    return result.shortage ? { issue: "shortage" } : { success: true };
  } catch (error) {
    return failed(error);
  }
}

export async function designLinkAction(
  command: DesignCommand,
): Promise<JobFormState> {
  try {
    const actor = await requirePermission("JOBS_MANAGE");
    await changeDesignLink(command, actor);
  } catch (error) {
    return failed(error);
  }
  revalidatePath("/[locale]/production/jobs", "page");
  revalidatePath("/[locale]/production/jobs/" + command.jobId, "page");
  return { success: true };
}

export async function archiveProjectAction(
  id: string,
  version: number,
  archived: boolean,
): Promise<JobFormState> {
  try {
    const actor = await requirePermission("JOBS_MANAGE");
    if (
      !z
        .tuple([z.string().min(1), z.number().int().nonnegative(), z.boolean()])
        .safeParse([id, version, archived]).success
    )
      return { error: "errors.validationError" };
    await setProjectArchived(id, version, archived, actor);
  } catch (error) {
    return failed(error);
  }
  revalidatePath("/[locale]/production/jobs", "page");
  revalidatePath("/[locale]/production/jobs/" + id, "page");
  return { success: true };
}

export async function bindCncAction(
  id: string,
  version: number,
  index: number,
  code: string,
): Promise<JobFormState> {
  try {
    const actor = await requirePermission("JOBS_MANAGE");
    await bindCncSlab(
      z.string().min(1).parse(id),
      z.number().int().parse(version),
      z.number().int().nonnegative().parse(index),
      z.string().trim().min(1).max(160).parse(code),
      actor,
    );
  } catch (error) {
    return failed(error);
  }
  for (const path of [
    "production/jobs",
    "production/jobs/" + id,
    "inventory/slabs",
    "dashboard",
  ])
    revalidatePath("/[locale]/" + path, "page");
  return { success: true };
}

export async function deleteTestAction(
  id: string,
  version: number,
  confirmation: string,
) {
  try {
    const actor = await requirePermission("JOBS_MANAGE");
    if (
      !z
        .tuple([
          z.string().min(1),
          z.number().int().nonnegative(),
          z.string().min(1),
        ])
        .safeParse([id, version, confirmation]).success
    )
      return "error";
    if (!(await deleteTestProject(id, version, confirmation, actor)))
      return "blocked";
    revalidatePath("/[locale]/production/jobs", "page");
    revalidatePath("/[locale]/dashboard", "page");
    return "deleted";
  } catch {
    return "error";
  }
}
