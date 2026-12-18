"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth/current-user";
import { isAppError } from "@/lib/errors";
import {
  sendMessage,
  getOrCreateDirectConversation,
} from "@/server/services/message.service";
import {
  sendMessageSchema,
  startConversationSchema,
} from "@/lib/validation/message";
import { routing, type AppLocale } from "@/i18n/routing";

function getLocale(formData: FormData): AppLocale {
  const value = String(formData.get("locale") ?? "");
  return (routing.locales as readonly string[]).includes(value)
    ? (value as AppLocale)
    : routing.defaultLocale;
}

export interface MessageFormState {
  error?: string;
  ok?: boolean;
}

export async function sendMessageAction(
  _prev: MessageFormState,
  formData: FormData,
): Promise<MessageFormState> {
  const locale = getLocale(formData);
  try {
    const user = await requirePermission("STAFF_MESSAGES");
    const conversationId = String(formData.get("conversationId") ?? "").trim();
    const parsed = sendMessageSchema.safeParse({ body: formData.get("body") });
    if (!conversationId || !parsed.success)
      return { error: "errors.validationError" };
    await sendMessage(conversationId, user.id, parsed.data.body);
    revalidatePath(`/${locale}/messages`);
    return { ok: true };
  } catch (error) {
    return {
      error: isAppError(error) ? error.messageKey : "errors.internalError",
    };
  }
}

export async function startConversationAction(
  _prev: MessageFormState,
  formData: FormData,
): Promise<MessageFormState> {
  const locale = getLocale(formData);
  let conversationId: string;
  try {
    const user = await requirePermission("STAFF_MESSAGES");
    const parsed = startConversationSchema.safeParse({
      recipientId: formData.get("recipientId"),
    });
    if (!parsed.success) return { error: "errors.validationError" };
    conversationId = await getOrCreateDirectConversation(
      user.id,
      parsed.data.recipientId,
    );
  } catch (error) {
    return {
      error: isAppError(error) ? error.messageKey : "errors.internalError",
    };
  }
  redirect(`/${locale}/messages/${conversationId}`);
}
