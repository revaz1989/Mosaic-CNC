import { getTranslations } from "next-intl/server";
import type { User } from "@/generated/prisma";
import { LanguageSwitcher } from "@/components/shared/language-switcher";
import { LogoutButton } from "@/components/app-shell/logout-button";
import { MessagesBell } from "@/components/messages/messages-bell";
import { Badge } from "@/components/ui/badge";

export async function AppTopbar({
  user,
  locale,
}: {
  user: Pick<User, "name" | "email" | "role">;
  locale: string;
}) {
  const t = await getTranslations();

  return (
    <header className="no-print h-14 border-b border-[var(--color-border)] bg-[var(--color-card)]">
      <div className="mx-auto flex h-full max-w-[1600px] items-center justify-between gap-3 px-4 md:px-6">
        <div className="font-brand text-xl font-bold">{t("app.name")}</div>

        <div className="flex items-center gap-3">
          <div className="hidden flex-col items-end leading-tight sm:flex">
            <span className="text-sm font-medium">{user.name}</span>
            <span className="text-xs text-[var(--color-muted-foreground)]">
              {user.email}
            </span>
          </div>
          <Badge className="hidden sm:inline-flex" variant="secondary">{t(`roles.${user.role}`)}</Badge>
          <MessagesBell />
          <LanguageSwitcher />
          <LogoutButton locale={locale} />
        </div>
      </div>
    </header>
  );
}
