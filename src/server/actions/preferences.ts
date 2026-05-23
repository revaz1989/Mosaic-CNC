"use server";

import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/current-user";
import { routing } from "@/i18n/routing";

/** Persist the signed-in user's preferred locale (best-effort). */
export async function setUserLocale(locale: string): Promise<void> {
  if (!(routing.locales as readonly string[]).includes(locale)) return;
  const user = await getCurrentUser();
  if (user && user.locale !== locale) {
    await prisma.user
      .update({ where: { id: user.id }, data: { locale } })
      .catch(() => undefined);
  }
}
