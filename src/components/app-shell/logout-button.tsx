"use client";

import { useTranslations } from "next-intl";
import { Hint } from "@/components/shared/hint";
import { LogOut } from "lucide-react";
import { logoutAction } from "@/server/actions/auth";
import { Button } from "@/components/ui/button";

export function LogoutButton({ locale }: { locale: string }) {
  const t = useTranslations();
  return (
    <form action={logoutAction}>
      <input type="hidden" name="locale" value={locale} />
      <Hint
        text={
          locale === "ka"
            ? "დაასრულეთ სესია და გადადით შესვლის გვერდზე."
            : "End this session and return to sign in."
        }
      >
        <Button
          type="submit"
          variant="ghost"
          size="sm"
          aria-label={t("auth.signOut")}
        >
          <LogOut className="size-4" />
          <span className="hidden sm:inline">{t("auth.signOut")}</span>
        </Button>
      </Hint>
    </form>
  );
}
