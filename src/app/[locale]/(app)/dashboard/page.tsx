import { replyLabel } from "@/lib/client-reply";
import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import {
  ArrowRight,
  ClipboardList,
  Factory,
  Layers,
  Plus,
  ScanLine,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { formatDate, formatNumber } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import { phase, phaseTitles } from "@/lib/production/workflow";
import { getToday } from "@/server/services/dashboard.service";

type Task = {
  href: string;
  label: string;
  detail: string;
  urgent?: boolean;
};

function WorkList({
  title,
  rows,
  more,
}: {
  title: string;
  rows: Task[];
  more: string;
}) {
  if (!rows.length) return null;
  const items = rows.map(({ href, label, detail, urgent }) => (
    <li key={href}>
      <Link
        href={href}
        className="group flex items-center justify-between gap-4 rounded-md px-3 py-3 hover:bg-stone-50"
      >
        <span className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="break-words font-medium text-[#193b36] group-hover:underline">
            {label}
          </span>
          <span className={urgent ? "text-amber-900" : "text-slate-600"}>
            {detail}
          </span>
        </span>
        <ArrowRight
          className="size-4 shrink-0 text-slate-500 group-hover:text-[#193b36]"
          aria-hidden
        />
      </Link>
    </li>
  ));

  return (
    <section className="rounded-xl border bg-white p-2 text-sm">
      <h2 className="px-3 py-2 font-semibold">{title}</h2>
      <ul className="divide-y">{items.slice(0, 5)}</ul>
      {items.length > 5 && (
        <details>
          <summary className="cursor-pointer px-3 py-2 font-medium text-[#193b36]">
            {more} ({items.length - 5})
          </summary>
          <ul className="divide-y">{items.slice(5)}</ul>
        </details>
      )}
    </section>
  );
}

function Shortcut({
  href,
  label,
  value,
  icon: Icon,
}: {
  href: string;
  label: string;
  value?: string;
  icon: LucideIcon;
}) {
  return (
    <Link
      href={href}
      className="flex flex-wrap items-center gap-2 px-4 py-3 text-sm hover:bg-stone-50"
    >
      <Icon className="size-4 text-[#193b36]" aria-hidden />
      {label}
      <span className="ml-auto font-semibold tabular-nums">
        {value ?? <ArrowRight className="size-4" aria-hidden />}
      </span>
    </Link>
  );
}

export default async function DashboardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/login`);
  if (user.mustChangePassword) redirect(`/${locale}/change-password`);
  if (user.role === "CLIENT") redirect(`/${locale}/portal`);

  const ka = locale === "ka";
  const [t, { production, sales, stock, tax }] = await Promise.all([
    getTranslations(),
    getToday(user.role),
  ]);
  const canQuote = hasPermission(user.role, "QUOTES_CREATE");
  const canReceive = hasPermission(user.role, "SLABS_CREATE");
  const more = ka ? "სხვა ჩანაწერები" : "Show more";
  const now = new Date();
  const stalled: Task[] = (production?.stalled ?? []).map((job) => ({
    href:
      job.pendingQuoteId && sales
        ? `/quotes/${job.pendingQuoteId}`
        : `/production/jobs/${job.id}`,
    label: job.jobNumber,
    detail: job.pendingQuoteId
      ? ka
        ? "ცვლილება დამტკიცებას ელოდება"
        : "Awaiting approval of a revised quote"
      : t("jobStatus.CUTTING_STOPPED"),
    urgent: true,
  }));
  const queue = production?.next ?? [];
  for (const job of queue) {
    if (job.shortage)
      stalled.push({
        href: `/production/jobs/${job.id}`,
        label: job.jobNumber,
        detail: ka
          ? "დაჯავშნილი მასალა არასაკმარისია"
          : "Insufficient reserved stock",
        urgent: true,
      });
  }
  function taskLabel(job: (typeof queue)[number]) {
    if (job.step === "deliver") return t("projectStage.DELIVERY");
    if (job.step === "install") return t("projectStage.INSTALLATION");
    if (job.step === "handover") return ka ? "ჩაბარება" : "Handover";
    if (job.step === "first")
      return ka ? "პირველი ფილის შემოწმება" : "Check the first tile";
    if (
      job.step === "pack" &&
      job.cureUntil &&
      Date.parse(job.cureUntil) > now.getTime()
    ) {
      const until = new Intl.DateTimeFormat(ka ? "ka-GE" : "en-GB", {
        timeZone: "Asia/Tbilisi",
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date(job.cureUntil));
      return (ka ? "გაშრობის დასრულება · " : "Curing ends · ") + until;
    }
    return phaseTitles(ka)[phase(job.step)] ?? t(`jobStatus.${job.status}`);
  }
  const jobs: Task[] = queue
    .filter((job) => !job.shortage)
    .map((job) => ({
      href: `/production/jobs/${job.id}`,
      label: [job.jobNumber, job.order?.orderNumber]
        .filter(Boolean)
        .join(" · "),
      detail: taskLabel(job),
    }));
  const ready: Task[] = (sales?.ready ?? []).map((order) => ({
    href: `/orders/${order.id}`,
    label: order.orderNumber,
    detail: order.customer?.displayName ?? t("orderStatus.READY"),
  }));
  const unavailable: Task[] = (stock?.unavailable ?? []).map((item) => ({
    href: `/inventory/slabs?materialId=${encodeURIComponent(item.id)}`,
    label: item.name,
    detail: ka ? "ხელმისაწვდომია 0 მ²" : "0 m² available",
  }));
  const replies: Task[] = (sales?.replies ?? []).map((q) => ({
    label: [q.quoteNumber, q.customer?.displayName].filter(Boolean).join(" · "),
    href: "/quotes/" + q.id,
    detail: replyLabel(q.clientReply!, ka),
    urgent: q.clientReply !== "CONFIRMED",
  }));
  const empty =
    !replies.length &&
    !stalled.length &&
    !jobs.length &&
    !ready.length &&
    !unavailable.length;
  const today = new Intl.DateTimeFormat(ka ? "ka-GE" : "en-GB", {
    timeZone: "Asia/Tbilisi",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(now);
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tbilisi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-[#193b36]">
            {ka ? "დღეს" : "Today"}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{today}</p>
        </div>
        {(canQuote || canReceive) && (
          <Link
            href={canQuote ? "/calculator" : "/inventory/slabs/new"}
            className="inline-flex items-center gap-2 rounded-lg bg-[#193b36] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#27584f]"
          >
            <Plus className="size-4" aria-hidden />
            {canQuote ? t("costing.newQuote") : t("inventory.newSlab")}
          </Link>
        )}
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(290px,35%)]">
        <div className="space-y-4">
          <WorkList
            title={ka ? "კლიენტების პასუხები" : "Client replies"}
            rows={replies}
            more={more}
          />
          <WorkList
            title={t("dashboard.needsAttention")}
            rows={stalled}
            more={more}
          />
          <WorkList
            title={
              ka
                ? "მზადაა ჩასაბარებლად"
                : "Orders ready for delivery or handover"
            }
            rows={ready}
            more={more}
          />
          <WorkList
            title={ka ? "წარმოების რიგი" : "Production queue"}
            rows={jobs}
            more={more}
          />
          <WorkList
            title={
              ka
                ? "თავისუფალი ფილები არ არის"
                : "Materials without available slabs"
            }
            rows={unavailable}
            more={more}
          />
          {empty && (
            <section className="space-y-3 rounded-xl border bg-white p-5 text-sm">
              {hasPermission(user.role, "AUDIT_VIEW") && !stock ? (
                <Link href="/settings/audit" className="font-medium underline">
                  {t("nav.audit")}
                </Link>
              ) : (
                <p>
                  {ka
                    ? "ამჟამად წარმოებისა და მარაგის რიგი ცარიელია."
                    : "No production or stock tasks are waiting."}
                </p>
              )}
              {hasPermission(user.role, "STAFF_MESSAGES") && (
                <Link
                  href="/messages"
                  className="block text-[#193b36] underline"
                >
                  {t("nav.messages")}
                </Link>
              )}
            </section>
          )}
        </div>

        {(production || sales || stock || tax) && (
          <aside className="space-y-4">
            <div className="divide-y overflow-hidden rounded-xl border bg-white">
              {sales && (
                <Shortcut
                  icon={ClipboardList}
                  href="/orders"
                  label={t("dashboard.openOrders")}
                  value={formatNumber(sales.count, locale)}
                />
              )}
              {production && (
                <Shortcut
                  icon={Factory}
                  href="/production/jobs"
                  label={t("dashboard.activeJobs")}
                  value={formatNumber(production.count, locale)}
                />
              )}
              {stock && (
                <>
                  <Shortcut
                    icon={Layers}
                    href="/inventory/slabs"
                    label={ka ? "ხელმისაწვდომი მარაგი" : "Available stock"}
                    value={`${formatNumber(stock.available._sum.remainingUsableAreaM2?.toString() ?? 0, locale)} m²`}
                  />
                  <Shortcut
                    icon={Layers}
                    href="/inventory/slabs?status=RESERVED"
                    label={t("dashboard.reserved")}
                    value={`${formatNumber(stock.reserved._sum.remainingUsableAreaM2?.toString() ?? 0, locale)} m²`}
                  />
                  <Shortcut
                    icon={ScanLine}
                    href="/inventory/scan"
                    label={t("inventory.scanSlab")}
                  />
                </>
              )}
              {hasPermission(user.role, "FINANCE_VIEW") && (
                <Shortcut
                  icon={Wallet}
                  href="/finance"
                  label={t("nav.finance")}
                />
              )}
            </div>
            {tax &&
              (tax.threshold.status !== "ok" || tax.returns.length > 0) && (
                <section className="rounded-xl border bg-white p-4 text-sm">
                  <h2 className="font-semibold">
                    <Link className="hover:underline" href="/finance/taxes">
                      {t("nav.taxReturns")}
                    </Link>
                  </h2>
                  {tax.threshold.status !== "ok" && (
                    <Link
                      href="/finance/taxes"
                      className="mt-3 block text-amber-900 hover:underline"
                    >
                      {t("dashboard.vatThreshold")} · {tax.threshold.percent}%
                    </Link>
                  )}
                  {tax.returns.map((item) => {
                    const overdue =
                      item.dueDate.toISOString().slice(0, 10) < day;
                    return (
                      <Link
                        key={item.id}
                        href="/finance/taxes"
                        className="mt-3 block hover:underline"
                      >
                        {t(`taxReturnType.${item.type}`)} · {item.period}
                        <span
                          className={
                            overdue
                              ? "block text-red-800"
                              : "block text-slate-600"
                          }
                        >
                          {overdue
                            ? t("dashboard.overdue")
                            : t("dashboard.due")}{" "}
                          · {formatDate(item.dueDate, locale)}
                        </span>
                      </Link>
                    );
                  })}
                </section>
              )}
          </aside>
        )}
      </div>
    </div>
  );
}
