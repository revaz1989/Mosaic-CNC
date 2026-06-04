"use client";

import { useTranslations } from "next-intl";
import { updateUserRoleAction } from "@/server/actions/users";

const ROLES = ["ADMIN", "IT", "SHOP_SALES", "WAREHOUSE", "OPERATOR", "ACCOUNTANT"] as const;

export function ChangeUserRoleForm({
  id,
  role,
  locale,
  disabled,
}: {
  id: string;
  role: string;
  locale: string;
  disabled?: boolean;
}) {
  const t = useTranslations();

  // The current admin can't change their own role (lockout guard) — show it static.
  if (disabled) {
    return <span className="text-sm">{t(`roles.${role}`)}</span>;
  }

  return (
    <form action={updateUserRoleAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="locale" value={locale} />
      <select
        key={role}
        name="role"
        defaultValue={role}
        aria-label={t("settings.role")}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="h-9 rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
      >
        {ROLES.map((r) => (
          <option key={r} value={r}>
            {t(`roles.${r}`)}
          </option>
        ))}
      </select>
    </form>
  );
}
