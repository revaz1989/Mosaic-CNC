import { z } from "zod";
import type { ClientReply } from "@/generated/prisma";

export const responseSchema = z
  .object({
    id: z.string().trim().min(1).max(128),
    reply: z.enum(["CONFIRMED", "DECLINED", "CHANGES"]),
    note: z
      .string()
      .trim()
      .max(1500)
      .refine((s) => !s.includes("\0")),
  })
  .refine((data) => data.reply !== "CHANGES" || data.note.length > 0);

export function readyForApproval(
  reply: ClientReply | null,
  hasPortal: boolean,
) {
  return reply === "CONFIRMED" || (reply === null && !hasPortal);
}
export function replyLabel(reply: ClientReply, ka: boolean) {
  return {
    CONFIRMED: ka ? "კლიენტმა დაადასტურა" : "Client confirmed",
    DECLINED: ka ? "კლიენტმა უარყო" : "Client declined",
    CHANGES: ka ? "კლიენტმა ცვლილება მოითხოვა" : "Client requested changes",
  }[reply];
}
