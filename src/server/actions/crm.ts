"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth/current-user";
import { isAppError } from "@/lib/errors";
import {
  createCustomer,
  updateCustomer,
  deleteCustomer,
} from "@/server/services/customer.service";
import { updateQuoteStatus } from "@/server/services/quote.service";
import {
  acceptQuoteCreateOrder,
  updateOrderStatus,
  createJobForOrder,
} from "@/server/services/order.service";
import { recordAudit } from "@/server/services/audit.service";
import {
  createCustomerSchema,
  updateCustomerSchema,
  updateQuoteStatusSchema,
  updateOrderStatusSchema,
} from "@/lib/validation/crm";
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

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function redirectTarget(formData: FormData): string | undefined {
  const value = text(formData, "redirectTo");
  return value === "" ? undefined : value;
}

export interface CrmFormState {
  error?: string;
  success?: boolean;
}

export async function createCustomerAction(
  _prev: CrmFormState,
  formData: FormData,
): Promise<CrmFormState> {
  const locale = getLocale(formData);
  let customerId: string;
  try {
    const actor = await requirePermission("CUSTOMERS_MANAGE");
    const parsed = createCustomerSchema.safeParse({
      referenceId: optText(formData, "referenceId"),
      displayName: optText(formData, "displayName"),
      contactName: optText(formData, "contactName"),
      phone: optText(formData, "phone"),
      email: optText(formData, "email"),
      address: optText(formData, "address"),
      notes: optText(formData, "notes"),
    });
    if (!parsed.success) return { error: "errors.validationError" };
    const customer = await createCustomer(parsed.data);
    customerId = customer.id;
    await recordAudit({
      actorId: actor.id,
      action: "customer.create",
      entityType: "Customer",
      entityId: customer.id,
      metadata: { displayName: parsed.data.displayName },
    });
  } catch (error) {
    return {
      error: isAppError(error) ? error.messageKey : "errors.internalError",
    };
  }
  revalidatePath(`/${locale}/customers`);
  redirect(`/${locale}/customers/${customerId}`);
}

export async function updateCustomerAction(
  _prev: CrmFormState,
  formData: FormData,
): Promise<CrmFormState> {
  const locale = getLocale(formData);
  const id = text(formData, "id");
  try {
    const actor = await requirePermission("CUSTOMERS_MANAGE");
    if (!id) return { error: "errors.validationError" };
    const parsed = updateCustomerSchema.safeParse({
      referenceId: formData.has("referenceId")
        ? (optText(formData, "referenceId") ?? null)
        : undefined,
      displayName: optText(formData, "displayName"),
      contactName: optText(formData, "contactName"),
      phone: optText(formData, "phone"),
      email: optText(formData, "email"),
      address: optText(formData, "address"),
      notes: optText(formData, "notes"),
      editNote: optText(formData, "editNote"),
    });
    if (!parsed.success) return { error: "errors.validationError" };
    const customer = await updateCustomer(id, parsed.data);
    await recordAudit({
      actorId: actor.id,
      action: "customer.update",
      entityType: "Customer",
      entityId: customer.id,
      metadata: {
        displayName: customer.displayName,
        editNote: parsed.data.editNote,
      },
    });
  } catch (error) {
    return {
      error: isAppError(error) ? error.messageKey : "errors.internalError",
    };
  }
  revalidatePath(`/${locale}/customers`);
  revalidatePath(`/${locale}/customers/${id}`);
  revalidatePath(`/${locale}/quotes`);
  revalidatePath(`/${locale}/orders`);
  return { success: true };
}

export async function deleteCustomerAction(
  _prev: CrmFormState,
  formData: FormData,
): Promise<CrmFormState> {
  const locale = getLocale(formData);
  const id = text(formData, "id");
  try {
    const actor = await requirePermission("CUSTOMERS_MANAGE");
    if (!id) return { error: "errors.validationError" };
    const customer = await deleteCustomer(id);
    await recordAudit({
      actorId: actor.id,
      action: "customer.delete",
      entityType: "Customer",
      entityId: customer.id,
      metadata: { displayName: customer.displayName },
    });
  } catch (error) {
    return {
      error: isAppError(error) ? error.messageKey : "errors.internalError",
    };
  }
  revalidatePath(`/${locale}/customers`);
  revalidatePath(`/${locale}/customers/${id}`);
  revalidatePath(`/${locale}/quotes`);
  revalidatePath(`/${locale}/orders`);
  if (redirectTarget(formData) === "customers") {
    redirect(`/${locale}/customers`);
  }
  return { success: true };
}

export async function updateQuoteStatusAction(
  _prev: CrmFormState,
  formData: FormData,
): Promise<CrmFormState> {
  const locale = getLocale(formData);
  const id = String(formData.get("id") ?? "");
  try {
    const actor = await requirePermission("QUOTES_CREATE");
    const parsed = updateQuoteStatusSchema.safeParse({
      status: formData.get("status"),
    });
    if (!parsed.success || !id) return { error: "errors.validationError" };
    await updateQuoteStatus(id, parsed.data.status, actor.role);
    await recordAudit({
      actorId: actor.id,
      action: "quote.status",
      entityType: "Quote",
      entityId: id,
      metadata: { status: parsed.data.status },
    });
  } catch (error) {
    return {
      error: isAppError(error) ? error.messageKey : "errors.internalError",
    };
  }
  revalidatePath(`/${locale}/quotes/${id}`);
  revalidatePath(`/${locale}/quotes`);
  return { success: true };
}

export async function acceptQuoteAction(
  _prev: CrmFormState,
  formData: FormData,
): Promise<CrmFormState> {
  const locale = getLocale(formData);
  const id = String(formData.get("id") ?? "");
  let orderId: string;
  try {
    const actor = await requirePermission("QUOTES_ACCEPT");
    if (!id) return { error: "errors.validationError" };
    const order = await acceptQuoteCreateOrder(id, actor);
    orderId = order.id;
    await recordAudit({
      actorId: actor.id,
      action: "quote.accept",
      entityType: "Quote",
      entityId: id,
      metadata: { orderId: order.id, orderNumber: order.orderNumber },
    });
  } catch (error) {
    return {
      error: isAppError(error) ? error.messageKey : "errors.internalError",
    };
  }
  revalidatePath(`/${locale}/quotes/${id}`);
  revalidatePath(`/${locale}/orders`);
  redirect(`/${locale}/orders/${orderId}`);
}

export async function updateOrderStatusAction(
  _prev: CrmFormState,
  formData: FormData,
): Promise<CrmFormState> {
  const locale = getLocale(formData);
  const id = String(formData.get("id") ?? "");
  try {
    const actor = await requirePermission("QUOTES_CREATE");
    const parsed = updateOrderStatusSchema.safeParse({
      status: formData.get("status"),
    });
    if (!parsed.success || !id) return { error: "errors.validationError" };
    await updateOrderStatus(id, parsed.data.status);
    await recordAudit({
      actorId: actor.id,
      action: "order.status",
      entityType: "Order",
      entityId: id,
      metadata: { status: parsed.data.status },
    });
  } catch (error) {
    return {
      error: isAppError(error) ? error.messageKey : "errors.internalError",
    };
  }
  revalidatePath(`/${locale}/orders/${id}`);
  revalidatePath(`/${locale}/orders`);
  return { success: true };
}

export async function createJobFromOrderAction(
  _prev: CrmFormState,
  formData: FormData,
): Promise<CrmFormState> {
  const locale = getLocale(formData);
  const orderId = String(formData.get("orderId") ?? "");
  let jobId: string;
  try {
    await requirePermission("JOBS_MANAGE");
    if (!orderId) return { error: "errors.validationError" };
    const job = await createJobForOrder(orderId);
    jobId = job.id;
  } catch (error) {
    return {
      error: isAppError(error) ? error.messageKey : "errors.internalError",
    };
  }
  revalidatePath(`/${locale}/orders/${orderId}`);
  redirect(`/${locale}/production/jobs/${jobId}`);
}
