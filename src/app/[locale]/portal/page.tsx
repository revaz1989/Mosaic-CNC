import { redirect, notFound } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getProtectedUser } from "@/lib/auth/current-user";
import { portalData } from "@/server/services/portal.service";
import { formatCurrency, formatDate } from "@/lib/format";
import { Specification } from "@/components/crm/specification";
import { LanguageSwitcher } from "@/components/shared/language-switcher";
import { LogoutButton } from "@/components/app-shell/logout-button";
import { Hint } from "@/components/shared/hint";
import { ClientResponse } from "@/components/crm/client-response";
import {
  Layers,
  Package,
  FileText,
  Clock3,
  ShieldCheck,
  CheckCheck,
  PencilLine,
  CircleX,
  CalendarDays,
  Eye,
} from "lucide-react";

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
  const preview = user.role === "ADMIN";
  const needsReply = (q: (typeof customer.quotes)[number]) =>
    q.status === "SENT" && !q.clientReply;
  const quotes = [...customer.quotes].sort(
    (a, b) => Number(needsReply(b)) - Number(needsReply(a)),
  );
  const waiting = quotes.filter(needsReply).length;
  return (
    <main className="olive-entry min-h-screen bg-[#f6f5f1] text-[#374625]">
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <span className="font-brand inline-flex items-center gap-2 text-2xl font-bold">
            <Layers aria-hidden size={26} />
            Pietra Dura
          </span>
          <div className="no-print flex items-center gap-2">
            {user.role === "ADMIN" && (
              <Hint
                text={
                  ka ? "გახსენით მომხმარებლების მართვა" : "Manage user access"
                }
              >
                <a
                  className="inline-flex items-center gap-1 text-sm"
                  href={`/${locale}/settings/users`}
                >
                  <ShieldCheck aria-hidden size={16} />
                  {ka ? "ადმინისტრაცია" : "Administration"}
                </a>
              </Hint>
            )}
            <LanguageSwitcher />
            <LogoutButton locale={locale} />
          </div>
        </header>
        <div className="rounded-2xl bg-[#374625] px-5 py-5 text-white sm:px-7">
          <p className="mb-2 flex items-center gap-2 text-xs font-medium text-teal-100">
            {preview ? (
              <>
                <Eye size={16} aria-hidden />
                {ka
                  ? "კლიენტის ხედი · მხოლოდ ნახვა"
                  : "Client preview · Read only"}
              </>
            ) : (
              <>
                <ShieldCheck size={16} aria-hidden />
                {ka ? "კლიენტის პორტალი" : "Client portal"}
              </>
            )}
          </p>
          <h1 className="break-words text-2xl font-semibold">
            {customer.name}
          </h1>
          {waiting > 0 && (
            <p className="mt-3 flex items-center gap-2 text-sm">
              <Clock3 size={16} aria-hidden />
              {ka ? "პასუხის მოლოდინში" : "Awaiting your response"} · {waiting}
            </p>
          )}
        </div>
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <FileText aria-hidden size={21} />
            {ka ? "ჩემი შეთავაზებები" : "My quotations"} · {quotes.length}
          </h2>
          {customer.quotes.length === 0 && (
            <p>{ka ? "შეთავაზებები ჯერ არ არის" : "No quotations yet"}</p>
          )}
          {quotes.map((q) => {
            const approved = q.status === "ACCEPTED";
            const declined = q.clientReply === "DECLINED";
            const changes = q.clientReply === "CHANGES";
            const Status = approved
              ? CheckCheck
              : declined
                ? CircleX
                : changes
                  ? PencilLine
                  : Clock3;
            const status = approved
              ? ka
                ? "დამტკიცებულია"
                : "Approved"
              : declined
                ? ka
                  ? "უარყოფილია"
                  : "Declined"
                : changes
                  ? ka
                    ? "ცვლილება მოთხოვნილია"
                    : "Changes requested"
                  : q.clientReply
                    ? ka
                      ? "დადასტურებულია · ელოდება ადმინისტრატორს"
                      : "Confirmed · Awaiting administrator"
                    : ka
                      ? "ელოდება პასუხს"
                      : "Awaiting response";
            const fmt = (n: number) =>
              formatCurrency(String(n), q.currency, locale);
            return (
              <article
                key={q.number}
                className="space-y-4 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm break-inside-avoid sm:p-6"
              >
                <div className="flex flex-wrap justify-between gap-2 text-sm">
                  <span className="inline-flex items-center gap-2 text-slate-600">
                    <CalendarDays aria-hidden size={15} />
                    {q.number} · V{q.revision} · {formatDate(q.created, locale)}
                  </span>
                  <span
                    className={
                      "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold " +
                      (approved
                        ? "bg-teal-50 text-teal-900"
                        : declined
                          ? "bg-rose-50 text-rose-900"
                          : "bg-amber-50 text-amber-950")
                    }
                  >
                    <Status className="shrink-0" aria-hidden size={16} />
                    {status} {q.order}
                  </span>
                </div>
                {q.title && (
                  <h3 className="break-words text-lg font-semibold">
                    {q.title}
                  </h3>
                )}
                <Specification
                  design={q.design}
                  locale={locale}
                  currency={q.currency}
                />
                <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm">
                  {(q.design || q.vat > 0) && (
                    <span>
                      {ka ? "დღგ-ის გარეშე" : "Net"}{" "}
                      <span className="whitespace-nowrap">{fmt(q.net)}</span> ·{" "}
                      {ka ? "დღგ" : "VAT"}{" "}
                      <span className="whitespace-nowrap">{fmt(q.vat)}</span>
                    </span>
                  )}
                  <b className="text-lg">
                    {q.design || q.vat > 0
                      ? ka
                        ? "სულ"
                        : "Total"
                      : ka
                        ? "თანხა დღგ-ის გარეშე"
                        : "Net"}{" "}
                    <span className="whitespace-nowrap">{fmt(q.total)}</span>
                  </b>
                </div>
                {q.repliedAt && (
                  <div
                    role="status"
                    className="rounded-lg bg-stone-50 p-3 text-sm"
                  >
                    <p className="font-semibold">
                      {ka ? "პასუხი გაგზავნილია" : "Response sent"} ·{" "}
                      {formatDate(q.repliedAt, locale)}
                    </p>
                    {q.clientNote && (
                      <p className="mt-1 whitespace-pre-wrap break-words">
                        {q.clientNote}
                      </p>
                    )}
                  </div>
                )}
                {needsReply(q) && (
                  <ClientResponse
                    preview={preview}
                    ka={ka}
                    revision={q.revision}
                    id={q.id}
                  />
                )}
              </article>
            );
          })}
        </section>
        <section className="space-y-2">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Package aria-hidden size={21} />
            {ka ? "ჩემი შეკვეთები" : "My orders"} · {customer.orders.length}
          </h2>
          {customer.orders.length === 0 && (
            <p>{ka ? "შეკვეთები ჯერ არ არის" : "No orders yet"}</p>
          )}
          {customer.orders.map((o) => (
            <div
              key={o.number}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-4"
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
      </div>
    </main>
  );
}
