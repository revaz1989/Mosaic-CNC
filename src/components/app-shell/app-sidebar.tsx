"use client";

import { useTranslations } from "next-intl";
import {
  Boxes,
  BookMarked,
  BookOpen,
  Building2,
  Calculator,
  CalendarDays,
  ClipboardList,
  Coins,
  Contact,
  Droplets,
  Factory,
  FileText,
  Gem,
  Landmark,
  LayoutDashboard,
  Layers,
  MessageSquare,
  PieChart,
  RefreshCw,
  Receipt,
  ScanLine,
  Scale,
  ScrollText,
  Shapes,
  SlidersHorizontal,
  Tags,
  TableProperties,
  TrendingUp,
  Truck,
  Users,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { Link, usePathname } from "@/i18n/navigation";
import type { NavSection } from "@/config/nav";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  LayoutDashboard,
  Layers,
  Boxes,
  ScanLine,
  Tags,
  Gem,
  Landmark,
  Truck,
  Users,
  Calculator,
  FileText,
  Shapes,
  SlidersHorizontal,
  Factory,
  Contact,
  ClipboardList,
  ScrollText,
  Droplets,
  Wallet,
  TrendingUp,
  Receipt,
  Coins,
  Building2,
  PieChart,
  Wrench,
  MessageSquare,
  BookMarked,
  BookOpen,
  Scale,
  RefreshCw,
  CalendarDays,
  TableProperties,
};

export function AppSidebar({ sections }: { sections: NavSection[] }) {
  const t = useTranslations();
  const pathname = usePathname();

  const allHrefs = sections.flatMap((s) => s.items.map((i) => i.href));
  const matchesPath = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  // Active only when `href` is the most specific matching nav entry, so a
  // section index (e.g. /finance "Overview") doesn't stay highlighted on its
  // sub-pages like /finance/revenue.
  function isActive(href: string) {
    if (!matchesPath(href)) return false;
    return !allHrefs.some(
      (other) =>
        other !== href && other.length > href.length && matchesPath(other),
    );
  }

  return (
    <nav className="flex h-full flex-col gap-6 p-3">
      {sections.map((section, index) => (
        <div key={section.titleKey ?? index} className="flex flex-col gap-1">
          {section.titleKey ? (
            <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-[var(--color-sidebar-foreground)]/50">
              {t(section.titleKey)}
            </p>
          ) : null}
          {section.items.map((item) => {
            const Icon = ICONS[item.icon] ?? LayoutDashboard;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-[var(--color-primary)] text-[var(--color-primary-foreground)]"
                    : "text-[var(--color-sidebar-foreground)]/80 hover:bg-white/10",
                )}
              >
                <Icon className="size-4 shrink-0" />
                <span>{t(item.labelKey)}</span>
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
