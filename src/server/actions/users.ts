"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/current-user";
import { createUser, setUserActive } from "@/server/services/users.service";
import { isAppError } from "@/lib/errors";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password";

const createUserSchema = z.object({
  name: z.string().trim().min(1),
  email: z.string().trim().toLowerCase().email(),
  role: z.enum(["ADMIN", "SHOP_SALES", "WAREHOUSE", "OPERATOR"]),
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
    await requirePermission("USERS_MANAGE");

    const parsed = createUserSchema.safeParse({
      name: formData.get("name"),
      email: formData.get("email"),
      role: formData.get("role"),
      password: formData.get("password"),
    });

    if (!parsed.success) {
      return { error: "errors.validationError" };
    }

    await createUser(parsed.data);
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
  await requirePermission("USERS_MANAGE");
  const locale = String(formData.get("locale") ?? "ka");
  const id = String(formData.get("id") ?? "");
  const isActive = String(formData.get("isActive") ?? "") === "true";
  if (!id) return;
  await setUserActive(id, isActive);
  revalidatePath(`/${locale}/settings/users`);
}
