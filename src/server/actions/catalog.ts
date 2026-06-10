"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/current-user";
import { isAppError } from "@/lib/errors";
import {
  createMaterial,
  createSupplier,
  updateSupplier,
  createGroup,
  createConsumable,
  deleteMaterial,
  deleteSupplier,
  deleteGroup,
  deleteConsumable,
} from "@/server/services/catalog.service";
import {
  createMaterialSchema,
  createSupplierSchema,
  updateSupplierSchema,
  createGroupSchema,
  createConsumableSchema,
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
    // Type is a select; "Other" reveals a free-text field. isMetal is derived
    // from the resolved type (the standalone checkbox was removed).
    const rawType = String(formData.get("type") ?? "").trim();
    const customType = String(formData.get("typeOther") ?? "").trim();
    const resolvedType = rawType === "Other" ? customType : rawType;
    const parsed = createMaterialSchema.safeParse({
      type: resolvedType === "" ? undefined : resolvedType,
      name: optText(formData, "name"),
      color: optText(formData, "color"),
      finish: optText(formData, "finish"),
      isMetal: resolvedType.toLowerCase() === "metal",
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

export async function updateSupplierAction(
  _prev: CatalogFormState,
  formData: FormData,
): Promise<CatalogFormState> {
  const locale = getLocale(formData);
  const id = optText(formData, "id");
  try {
    await requirePermission("SLABS_EDIT");
    if (!id) return { error: "errors.validationError" };
    const parsed = updateSupplierSchema.safeParse({
      name: optText(formData, "name"),
      phone: optText(formData, "phone"),
      email: optText(formData, "email"),
      address: optText(formData, "address"),
      notes: optText(formData, "notes"),
      editNote: optText(formData, "editNote"),
    });
    if (!parsed.success) return { error: "errors.validationError" };
    await updateSupplier(id, parsed.data);
  } catch (error) {
    return { error: isAppError(error) ? error.messageKey : "errors.internalError" };
  }
  revalidatePath(`/${locale}/inventory/suppliers`);
  revalidatePath(`/${locale}/inventory/slabs`);
  revalidatePath(`/${locale}/finance/expenses`);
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

export async function createConsumableAction(
  _prev: CatalogFormState,
  formData: FormData,
): Promise<CatalogFormState> {
  const locale = getLocale(formData);
  try {
    await requirePermission("SLABS_CREATE");
    const parsed = createConsumableSchema.safeParse({
      name: optText(formData, "name"),
      unit: optText(formData, "unit"),
      unitCost: formData.get("unitCost"),
      currency: optText(formData, "currency") ?? "GEL",
      notes: optText(formData, "notes"),
    });
    if (!parsed.success) return { error: "errors.validationError" };
    await createConsumable(parsed.data);
  } catch (error) {
    return { error: isAppError(error) ? error.messageKey : "errors.internalError" };
  }
  revalidatePath(`/${locale}/inventory/consumables`);
  return { success: true };
}

export async function deleteMaterialAction(
  _prev: CatalogFormState,
  formData: FormData,
): Promise<CatalogFormState> {
  const locale = getLocale(formData);
  try {
    await requirePermission("SLABS_EDIT");
    const id = optText(formData, "id");
    if (!id) return { error: "errors.validationError" };
    await deleteMaterial(id);
  } catch (error) {
    return { error: isAppError(error) ? error.messageKey : "errors.internalError" };
  }
  revalidatePath(`/${locale}/inventory/materials`);
  return { success: true };
}

export async function deleteSupplierAction(
  _prev: CatalogFormState,
  formData: FormData,
): Promise<CatalogFormState> {
  const locale = getLocale(formData);
  try {
    await requirePermission("SLABS_EDIT");
    const id = optText(formData, "id");
    if (!id) return { error: "errors.validationError" };
    await deleteSupplier(id);
  } catch (error) {
    return { error: isAppError(error) ? error.messageKey : "errors.internalError" };
  }
  revalidatePath(`/${locale}/inventory/suppliers`);
  revalidatePath(`/${locale}/inventory/slabs`);
  return { success: true };
}

export async function deleteGroupAction(
  _prev: CatalogFormState,
  formData: FormData,
): Promise<CatalogFormState> {
  const locale = getLocale(formData);
  try {
    await requirePermission("SLABS_EDIT");
    const id = optText(formData, "id");
    if (!id) return { error: "errors.validationError" };
    await deleteGroup(id);
  } catch (error) {
    return { error: isAppError(error) ? error.messageKey : "errors.internalError" };
  }
  revalidatePath(`/${locale}/inventory/groups`);
  revalidatePath(`/${locale}/inventory/slabs`);
  return { success: true };
}

export async function deleteConsumableAction(
  _prev: CatalogFormState,
  formData: FormData,
): Promise<CatalogFormState> {
  const locale = getLocale(formData);
  try {
    await requirePermission("SLABS_EDIT");
    const id = optText(formData, "id");
    if (!id) return { error: "errors.validationError" };
    await deleteConsumable(id);
  } catch (error) {
    return { error: isAppError(error) ? error.messageKey : "errors.internalError" };
  }
  revalidatePath(`/${locale}/inventory/consumables`);
  return { success: true };
}
