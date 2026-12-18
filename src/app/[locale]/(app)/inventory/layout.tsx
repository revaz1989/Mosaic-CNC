"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

const sections = [
  "slabs",
  "materials",
  "groups",
  "suppliers",
  "consumables",
] as const;

export default function InventoryLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const t = useTranslations();
  const pathname = usePathname();
  const active =
    sections.find((section) => pathname.startsWith(`/inventory/${section}`)) ??
    "slabs";

  return (
    <>
      <nav
        aria-label={t("nav.inventory")}
        className="no-print mb-5 flex flex-wrap gap-1 border-b"
      >
        {sections.map((section) => (
          <Link
            key={section}
            href={`/inventory/${section}`}
            aria-current={active === section ? "page" : undefined}
            className="border-b-2 border-transparent px-3 py-2 text-sm text-slate-600 hover:text-[#193b36] aria-[current=page]:border-[#193b36] aria-[current=page]:font-semibold aria-[current=page]:text-[#193b36]"
          >
            {t(`nav.${section}`)}
          </Link>
        ))}
      </nav>
      {children}
    </>
  );
}
