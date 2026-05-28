import { z } from "zod";

export const MESSAGE_MAX_LENGTH = 4000;

export const sendMessageSchema = z.object({
  body: z.string().trim().min(1).max(MESSAGE_MAX_LENGTH),
});
export type SendMessageInput = z.infer<typeof sendMessageSchema>;

export const startConversationSchema = z.object({
  recipientId: z.string().min(1),
});
export type StartConversationInput = z.infer<typeof startConversationSchema>;
