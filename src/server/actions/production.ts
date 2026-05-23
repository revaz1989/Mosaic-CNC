"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth/current-user";
import { isAppError } from "@/lib/errors";
import { prisma } from "@/lib/db";
import {
  createJob,
  updateJobStatus,
  consumeForJob,
} from "@/server/services/production.service";
import { recordAudit } from "@/server/services/audit.service";
import {
  createJobSchema,
  jobConsumeSchema,
  updateJobStatusSchema,
} from "@/lib/validation/production";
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

export interface JobFormState {
  error?: string;
  success?: boolean;
}

export async function createJobAction(
  _prev: JobFormState,
  formData: FormData,
): Promise<JobFormState> {
  const locale = getLocale(formData);
  let jobId: string;
  try {
    const user = await requirePermission("JOBS_MANAGE");
    const parsed = createJobSchema.safeParse({
      quoteId: optText(formData, "quoteId"),
      notes: optText(formData, "notes"),
    });
    if (!parsed.success) return { error: "errors.validationError" };
    const job = await createJob(parsed.data, user.id);
    jobId = job.id;
  } catch (error) {
    return { error: isAppError(error) ? error.messageKey : "errors.internalError" };
  }
  revalidatePath(`/${locale}/production/jobs`);
  redirect(`/${locale}/production/jobs/${jobId}`);
}

export async function updateJobStatusAction(
  _prev: JobFormState,
  formData: FormData,
): Promise<JobFormState> {
  const locale = getLocale(formData);
  const id = String(formData.get("id") ?? "");
  try {
    const user = await requirePermission("JOBS_MANAGE");
    const parsed = updateJobStatusSchema.safeParse({
      version: formData.get("version"),
      status: formData.get("status"),
    });
    if (!parsed.success || !id) return { error: "errors.validationError" };
    await updateJobStatus(id, parsed.data, user.id);
    await recordAudit({
      actorId: user.id,
      action: "job.status",
      entityType: "ProductionJob",
      entityId: id,
      metadata: { status: parsed.data.status },
    });
  } catch (error) {
    return { error: isAppError(error) ? error.messageKey : "errors.internalError" };
  }
  revalidatePath(`/${locale}/production/jobs/${id}`);
  return { success: true };
}

export async function jobConsumeAction(
  _prev: JobFormState,
  formData: FormData,
): Promise<JobFormState> {
  const locale = getLocale(formData);
  const jobId = String(formData.get("jobId") ?? "");
  try {
    const user = await requirePermission("JOBS_MANAGE");
    const parsed = jobConsumeSchema
      .pick({ areaUsedM2: true, notes: true })
      .safeParse({
        areaUsedM2: formData.get("areaUsedM2"),
        notes: optText(formData, "notes"),
      });
    const slabCode = String(formData.get("slabCode") ?? "").trim();
    if (!parsed.success || !jobId || !slabCode) {
      return { error: "errors.validationError" };
    }

    const slab = await prisma.slab.findFirst({
      where: { OR: [{ barcodeValue: slabCode }, { slabCode }] },
      select: { id: true, version: true },
    });
    if (!slab) return { error: "inventory.scanNotFound" };

    await consumeForJob(
      jobId,
      {
        slabId: slab.id,
        slabVersion: slab.version,
        areaUsedM2: parsed.data.areaUsedM2,
        notes: parsed.data.notes,
      },
      user.id,
    );
  } catch (error) {
    return { error: isAppError(error) ? error.messageKey : "errors.internalError" };
  }
  revalidatePath(`/${locale}/production/jobs/${jobId}`);
  return { success: true };
}
