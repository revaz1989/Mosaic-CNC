"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/current-user";
import {
  createUser,
  setUserActive,
  setUserRole,
} from "@/server/services/users.service";
import { recordAudit } from "@/server/services/audit.service";
import { isAppError } from "@/lib/errors";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password";

const createUserSchema = z.object({
  name: z.string().trim().min(1),
  email: z.string().trim().toLowerCase().email(),
  role: z.enum(["ADMIN", "SHOP_SALES", "WAREHOUSE", "OPERATOR", "ACCOUNTANT"]),
  password: z.string().min(MIN_PASSWORD_LENGTH),
});

export interface CreateUserState {
  error?: string;
  success?: boolean;
}

export async function createUserAction(
  _prev: CreateUserState,
  formData: FormData,
): Promise<CreateUserState> {
  const locale = String(formData.get("locale") ?? "ka");
  try {
    const actor = await requirePermission("USERS_MANAGE");

    const parsed = createUserSchema.safeParse({
      name: formData.get("name"),
      email: formData.get("email"),
      role: formData.get("role"),
      password: formData.get("password"),
    });

    if (!parsed.success) {
      return { error: "errors.validationError" };
    }

    const created = await createUser(parsed.data);
    await recordAudit({
      actorId: actor.id,
      action: "user.create",
      entityType: "User",
      entityId: created.id,
      metadata: { email: parsed.data.email, role: parsed.data.role },
    });
    revalidatePath(`/${locale}/settings/users`);
    return { success: true };
  } catch (error) {
    if (isAppError(error)) {
      return { error: error.messageKey };
    }
    return { error: "errors.internalError" };
  }
}

export async function toggleUserActiveAction(formData: FormData): Promise<void> {
  const actor = await requirePermission("USERS_MANAGE");
  const locale = String(formData.get("locale") ?? "ka");
  const id = String(formData.get("id") ?? "");
  const isActive = String(formData.get("isActive") ?? "") === "true";
  if (!id) return;
  await setUserActive(id, isActive);
  await recordAudit({
    actorId: actor.id,
    action: isActive ? "user.activate" : "user.deactivate",
    entityType: "User",
    entityId: id,
  });
  revalidatePath(`/${locale}/settings/users`);
}

const updateRoleSchema = z.object({
  id: z.string().min(1),
  role: z.enum(["ADMIN", "SHOP_SALES", "WAREHOUSE", "OPERATOR", "ACCOUNTANT"]),
});

export async function updateUserRoleAction(formData: FormData): Promise<void> {
  const actor = await requirePermission("USERS_MANAGE");
  const locale = String(formData.get("locale") ?? "ka");
  const parsed = updateRoleSchema.safeParse({
    id: formData.get("id"),
    role: formData.get("role"),
  });
  if (!parsed.success) return;
  // Guard against an admin demoting themselves and losing access.
  if (parsed.data.id === actor.id) return;
  await setUserRole(parsed.data.id, parsed.data.role);
  await recordAudit({
    actorId: actor.id,
    action: "user.role_change",
    entityType: "User",
    entityId: parsed.data.id,
    metadata: { role: parsed.data.role },
  });
  revalidatePath(`/${locale}/settings/users`);
}
