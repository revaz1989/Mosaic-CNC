"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Smile } from "lucide-react";

// A small curated set — enough for an internal workshop chat, no dependency.
const EMOJIS = [
  "😀", "😃", "😄", "😁", "😆", "😅", "😂", "🙂",
  "🙃", "😉", "😊", "😍", "😘", "😎", "🤩", "🤔",
  "🫡", "😐", "😴", "😇", "🥲", "😢", "😭", "😤",
  "😡", "👍", "👎", "👌", "🙏", "👏", "🙌", "💪",
  "🤝", "✌️", "🫶", "❤️", "🔥", "✅", "❌", "⚠️",
  "❗", "❓", "💯", "🎉", "✨", "⭐", "💡", "📌",
  "📅", "💰", "📈", "📉", "🧾", "🔧", "🔨", "🪚",
  "⚙️", "🧱", "🏭", "📦", "🚚", "💧", "👀", "👋",
];

export function EmojiPicker({ onSelect }: { onSelect: (emoji: string) => void }) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDocClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={t("messages.emoji")}
        title={t("messages.emoji")}
        className="inline-flex size-10 items-center justify-center rounded-md text-[var(--color-muted-foreground)] hover:bg-[var(--color-accent)] hover:text-[var(--color-foreground)]"
      >
        <Smile className="size-5" />
      </button>
      {open ? (
        <div className="absolute bottom-full left-0 z-20 mb-2 grid max-h-48 w-64 grid-cols-8 gap-1 overflow-y-auto rounded-md border border-[var(--color-border)] bg-[var(--color-card)] p-2 shadow-lg">
          {EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => onSelect(e)}
              className="flex size-7 items-center justify-center rounded text-lg hover:bg-[var(--color-accent)]"
            >
              {e}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
