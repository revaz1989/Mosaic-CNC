"use client";

import { useLocale } from "next-intl";
import { useSearchParams } from "next/navigation";
import { usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { Hint } from "@/components/shared/hint";
import { cn } from "@/lib/utils";

export function LanguageSwitcher({ className }: { className?: string }) {
  const locale = useLocale();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  return (
    <form
      action="/api/v1/preferences/locale"
      method="post"
      className={cn(
        "inline-flex items-center rounded-md border border-[var(--color-border)] p-0.5",
        className,
      )}
      role="group"
      aria-label="Language"
    >
      <input type="hidden" name="pathname" value={pathname} />
      <input type="hidden" name="query" value={searchParams.toString()} />
      {routing.locales.map((l) => (
        <Hint
          key={l}
          text={
            locale === "ka"
              ? l === "ka"
                ? "არჩეულია ქართული"
                : "გადადით ინგლისურ ვერსიაზე"
              : l === "en"
                ? "English is selected"
                : "Switch to Georgian"
          }
        >
          <button
            type="submit"
            name="locale"
            value={l}
            disabled={l === locale}
            aria-pressed={l === locale}
            className={cn(
              "rounded px-2 py-1 text-xs font-semibold uppercase transition-colors disabled:cursor-default",
              l === locale
                ? "bg-[var(--color-primary)] text-[var(--color-primary-foreground)]"
                : "text-[var(--color-muted-foreground)] hover:bg-[var(--color-accent)]",
            )}
          >
            {l}
          </button>
        </Hint>
      ))}
    </form>
  );
}
