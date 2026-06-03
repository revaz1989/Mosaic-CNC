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
  advanceStage,
  updateProject,
} from "@/server/services/production.service";
import { recordAudit } from "@/server/services/audit.service";
import {
  createJobSchema,
  jobConsumeSchema,
  updateJobStatusSchema,
  updateProjectStageSchema,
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
      plannedDurationHours: optText(formData, "plannedDurationHours"),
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

export async function updateProjectStageAction(formData: FormData): Promise<void> {
  const user = await requirePermission("JOBS_MANAGE");
  const locale = getLocale(formData);
  const jobId = String(formData.get("jobId") ?? "");
  const stageId = String(formData.get("stageId") ?? "");
  const parsed = updateProjectStageSchema.safeParse({
    version: formData.get("version"),
    status: formData.get("status"),
    quantity: formData.has("quantity") ? formData.get("quantity") : undefined,
    notes: optText(formData, "notes"),
  });
  if (!parsed.success || !stageId) return;
  try {
    await advanceStage(stageId, parsed.data, user.id);
    await recordAudit({
      actorId: user.id,
      action: "project.stage",
      entityType: "ProjectStage",
      entityId: stageId,
      metadata: { status: parsed.data.status },
    });
  } catch {
    // e.g. optimistic-lock conflict — the revalidation below re-syncs the UI
  }
  if (jobId) revalidatePath(`/${locale}/production/jobs/${jobId}`);
}

export async function updateProjectAction(formData: FormData): Promise<void> {
  const user = await requirePermission("JOBS_MANAGE");
  const locale = getLocale(formData);
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const data: {
    tileQuantity?: number | null;
    patternId?: string | null;
    plannedDurationMinutes?: number | null;
  } = {};
  if (formData.has("tileQuantity")) {
    const raw = String(formData.get("tileQuantity") ?? "").trim();
    if (raw === "") {
      data.tileQuantity = null;
    } else {
      const n = Math.trunc(Number(raw));
      data.tileQuantity = Number.isFinite(n) && n >= 0 ? n : 0;
    }
  }
  if (formData.has("patternId")) {
    const p = String(formData.get("patternId") ?? "").trim();
    data.patternId = p === "" ? null : p;
  }
  if (formData.has("plannedDurationHours")) {
    const raw = String(formData.get("plannedDurationHours") ?? "").trim();
    if (raw === "") {
      data.plannedDurationMinutes = null;
    } else {
      const hours = Number(raw);
      if (Number.isFinite(hours) && hours > 0) {
        data.plannedDurationMinutes = Math.round(hours * 60);
      }
    }
  }
  if (Object.keys(data).length === 0) return;

  try {
    await updateProject(id, data);
    await recordAudit({
      actorId: user.id,
      action: "project.update",
      entityType: "ProductionJob",
      entityId: id,
      metadata: data,
    });
  } catch {
    // invalid patternId / etc. — revalidation re-syncs the UI
  }
  revalidatePath(`/${locale}/production/jobs/${id}`);
}
