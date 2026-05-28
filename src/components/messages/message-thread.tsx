"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Send } from "lucide-react";
import { sendMessageAction } from "@/server/actions/messages";
import { EmojiPicker } from "@/components/messages/emoji-picker";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";

export interface ThreadMessage {
  id: string;
  body: string;
  fromMe: boolean;
  createdAt: string;
}

export function MessageThread({
  conversationId,
  initialMessages,
  locale,
}: {
  conversationId: string;
  initialMessages: ThreadMessage[];
  locale: string;
}) {
  const t = useTranslations();
  const [messages, setMessages] = useState<ThreadMessage[]>(initialMessages);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Insert an emoji at the caret (reads the live textarea value so rapid clicks stack).
  function insertEmoji(emoji: string) {
    const ta = textareaRef.current;
    if (!ta) {
      setBody((b) => b + emoji);
      return;
    }
    const start = ta.selectionStart ?? ta.value.length;
    const end = ta.selectionEnd ?? ta.value.length;
    setBody(ta.value.slice(0, start) + emoji + ta.value.slice(end));
    requestAnimationFrame(() => {
      ta.focus();
      const pos = start + emoji.length;
      ta.setSelectionRange(pos, pos);
    });
  }

  const refetch = useCallback(async () => {
    try {
      const res = await fetch(`/api/v1/messages/${conversationId}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { messages?: ThreadMessage[] };
      if (Array.isArray(data.messages)) setMessages(data.messages);
    } catch {
      /* transient — keep current messages */
    }
  }, [conversationId]);

  // Poll the open thread every 5s (the endpoint also keeps it marked read).
  useEffect(() => {
    const id = setInterval(refetch, 5000);
    return () => clearInterval(id);
  }, [refetch]);

  // Keep the latest message in view.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const text = body.trim();
    if (!text || pending) return;
    setError(null);
    const fd = new FormData();
    fd.set("locale", locale);
    fd.set("conversationId", conversationId);
    fd.set("body", text);
    startTransition(async () => {
      const res = await sendMessageAction({}, fd);
      if (res.error) {
        setError(res.error);
        return;
      }
      setBody("");
      await refetch();
    });
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 space-y-2 overflow-y-auto p-4">
        {messages.length === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--color-muted-foreground)]">
            {t("messages.noMessages")}
          </p>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={`flex ${m.fromMe ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm ${
                  m.fromMe
                    ? "bg-[var(--color-primary)] text-[var(--color-primary-foreground)]"
                    : "bg-[var(--color-muted)] text-[var(--color-foreground)]"
                }`}
              >
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                <p
                  suppressHydrationWarning
                  className={`mt-1 text-[10px] ${
                    m.fromMe
                      ? "text-[var(--color-primary-foreground)]/70"
                      : "text-[var(--color-muted-foreground)]"
                  }`}
                >
                  {formatDateTime(new Date(m.createdAt), locale)}
                </p>
              </div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={submit} className="flex items-end gap-2 border-t border-[var(--color-border)] p-3">
        <EmojiPicker onSelect={insertEmoji} />
        <textarea
          ref={textareaRef}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) submit(e);
          }}
          rows={1}
          maxLength={4000}
          placeholder={t("messages.placeholder")}
          className="max-h-32 min-h-10 flex-1 resize-y rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
        />
        <Button type="submit" disabled={pending || body.trim() === ""}>
          <Send className="size-4" />
          {t("messages.send")}
        </Button>
      </form>
      {error ? (
        <p className="px-3 pb-2 text-sm text-[var(--color-destructive)]" role="alert">
          {t(error)}
        </p>
      ) : null}
    </div>
  );
}
