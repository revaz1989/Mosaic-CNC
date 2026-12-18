import { redirect, notFound } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getProtectedUser } from "@/lib/auth/current-user";
import { portalData } from "@/server/services/portal.service";
import { formatCurrency, formatDate } from "@/lib/format";
import { Specification } from "@/components/crm/specification";
import { LanguageSwitcher } from "@/components/shared/language-switcher";
import { LogoutButton } from "@/components/app-shell/logout-button";
import { Link } from "@/i18n/navigation";

export default async function ClientPortal({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ customer?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await getProtectedUser();
  if (!user) redirect("/" + locale + "/login");
  const customer = await portalData(user, (await searchParams).customer);
  if (!customer) notFound();
  const t = await getTranslations(),
    ka = locale === "ka";
  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-brand text-2xl font-bold">Pietra Dura</span>
        <div className="no-print flex items-center gap-2">
          {user.role === "ADMIN" && (
            <Link href="/settings/users">
              {ka ? "ადმინისტრაცია" : "Administration"}
            </Link>
          )}
          <LanguageSwitcher />
          <LogoutButton locale={locale} />
        </div>
      </header>
      <h1 className="break-words text-xl font-semibold">{customer.name}</h1>
      <section className="space-y-2">
        <h2 className="font-semibold">{ka ? "ჩემი შეკვეთები" : "My orders"}</h2>
        {customer.orders.length === 0 && (
          <p>{ka ? "შეკვეთები ჯერ არ არის" : "No orders yet"}</p>
        )}
        {customer.orders.map((o) => (
          <div
            key={o.number}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4"
          >
            <b>{o.number}</b>
            <span>
              {o.quote} · {formatDate(o.created, locale)}
            </span>
            <span className="font-medium text-[var(--color-primary)]">
              {t("orderStatus." + o.status)}
            </span>
          </div>
        ))}
      </section>
      <section className="space-y-3">
        <h2 className="font-semibold">
          {ka ? "ჩემი შეთავაზებები" : "My quotations"}
        </h2>
        {customer.quotes.length === 0 && (
          <p>{ka ? "შეთავაზებები ჯერ არ არის" : "No quotations yet"}</p>
        )}
        {customer.quotes.map((q) => {
          const fmt = (n: number) =>
            formatCurrency(String(n), q.currency, locale);
          return (
            <article
              key={q.number}
              className="space-y-4 rounded-xl border p-4 break-inside-avoid"
            >
              <div className="flex flex-wrap justify-between gap-2 text-sm">
                <span>
                  {q.number} · V{q.revision} · {formatDate(q.created, locale)}
                </span>
                <b>
                  {t("quoteStatus." + q.status)} {q.order}
                </b>
              </div>
              <h3 className="text-lg font-medium">{q.title}</h3>
              <Specification
                design={q.design}
                locale={locale}
                currency={q.currency}
              />
              <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm">
                {q.design && (
                  <span>
                    {ka ? "დღგ-ის გარეშე" : "Net"} {fmt(q.net)} ·{" "}
                    {ka ? "დღგ" : "VAT"} {fmt(q.vat)}
                  </span>
                )}
                <b className="text-lg">
                  {q.design
                    ? ka
                      ? "სულ"
                      : "Total"
                    : ka
                      ? "თანხა დღგ-ის გარეშე"
                      : "Net"}{" "}
                  {fmt(q.total)}
                </b>
              </div>
            </article>
          );
        })}
      </section>
    </main>
  );
}
