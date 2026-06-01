import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { prisma } from "@/lib/db";
import { routing, type AppLocale } from "@/i18n/routing";

export const dynamic = "force-dynamic";

function normalizeLocale(raw: FormDataEntryValue | null): AppLocale {
  const value = String(raw ?? "");
  return (routing.locales as readonly string[]).includes(value)
    ? (value as AppLocale)
    : routing.defaultLocale;
}

function normalizePathname(raw: FormDataEntryValue | null): string {
  let pathname = String(raw ?? "/").split(/[?#]/)[0] || "/";
  if (!pathname.startsWith("/")) return "/";

  for (const locale of routing.locales) {
    if (pathname === `/${locale}`) return "/";
    if (pathname.startsWith(`/${locale}/`)) {
      pathname = pathname.slice(locale.length + 1) || "/";
      break;
    }
  }

  return pathname.startsWith("/") ? pathname : `/${pathname}`;
}

function normalizeQuery(raw: FormDataEntryValue | null): string {
  const value = String(raw ?? "");
  return value ? new URLSearchParams(value).toString() : "";
}

export async function POST(request: NextRequest) {
  const formData = await request.formData();
  const locale = normalizeLocale(formData.get("locale"));
  const pathname = normalizePathname(formData.get("pathname"));
  const query = normalizeQuery(formData.get("query"));

  const user = await getCurrentUser();
  if (user && user.locale !== locale) {
    await prisma.user
      .update({ where: { id: user.id }, data: { locale } })
      .catch(() => undefined);
  }

  const localizedPath = pathname === "/" ? `/${locale}` : `/${locale}${pathname}`;
  const location = query ? `${localizedPath}?${query}` : localizedPath;

  return new NextResponse(null, {
    status: 303,
    headers: { Location: location },
  });
}
