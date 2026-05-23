"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/current-user";
import { isAppError } from "@/lib/errors";
import {
  createMaterial,
  createSupplier,
  createGroup,
} from "@/server/services/catalog.service";
import {
  createMaterialSchema,
  createSupplierSchema,
  createGroupSchema,
} from "@/lib/validation/catalog";
import { routing, type AppLocale } from "@/i18n/routing";

function getLocale(formData: FormData): AppLocale {
  const value = String(formData.get("locale") ?? "");
  return (routing.locales as readonly string[]).includes(value)
    ? (value as AppLocale)
    : routing.defaultLocale;
}

function optText(formData: FormData, key: string): string | undefined {
  const value = String(formData.get(key) ?? "").trim();
  return value === "" ? undefined : value;
}

export interface CatalogFormState {
  error?: string;
  success?: boolean;
}

export async function createMaterialAction(
  _prev: CatalogFormState,
  formData: FormData,
): Promise<CatalogFormState> {
  const locale = getLocale(formData);
  try {
    await requirePermission("SLABS_CREATE");
    const parsed = createMaterialSchema.safeParse({
      type: optText(formData, "type"),
      name: optText(formData, "name"),
      color: optText(formData, "color"),
      finish: optText(formData, "finish"),
      isMetal: formData.get("isMetal") === "on",
      notes: optText(formData, "notes"),
    });
    if (!parsed.success) return { error: "errors.validationError" };
    await createMaterial(parsed.data);
  } catch (error) {
    return { error: isAppError(error) ? error.messageKey : "errors.internalError" };
  }
  revalidatePath(`/${locale}/inventory/materials`);
  return { success: true };
}

export async function createSupplierAction(
  _prev: CatalogFormState,
  formData: FormData,
): Promise<CatalogFormState> {
  const locale = getLocale(formData);
  try {
    await requirePermission("SLABS_CREATE");
    const parsed = createSupplierSchema.safeParse({
      name: optText(formData, "name"),
      phone: optText(formData, "phone"),
      email: optText(formData, "email"),
      address: optText(formData, "address"),
      notes: optText(formData, "notes"),
    });
    if (!parsed.success) return { error: "errors.validationError" };
    await createSupplier(parsed.data);
  } catch (error) {
    return { error: isAppError(error) ? error.messageKey : "errors.internalError" };
  }
  revalidatePath(`/${locale}/inventory/suppliers`);
  return { success: true };
}

export async function createGroupAction(
  _prev: CatalogFormState,
  formData: FormData,
): Promise<CatalogFormState> {
  const locale = getLocale(formData);
  try {
    await requirePermission("SLABS_CREATE");
    const parsed = createGroupSchema.safeParse({
      name: optText(formData, "name"),
      materialId: optText(formData, "materialId"),
      supplierId: optText(formData, "supplierId"),
      batchCode: optText(formData, "batchCode"),
      notes: optText(formData, "notes"),
    });
    if (!parsed.success) return { error: "errors.validationError" };
    await createGroup(parsed.data);
  } catch (error) {
    return { error: isAppError(error) ? error.messageKey : "errors.internalError" };
  }
  revalidatePath(`/${locale}/inventory/groups`);
  return { success: true };
}
