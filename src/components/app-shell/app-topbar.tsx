import { getTranslations } from "next-intl/server";
import type { User } from "@/generated/prisma";
import { LanguageSwitcher } from "@/components/shared/language-switcher";
import { LogoutButton } from "@/components/app-shell/logout-button";
import { hasPermission } from "@/lib/permissions";
import { MessagesBell } from "@/components/messages/messages-bell";
import { MobileNavigation } from "./app-sidebar";
import type { NavSection } from "@/config/nav";
import { Badge } from "@/components/ui/badge";

export async function AppTopbar({
  user,
  locale,
  sections,
}: {
  user: Pick<User, "name" | "email" | "role">;
  locale: string;
  sections: NavSection[];
}) {
  const t = await getTranslations();

  return (
    <header className="olive-bar no-print h-14 border-b border-[var(--color-border)] bg-[var(--color-card)]">
      <div className="mx-auto flex h-full max-w-[1600px] items-center justify-between gap-1 px-2 md:gap-3 md:px-6">
        <div className="flex min-w-0 items-center gap-1">
          <MobileNavigation sections={sections} />
          <span className="font-brand truncate text-lg font-bold text-[#364326] md:text-xl">
            {t("app.name")}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-3">
          <div className="hidden max-w-52 flex-col items-end leading-tight xl:flex">
            <span className="max-w-full truncate text-sm font-medium">
              {user.name}
            </span>
            <span className="max-w-full truncate text-xs text-[var(--color-muted-foreground)]">
              {user.email}
            </span>
          </div>
          <Badge className="hidden lg:inline-flex" variant="secondary">
            {t(`roles.${user.role}`)}
          </Badge>
          {hasPermission(user.role, "STAFF_MESSAGES") && <MessagesBell />}
          <LanguageSwitcher />
          <LogoutButton locale={locale} />
        </div>
      </div>
    </header>
  );
}
