"use client";

import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useLocale, useTranslations } from "next-intl";
import {
  ChevronDown,
  Menu,
  X,
  BookMarked,
  BookOpen,
  Building2,
  Calculator,
  CalendarDays,
  ClipboardList,
  Coins,
  Contact,
  Factory,
  FileText,
  Landmark,
  LayoutDashboard,
  Layers,
  PieChart,
  RefreshCw,
  Receipt,
  Scale,
  ScrollText,
  Shapes,
  SlidersHorizontal,
  TableProperties,
  TrendingUp,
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
  Landmark,
  Users,
  Calculator,
  FileText,
  Shapes,
  SlidersHorizontal,
  Factory,
  Contact,
  ClipboardList,
  ScrollText,
  Wallet,
  TrendingUp,
  Receipt,
  Coins,
  Building2,
  PieChart,
  Wrench,
  BookMarked,
  BookOpen,
  Scale,
  RefreshCw,
  CalendarDays,
  TableProperties,
};

type NavigationProps = { sections: NavSection[] };

export function AppSidebar({
  sections,
  onNavigate,
}: NavigationProps & { onNavigate?: () => void }) {
  const t = useTranslations();
  const ka = useLocale() === "ka";
  const pathname = usePathname();
  const activeHref = sections
    .flatMap((s) => s.items.map((i) => i.href))
    .filter(
      (href) =>
        pathname === href ||
        pathname.startsWith(`${href}/`) ||
        (href === "/inventory/slabs" && pathname.startsWith("/inventory/")),
    )
    .sort((a, b) => b.length - a.length)[0];

  function label(key: string) {
    switch (key) {
      case "nav.dashboard":
        return ka ? "დღეს" : "Today";
      case "nav.inventory":
        return ka ? "მარაგი" : "Stock";
      case "nav.production":
        return ka ? "წარმოება" : "Production";
      case "nav.calculator":
        return "Design Studio";
      default:
        return t(key);
    }
  }

  return (
    <nav
      className="olive-menu sticky top-0 flex max-h-dvh flex-col gap-1 overflow-y-auto p-3 text-white"
      aria-label={ka ? "მთავარი მენიუ" : "Main menu"}
    >
      {sections.map((section) => {
        const links = section.items.map((item) => {
          const Icon = ICONS[item.icon] ?? LayoutDashboard;
          const active = activeHref === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors",
                section.titleKey ? "py-2" : "py-3",
                active
                  ? "bg-[#eef1d8] text-[#313c20] shadow-sm"
                  : "text-white/90 hover:bg-white/10",
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden />
              {label(item.labelKey)}
            </Link>
          );
        });
        if (!section.titleKey) {
          return (
            <div
              key="daily"
              className="mb-2 flex flex-col gap-1 border-b border-white/20 pb-4"
            >
              {links}
            </div>
          );
        }
        const active = section.items.some((item) => item.href === activeHref);
        return (
          <details key={section.titleKey} open={active} className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between rounded-md px-3 py-3 text-sm font-medium text-white/80 hover:bg-white/10 [&::-webkit-details-marker]:hidden">
              {t(section.titleKey)}
              <ChevronDown
                className="size-4 transition-transform group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <div className="flex flex-col gap-1 pb-2 pl-2">{links}</div>
          </details>
        );
      })}
    </nav>
  );
}

export function MobileNavigation({ sections }: NavigationProps) {
  const [open, setOpen] = useState(false);
  const ka = useLocale() === "ka";
  const menu = ka ? "მენიუ" : "Menu";
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-md hover:bg-[var(--color-accent)] md:hidden"
        aria-label={menu}
      >
        <Menu className="size-5" />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 left-0 z-50 flex w-[min(86vw,320px)] flex-col overflow-hidden olive-nav text-white shadow-xl"
        >
          <div className="flex items-center justify-between px-5 pt-3">
            <Dialog.Title className="text-sm font-semibold">
              {menu}
            </Dialog.Title>
            <Dialog.Close
              className="inline-flex size-10 items-center justify-center"
              aria-label={ka ? "დახურვა" : "Close"}
            >
              <X className="size-5" />
            </Dialog.Close>
          </div>
          <AppSidebar sections={sections} onNavigate={() => setOpen(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
