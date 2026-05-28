"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { MessageSquare } from "lucide-react";
import { Link } from "@/i18n/navigation";

/** Envelope in the topbar with a live unread count (polls every 10s). */
export function MessagesBell() {
  const t = useTranslations();
  const [count, setCount] = useState(0);

  useEffect(() => {
    let active = true;
    async function poll() {
      try {
        const res = await fetch("/api/v1/messages/unread", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { count?: number };
        if (active) setCount(typeof data.count === "number" ? data.count : 0);
      } catch {
        /* transient network error — keep last value */
      }
    }
    poll();
    const id = setInterval(poll, 10000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  return (
    <Link
      href="/messages"
      aria-label={t("nav.messages")}
      title={t("nav.messages")}
      className="relative inline-flex size-9 items-center justify-center rounded-md hover:bg-[var(--color-accent)]"
    >
      <MessageSquare className="size-5" />
      {count > 0 ? (
        <span className="absolute -right-0.5 -top-0.5 inline-flex min-w-4 items-center justify-center rounded-full bg-[var(--color-primary)] px-1 text-[10px] font-semibold text-[var(--color-primary-foreground)]">
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}
