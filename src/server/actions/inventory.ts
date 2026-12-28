"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth/current-user";
import { isAppError } from "@/lib/errors";
import {
  confirmOutline,
  createSlab,
  updateSlab,
  consumeArea,
  splitOffcut,
  deleteSlab,
  getSlabIdByBarcode,
} from "@/server/services/inventory.service";
import {
  createSlabSchema,
  updateSlabSchema,
  consumeSlabSchema,
  splitOffcutSchema,
  SLAB_IMAGE_TYPES,
  SLAB_IMAGE_MAX_BYTES,
} from "@/lib/validation/slab";
import { routing, type AppLocale } from "@/i18n/routing";

function getLocale(formData: FormData): AppLocale {
  const value = String(formData.get("locale") ?? "");
  return (routing.locales as readonly string[]).includes(value)
    ? (value as AppLocale)
    : routing.defaultLocale;
}

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function optText(formData: FormData, key: string): string | undefined {
  const value = text(formData, key);
  return value === "" ? undefined : value;
}

export interface SlabFormState {
  error?: string;
  success?: boolean;
  /** Submitted raw values, returned on error so the form can repopulate
   * (React resets uncontrolled form fields to their defaultValue after an action). */
  values?: Record<string, string>;
}

function redirectTarget(formData: FormData): string | undefined {
  const value = text(formData, "redirectTo");
  return value === "" ? undefined : value;
}

const CREATE_SLAB_FIELDS = [
  "materialId",
  "supplierId",
  "groupId",
  "widthMm",
  "heightMm",
  "thicknessMm",
  "costAmount",
  "currency",
  "location",
  "batchCode",
  "veiningNotes",
  "notes",
] as const;

function snapshot(
  formData: FormData,
  fields: readonly string[],
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of fields) out[f] = text(formData, f);
  return out;
}

// --- Create ---------------------------------------------------------------

export async function createSlabAction(
  _prev: SlabFormState,
  formData: FormData,
): Promise<SlabFormState> {
  const locale = getLocale(formData);
  const values = snapshot(formData, CREATE_SLAB_FIELDS);
  let slabId: string;
  try {
    const user = await requirePermission("SLABS_CREATE");
    const parsed = createSlabSchema.safeParse({
      materialId: text(formData, "materialId"),
      supplierId: optText(formData, "supplierId"),
      groupId: optText(formData, "groupId"),
      widthMm: formData.get("widthMm"),
      heightMm: formData.get("heightMm"),
      thicknessMm: optText(formData, "thicknessMm"),
      costAmount: formData.get("costAmount"),
      currency: text(formData, "currency") || "GEL",
      location: optText(formData, "location"),
      batchCode: optText(formData, "batchCode"),
      veiningNotes: optText(formData, "veiningNotes"),
      notes: optText(formData, "notes"),
    });
    if (!parsed.success) return { error: "errors.validationError", values };

    let image: { data: Uint8Array<ArrayBuffer>; mimeType: string } | undefined;
    const file = formData.get("image");
    if (file instanceof File && file.size > 0) {
      if (!(SLAB_IMAGE_TYPES as readonly string[]).includes(file.type)) {
        return { error: "errors.imageType", values };
      }
      if (file.size > SLAB_IMAGE_MAX_BYTES) {
        return { error: "errors.imageTooLarge", values };
      }
      image = {
        data: new Uint8Array(await file.arrayBuffer()),
        mimeType: file.type,
      };
    }

    const slab = await createSlab(parsed.data, user.id, image);
    slabId = slab.id;
  } catch (error) {
    return {
      error: isAppError(error) ? error.messageKey : "errors.internalError",
      values,
    };
  }

  revalidatePath(`/${locale}/inventory/slabs`);
  redirect(`/${locale}/inventory/slabs/${slabId}`);
}

// --- Edit -----------------------------------------------------------------

export async function updateSlabAction(
  _prev: SlabFormState,
  formData: FormData,
): Promise<SlabFormState> {
  const locale = getLocale(formData);
  const id = text(formData, "id");
  try {
    const user = await requirePermission("SLABS_EDIT");
    const parsed = updateSlabSchema.safeParse({
      version: formData.get("version"),
      materialId: text(formData, "materialId"),
      supplierId: optText(formData, "supplierId"),
      groupId: optText(formData, "groupId"),
      location: optText(formData, "location"),
      batchCode: optText(formData, "batchCode"),
      veiningNotes: optText(formData, "veiningNotes"),
      notes: optText(formData, "notes"),
    });
    if (!parsed.success || !id) return { error: "errors.validationError" };

    await updateSlab(id, parsed.data, user.id);
  } catch (error) {
    return {
      error: isAppError(error) ? error.messageKey : "errors.internalError",
    };
  }

  revalidatePath(`/${locale}/inventory/slabs/${id}`);
  revalidatePath(`/${locale}/inventory/slabs`);
  return { success: true };
}

// --- Consume --------------------------------------------------------------

export async function consumeSlabAction(
  _prev: SlabFormState,
  formData: FormData,
): Promise<SlabFormState> {
  const locale = getLocale(formData);
  const id = text(formData, "id");
  try {
    const user = await requirePermission("SLABS_CONSUME");
    const parsed = consumeSlabSchema.safeParse({
      version: formData.get("version"),
      areaUsedM2: formData.get("areaUsedM2"),
      reason: optText(formData, "reason"),
    });
    if (!parsed.success || !id) return { error: "errors.validationError" };

    await consumeArea(id, parsed.data, user.id);
  } catch (error) {
    return {
      error: isAppError(error) ? error.messageKey : "errors.internalError",
    };
  }

  revalidatePath(`/${locale}/inventory/slabs/${id}`);
  revalidatePath(`/${locale}/inventory/slabs`);
  return { success: true };
}

// --- Split offcut ---------------------------------------------------------

export async function splitOffcutAction(
  _prev: SlabFormState,
  formData: FormData,
): Promise<SlabFormState> {
  const locale = getLocale(formData);
  const id = text(formData, "id");
  let childId: string;
  try {
    const user = await requirePermission("SLABS_CONSUME");
    const parsed = splitOffcutSchema.safeParse({
      version: formData.get("version"),
      widthMm: formData.get("widthMm"),
      heightMm: formData.get("heightMm"),
      notes: optText(formData, "notes"),
    });
    if (!parsed.success || !id) return { error: "errors.validationError" };

    const { child } = await splitOffcut(id, parsed.data, user.id);
    childId = child.id;
  } catch (error) {
    return {
      error: isAppError(error) ? error.messageKey : "errors.internalError",
    };
  }

  revalidatePath(`/${locale}/inventory/slabs/${id}`);
  revalidatePath(`/${locale}/inventory/slabs`);
  redirect(`/${locale}/inventory/slabs/${childId}`);
}

// --- Delete ---------------------------------------------------------------

export async function deleteSlabAction(
  _prev: SlabFormState,
  formData: FormData,
): Promise<SlabFormState> {
  const locale = getLocale(formData);
  const id = text(formData, "id");
  try {
    await requirePermission("SLABS_EDIT");
    if (!id) return { error: "errors.validationError" };
    await deleteSlab(id);
  } catch (error) {
    return {
      error: isAppError(error) ? error.messageKey : "errors.internalError",
    };
  }

  revalidatePath(`/${locale}/inventory/slabs`);
  revalidatePath(`/${locale}/inventory/slabs/${id}`);
  if (redirectTarget(formData) === "slabs") {
    redirect(`/${locale}/inventory/slabs`);
  }
  return { success: true };
}

// --- Scan lookup ----------------------------------------------------------

export interface ScanState {
  notFound?: boolean;
  code?: string;
}

export async function scanLookupAction(
  _prev: ScanState,
  formData: FormData,
): Promise<ScanState> {
  const locale = getLocale(formData);
  const code = text(formData, "barcode");
  let foundId: string | null = null;
  try {
    await requirePermission("SLABS_VIEW");
    if (!code) return {};
    foundId = await getSlabIdByBarcode(code);
  } catch {
    return { notFound: true, code };
  }

  if (!foundId) return { notFound: true, code };
  redirect(`/${locale}/inventory/slabs/${foundId}`);
}
export async function confirmOutlineAction(
  id: string,
  version: number,
  points: unknown,
) {
  const user = await requirePermission("SLABS_EDIT");
  try {
    await confirmOutline(id, version, points, user.id);
  } catch {
    return false;
  }
  revalidatePath("/[locale]/inventory/slabs", "layout");
  revalidatePath("/[locale]/calculator", "page");
  return true;
}
