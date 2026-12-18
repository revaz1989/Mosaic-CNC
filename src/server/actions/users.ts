"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission, requireUser } from "@/lib/auth/current-user";
import { readSessionCookie } from "@/lib/auth/cookies";
import { invalidateOtherUserSessions } from "@/lib/auth/session";
import {
  createUser,
  deleteUser,
  setUserActive,
  setUserRole,
  updateOwnEmail,
  updateOwnPassword,
} from "@/server/services/users.service";
import { recordAudit } from "@/server/services/audit.service";
import { isAppError } from "@/lib/errors";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password";

const createUserSchema = z.object({
  name: z.string().trim().min(1),
  email: z.string().trim().toLowerCase().email(),
  role: z.enum([
    "ADMIN",
    "IT",
    "SHOP_SALES",
    "WAREHOUSE",
    "OPERATOR",
    "ACCOUNTANT",
    "CLIENT",
  ]),
  customerId: z.string().trim().min(1).optional(),
  password: z.string().min(MIN_PASSWORD_LENGTH),
});

export interface CreateUserState {
  error?: string;
  success?: boolean;
}

export type UserActionState = CreateUserState;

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
      customerId:
        formData.get("role") === "CLIENT"
          ? formData.get("customerId")
          : undefined,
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
      metadata: {
        email: parsed.data.email,
        role: parsed.data.role,
        customerId: parsed.data.customerId ?? null,
      },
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

const updateOwnEmailSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  currentPassword: z.string().min(1),
});

export async function updateOwnEmailAction(
  _prev: UserActionState,
  formData: FormData,
): Promise<UserActionState> {
  const locale = String(formData.get("locale") ?? "ka");
  try {
    const actor = await requireUser();
    const parsed = updateOwnEmailSchema.safeParse({
      email: formData.get("email"),
      currentPassword: formData.get("currentPassword"),
    });
    if (!parsed.success) {
      return { error: "errors.validationError" };
    }

    const updated = await updateOwnEmail(
      actor.id,
      parsed.data.email,
      parsed.data.currentPassword,
    );
    await recordAudit({
      actorId: actor.id,
      action: "user.email_change",
      entityType: "User",
      entityId: actor.id,
      metadata: { email: updated.email },
    });
    revalidatePath(`/${locale}/settings/users`);
    revalidatePath(`/${locale}`, "layout");
    return { success: true };
  } catch (error) {
    if (isAppError(error)) {
      return { error: error.messageKey };
    }
    return { error: "errors.internalError" };
  }
}

const updateOwnPasswordSchema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(MIN_PASSWORD_LENGTH),
    confirmPassword: z.string().min(1),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "auth.passwordsDoNotMatch",
  });

export async function updateOwnPasswordAction(
  _prev: UserActionState,
  formData: FormData,
): Promise<UserActionState> {
  const locale = String(formData.get("locale") ?? "ka");
  try {
    const actor = await requireUser();
    const raw = {
      currentPassword: String(formData.get("currentPassword") ?? ""),
      newPassword: String(formData.get("newPassword") ?? ""),
      confirmPassword: String(formData.get("confirmPassword") ?? ""),
    };

    if (raw.newPassword.length < MIN_PASSWORD_LENGTH) {
      return { error: "auth.passwordTooShort" };
    }

    const parsed = updateOwnPasswordSchema.safeParse(raw);
    if (!parsed.success) {
      const issue = parsed.error.issues[0]?.message;
      return {
        error:
          issue === "auth.passwordsDoNotMatch"
            ? issue
            : "errors.validationError",
      };
    }

    await updateOwnPassword(
      actor.id,
      parsed.data.currentPassword,
      parsed.data.newPassword,
    );
    await recordAudit({
      actorId: actor.id,
      action: "user.password_change",
      entityType: "User",
      entityId: actor.id,
    });

    const currentToken = await readSessionCookie();
    if (currentToken) {
      await invalidateOtherUserSessions(actor.id, currentToken);
    }

    revalidatePath(`/${locale}/settings/users`);
    return { success: true };
  } catch (error) {
    if (isAppError(error)) {
      return { error: error.messageKey };
    }
    return { error: "errors.internalError" };
  }
}

export async function toggleUserActiveAction(
  formData: FormData,
): Promise<void> {
  const actor = await requirePermission("USERS_MANAGE");
  const locale = String(formData.get("locale") ?? "ka");
  const id = String(formData.get("id") ?? "");
  const isActive = String(formData.get("isActive") ?? "") === "true";
  if (!id) return;
  // The UI disables this button, but the action must enforce it too.
  if (id === actor.id) return;
  await setUserActive(id, isActive);
  await recordAudit({
    actorId: actor.id,
    action: isActive ? "user.activate" : "user.deactivate",
    entityType: "User",
    entityId: id,
  });
  revalidatePath(`/${locale}/settings/users`);
}

export async function deleteUserAction(
  _prev: UserActionState,
  formData: FormData,
): Promise<UserActionState> {
  const actor = await requirePermission("USERS_MANAGE");
  const locale = String(formData.get("locale") ?? "ka");
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "errors.validationError" };
  if (id === actor.id) {
    return { error: "settings.cannotDeleteSelf" };
  }

  try {
    const deleted = await deleteUser(id);
    await recordAudit({
      actorId: actor.id,
      action: "user.delete",
      entityType: "User",
      entityId: deleted.id,
      metadata: { email: deleted.email, name: deleted.name },
    });
  } catch (error) {
    if (isAppError(error)) {
      return { error: error.messageKey };
    }
    return { error: "errors.internalError" };
  }

  revalidatePath(`/${locale}/settings/users`);
  return { success: true };
}

const updateRoleSchema = z.object({
  id: z.string().min(1),
  role: z.enum([
    "ADMIN",
    "IT",
    "SHOP_SALES",
    "WAREHOUSE",
    "OPERATOR",
    "ACCOUNTANT",
  ]),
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
