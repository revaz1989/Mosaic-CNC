import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";

// A layout can be reused during navigation. Check each stock page before its queries.
export async function inventoryUser(locale: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/login`);
  if (user.mustChangePassword) redirect(`/${locale}/change-password`);
  if (user.role === "CLIENT") redirect(`/${locale}/portal`);
  if (!hasPermission(user.role, "SLABS_VIEW")) redirect(`/${locale}/dashboard`);
  return user;
}
