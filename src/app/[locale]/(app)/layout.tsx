import { redirect } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { navigationForRole } from "@/config/nav";
import { AppSidebar } from "@/components/app-shell/app-sidebar";
import { AppTopbar } from "@/components/app-shell/app-topbar";

export default async function AppLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const user = await getCurrentUser();
  if (!user) {
    redirect(`/${locale}/login`);
  }
  if (user.mustChangePassword) {
    redirect(`/${locale}/change-password`);
  }

  if (user.role === "CLIENT") redirect(`/${locale}/portal`);
  const sections = navigationForRole(user.role);

  return (
    <div className="grid min-h-screen grid-cols-[minmax(0,1fr)] md:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="no-print hidden olive-nav text-[var(--color-sidebar-foreground)] md:block">
        <AppSidebar sections={sections} />
      </aside>
      <div className="flex min-h-screen min-w-0 flex-col">
        <AppTopbar user={user} locale={locale} sections={sections} />
        <main className="olive-workspace flex-1 p-4 md:p-6">
          <div className="mx-auto w-full max-w-[1600px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
