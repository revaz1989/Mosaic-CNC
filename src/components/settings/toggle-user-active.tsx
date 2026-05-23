"use client";

import { useTranslations } from "next-intl";
import { toggleUserActiveAction } from "@/server/actions/users";
import { Button } from "@/components/ui/button";

export function ToggleUserActiveButton({
  id,
  isActive,
  locale,
  disabled,
}: {
  id: string;
  isActive: boolean;
  locale: string;
  disabled?: boolean;
}) {
  const t = useTranslations();
  return (
    <form action={toggleUserActiveAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="isActive" value={(!isActive).toString()} />
      <Button
        type="submit"
        variant={isActive ? "outline" : "secondary"}
        size="sm"
        disabled={disabled}
      >
        {isActive ? t("settings.deactivate") : t("settings.activate")}
      </Button>
    </form>
  );
}
