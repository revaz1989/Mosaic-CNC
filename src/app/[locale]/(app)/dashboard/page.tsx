import { ProjectMini, type Art } from "@/components/production/project-mini";
import { dashboardArt } from "@/server/services/production.service";
import "./today.css";
import {
  CircleAlert,
  MessagesSquare,
  PackageCheck,
  Boxes,
  Truck,
} from "lucide-react";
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
  stage?: number;
  art?: Art;
};

function WorkList({
  title,
  icon: Icon,
  alert = false,
  rows,
  more,
}: {
  title: string;
  icon: LucideIcon;
  alert?: boolean;
  rows: Task[];
  more: string;
}) {
  if (!rows.length) return null;
  const items = rows.map(({ href, label, detail, urgent, stage, art }) => (
    <li key={href}>
      <Link href={href} className="td-row group">
        {art && <ProjectMini art={art} />}
        <span className="td-copy">
          <span className="td-id">{label}</span>
          <span className={urgent ? "td-urgent" : "td-detail"}>{detail}</span>
        </span>
        {stage !== undefined && (
          <span className="td-track" aria-hidden>
            {[0, 1, 2, 3, 4].map((i) => (
              <i
                key={i}
                className={i < stage ? "past" : i === stage ? "current" : ""}
              />
            ))}
          </span>
        )}{" "}
        <ArrowRight
          className="size-4 shrink-0 text-slate-500 group-hover:text-[#193b36]"
          aria-hidden
        />
      </Link>
    </li>
  ));

  return (
    <section className={alert ? "td-panel td-alert" : "td-panel"}>
      <h2>
        <Icon size={19} aria-hidden />
        {title}
        <b>{items.length}</b>
      </h2>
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
  const Target = href.startsWith("#") ? "a" : Link;
  return (
    <Target href={href} className="td-short">
      <Icon className="size-4 text-[#193b36]" aria-hidden />
      {label}
      <span className="td-value">
        {value ?? <ArrowRight className="size-4" aria-hidden />}
      </span>
    </Target>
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
  const artwork =
    production && (production.stalled.length || production.next.length)
      ? await dashboardArt(
          [...production.stalled, ...production.next].map((j) => j.id),
        )
      : null;
  const stalled: Task[] = (production?.stalled ?? []).map((job) => ({
    href:
      job.pendingQuoteId && sales
        ? `/quotes/${job.pendingQuoteId}`
        : `/production/jobs/${job.id}`,
    art: artwork?.get(job.id),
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
        art: artwork?.get(job.id),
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
      art: artwork?.get(job.id),
      stage: phase(job.step),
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

  const free = Number(stock?.available._sum.remainingUsableAreaM2 ?? 0);
  const held = Number(stock?.reserved._sum.remainingUsableAreaM2 ?? 0);
  const ratio = free + held ? (100 * free) / (free + held) : 0;
  const area = (n: number) => formatNumber(n, locale) + (ka ? " მ²" : " m²");
  const side = stock || tax || hasPermission(user.role, "FINANCE_VIEW");
  return (
    <div className="td-page">
      <header className="td-head">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-[#193b36]">
            {ka ? "დღეს" : "Today"}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{today}</p>
        </div>
        {(canQuote || canReceive) && (
          <Link
            href={canQuote ? "/calculator" : "/inventory/slabs/new"}
            className="td-new"
          >
            <Plus className="size-4" aria-hidden />
            {canQuote ? t("costing.newQuote") : t("inventory.newSlab")}
          </Link>
        )}
      </header>

      {(sales || production) && (
        <div className="td-metrics">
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
          {sales && (
            <Shortcut
              icon={MessagesSquare}
              href={replies.length ? "#replies" : "/quotes"}
              label={ka ? "კლიენტების პასუხები" : "Client replies"}
              value={formatNumber(replies.length, locale)}
            />
          )}
          {sales && (
            <Shortcut
              icon={Truck}
              href={ready.length ? "#ready" : "/orders"}
              label={ka ? "ჩასაბარებელი" : "Ready for handover"}
              value={formatNumber(ready.length, locale)}
            />
          )}
        </div>
      )}
      <div className={side ? "td-layout" : "td-stack"}>
        <div className="td-stack">
          <WorkList
            alert
            icon={CircleAlert}
            title={t("dashboard.needsAttention")}
            rows={stalled}
            more={more}
          />
          <WorkList
            icon={Factory}
            title={ka ? "წარმოების რიგი" : "Production queue"}
            rows={jobs}
            more={more}
          />
          {replies.length > 0 && (
            <div id="replies">
              <WorkList
                icon={MessagesSquare}
                title={ka ? "კლიენტების პასუხები" : "Client replies"}
                rows={replies}
                more={more}
              />
            </div>
          )}
          {ready.length > 0 && (
            <div id="ready">
              <WorkList
                icon={PackageCheck}
                title={
                  ka
                    ? "მზადაა ჩასაბარებლად"
                    : "Orders ready for delivery or handover"
                }
                rows={ready}
                more={more}
              />
            </div>
          )}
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

        {side && (
          <aside className="td-stack">
            {stock && (
              <section className="td-panel">
                <h2>
                  <Boxes size={19} aria-hidden />
                  {ka ? "ქვის მარაგი" : "Stone inventory"}
                </h2>
                <div className="td-stock">
                  <div
                    className="td-ring"
                    style={{
                      background:
                        free + held
                          ? `conic-gradient(#64783f ${ratio}%,#d3ae7e 0)`
                          : "#e6ebe9",
                    }}
                  >
                    <div>
                      <strong>
                        {free + held ? Math.round(ratio) + "%" : "—"}
                      </strong>
                      {ka ? "თავისუფალი" : "Available"}
                    </div>
                  </div>
                  <div>
                    <Shortcut
                      icon={Layers}
                      href="/inventory/slabs"
                      label={ka ? "თავისუფალი" : "Available"}
                      value={area(free)}
                    />
                    <Shortcut
                      icon={Layers}
                      href="/inventory/slabs?status=RESERVED"
                      label={t("dashboard.reserved")}
                      value={area(held)}
                    />
                  </div>
                </div>
                <p className="td-note">
                  {ka
                    ? "თავისუფალი მარაგიდან ნარჩენია"
                    : "Remnants within available stock"}{" "}
                  ·{" "}
                  {area(Number(stock.remnants._sum.remainingUsableAreaM2 ?? 0))}
                </p>
              </section>
            )}
            {(stock || hasPermission(user.role, "FINANCE_VIEW")) && (
              <div className="td-panel">
                {stock && (
                  <Shortcut
                    icon={ScanLine}
                    href="/inventory/scan"
                    label={t("inventory.scanSlab")}
                  />
                )}
                {hasPermission(user.role, "FINANCE_VIEW") && (
                  <Shortcut
                    icon={Wallet}
                    href="/finance"
                    label={t("nav.finance")}
                  />
                )}
              </div>
            )}
            <WorkList
              icon={Layers}
              title={
                ka
                  ? "თავისუფალი ფილები არ არის"
                  : "Materials without available slabs"
              }
              rows={unavailable}
              more={more}
            />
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
