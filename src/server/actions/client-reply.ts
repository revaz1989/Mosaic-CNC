"use server";
import { revalidatePath } from "next/cache";
import { requireProtectedUser } from "@/lib/auth/current-user";
import { recordClientReply } from "@/server/services/client-reply.service";
import { isAppError } from "@/lib/errors";

export type ReplyResult = "idle" | "saved" | "invalid" | "closed" | "failed";
export async function replyAction(
  _prev: ReplyResult,
  form: FormData,
): Promise<ReplyResult> {
  const id = String(form.get("id") ?? "");
  try {
    await recordClientReply(await requireProtectedUser(), {
      id,
      reply: form.get("reply"),
      note: form.get("note") ?? "",
    });
  } catch (error) {
    if (!isAppError(error)) return "failed";
    return error.code === "VALIDATION_ERROR" ? "invalid" : "closed";
  }
  for (const lang of ["ka", "en"]) {
    for (const path of ["portal", "dashboard", "quotes", "quotes/" + id])
      revalidatePath("/" + lang + "/" + path);
  }
  return "saved";
}
