"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Plus } from "lucide-react";
import {
  startConversationAction,
  type MessageFormState,
} from "@/server/actions/messages";
import type { UserRole } from "@/generated/prisma";
import { Button } from "@/components/ui/button";

interface Person {
  id: string;
  name: string;
  role: UserRole;
}

const selectClass =
  "h-10 flex-1 rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

export function NewChat({ locale, users }: { locale: string; users: Person[] }) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<MessageFormState, FormData>(
    startConversationAction,
    {},
  );

  if (users.length === 0) {
    return (
      <p className="text-sm text-[var(--color-muted-foreground)]">
        {t("messages.noUsers")}
      </p>
    );
  }

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="locale" value={locale} />
      <select name="recipientId" required defaultValue="" className={selectClass}>
        <option value="" disabled>
          {t("messages.selectUser")}
        </option>
        {users.map((u) => (
          <option key={u.id} value={u.id}>
            {u.name} · {t(`roles.${u.role}`)}
          </option>
        ))}
      </select>
      <Button type="submit" disabled={pending}>
        <Plus className="size-4" />
        {t("messages.startChat")}
      </Button>
      {state.error ? (
        <span className="w-full text-sm text-[var(--color-destructive)]" role="alert">
          {t(state.error)}
        </span>
      ) : null}
    </form>
  );
}
