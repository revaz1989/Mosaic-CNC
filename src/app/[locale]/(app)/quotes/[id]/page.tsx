import { RevisionTrail, Specification } from "@/components/crm/specification";
import { payable, publicDesign } from "@/lib/commercial";
import { notFound, redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, Printer } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { getQuote } from "@/server/services/quote.service";
import { snapshotInfo } from "@/lib/studio/price";
import {
  QuoteStatusControls,
  AcceptQuoteButton,
} from "@/components/crm/crm-forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { readyForApproval, replyLabel } from "@/lib/client-reply";
import { formatCurrency, formatDateTime } from "@/lib/format";

export default async function QuoteDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);

  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "QUOTES_VIEW")) {
    redirect(`/${locale}/dashboard`);
  }

  const [t, quote] = await Promise.all([getTranslations(), getQuote(id)]);
  if (!quote) notFound();
  const studio = snapshotInfo(quote.calculationInput);

  const ka = locale === "ka";
  const canApprove = hasPermission(user.role, "QUOTES_ACCEPT");
  const hasPortal = !!quote.customer?.portalUsers.length;
  const canManage =
    hasPermission(user.role, "QUOTES_CREATE") &&
    !quote.nextQuote &&
    !(
      quote.orderStatus &&
      ["COMPLETED", "CANCELLED"].includes(quote.orderStatus)
    );
  const totals = payable(quote);
  const margin =
    totals.net > 0
      ? (100 * (totals.net - Number(quote.productionCost))) / totals.net
      : 0;
  const canChangeQuoteStatus =
    (!quote.clientReply || canApprove) &&
    (quote.status === "DRAFT" || quote.status === "SENT") &&
    quote.orderCount === 0;
  const canAcceptQuote =
    canApprove &&
    readyForApproval(quote.clientReply, hasPortal) &&
    (quote.status === "DRAFT" || quote.status === "SENT");
  const money = (v: unknown) =>
    formatCurrency(String(v ?? "0"), quote.currency, locale);

  const lines = [
    { key: "materialCost", val: quote.materialCost },
    { key: "cuttingCost", val: quote.machineCost },
    { key: "labourCost", val: quote.labourCost },
    { key: "consumablesCost", val: quote.consumablesCost },
    { key: "overheadCost", val: quote.overheadCost },
    { key: "productionCost", val: quote.productionCost },
    {
      key: "marginAmount",
      val: Number(quote.quotedPrice) - Number(quote.productionCost),
    },
  ];

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/quotes">
            <ArrowLeft className="size-4" />
            {t("common.back")}
          </Link>
        </Button>
        <h1 className="font-mono text-2xl font-bold">{quote.quoteNumber}</h1>
        <Badge variant="secondary">{t(`quoteStatus.${quote.status}`)}</Badge>
        {quote.customer ? (
          <Link
            href={`/customers/${quote.customer.id}`}
            className="text-sm text-[var(--color-primary)] hover:underline"
          >
            {quote.customer.displayName}
          </Link>
        ) : null}
        <Button asChild variant="outline" size="sm" className="ml-auto">
          <a
            href={`/${locale}/quotes/${quote.id}/print`}
            target="_blank"
            rel="noreferrer"
          >
            <Printer className="size-4" />
            {t("crm.printDocument")}
          </a>
        </Button>
      </div>

      {quote.title ? <p className="text-lg">{quote.title}</p> : null}
      {quote.clientReply && hasPermission(user.role, "QUOTES_CREATE") && (
        <section className="space-y-2 rounded-xl border bg-stone-50 p-4 text-sm">
          <strong>
            {replyLabel(quote.clientReply, ka)} · V{quote.revision}
          </strong>
          {quote.repliedAt && (
            <span className="ml-2 text-slate-600">
              {formatDateTime(quote.repliedAt, locale)}
            </span>
          )}
          {quote.clientNote && (
            <p className="whitespace-pre-wrap break-words">
              {quote.clientNote}
            </p>
          )}
          {canManage && quote.status === "SENT" && (
            <p>
              {quote.clientReply === "CONFIRMED"
                ? ka
                  ? "საბოლოო დამტკიცება შეუძლია მხოლოდ ადმინისტრატორს."
                  : "Only an administrator can give final approval."
                : quote.clientReply === "CHANGES"
                  ? ka
                    ? "მოამზადეთ ახალი ვერსია და გაუგზავნეთ კლიენტს."
                    : "Prepare a revised quote and send it to the client."
                  : ka
                    ? "ამ ვერსიის დამტკიცება დაბლოკილია. ადმინისტრატორს შეუძლია დახუროს შეთავაზება."
                    : "Approval is blocked. An administrator can close this quotation."}
            </p>
          )}
        </section>
      )}
      {canManage &&
        !quote.clientReply &&
        hasPortal &&
        ["DRAFT", "SENT"].includes(quote.status) && (
          <p className="rounded-lg bg-amber-50 p-3 text-sm">
            {quote.status === "DRAFT"
              ? ka
                ? "აირჩიეთ „გაგზავნილი“, რომ კლიენტმა პორტალზე შეთავაზება ნახოს და უპასუხოს."
                : "Select Sent to share this quotation in the client portal."
              : ka
                ? "ველოდებით კლიენტის პასუხს. შემდეგ შეთავაზებას ადმინისტრატორი დაამტკიცებს."
                : "Waiting for the client’s confirmation before administrator approval."}
          </p>
        )}
      <Card>
        <CardContent className="space-y-4 pt-5">
          <Specification
            design={publicDesign(
              quote.calculationInput,
              quote.calculationOutput,
            )}
            locale={locale}
            currency={quote.currency}
          />
          <RevisionTrail
            history={quote.history}
            selected={quote.id}
            locale={locale}
          />
          <div className="flex flex-wrap gap-3">
            {quote.orderId && (
              <Button asChild>
                <Link href={"/orders/" + quote.orderId}>
                  {ka ? "შეკვეთის ბარათი" : "Order card"}
                </Link>
              </Button>
            )}
            {studio &&
              canManage &&
              (["DRAFT", "SENT", "ACCEPTED"].includes(quote.status) ||
                quote.amendmentOrderId) && (
                <Button variant="outline" asChild>
                  <Link href={"/calculator?quote=" + quote.id}>
                    {ka
                      ? "ახალი ვერსია · გადათვლა"
                      : "Revise at current prices"}
                  </Link>
                </Button>
              )}
            {studio && hasPermission(user.role, "QUOTES_CREATE") && (
              <Button asChild variant="outline">
                <Link href={"/calculator?copy=" + quote.id}>
                  {ka ? "ასლი ახალი შეკვეთისთვის" : "Copy for new order"}
                </Link>
              </Button>
            )}
          </div>
          {quote.nextQuote && (
            <p className="text-sm">
              {ka
                ? "ამ ვერსიას მოჰყვა ახალი შეთავაზება"
                : "Superseded by a newer quotation"}{" "}
              · V{quote.nextQuote.revision}
            </p>
          )}
          {quote.amendmentOrderId &&
            !quote.nextQuote &&
            quote.status !== "ACCEPTED" && (
              <p className="text-sm">
                {ka
                  ? "წარმოება შეჩერებულია. დამტკიცება განაახლებს ამავე პროექტს მომზადების ეტაპიდან. წინა ხარჯები და ისტორია შენარჩუნდება."
                  : "Production on hold. Approval restarts preparation on this project and retains previous consumption and history."}
              </p>
            )}
        </CardContent>
      </Card>

      {canManage && (canChangeQuoteStatus || canAcceptQuote) ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("crm.quoteActions")}</CardTitle>
          </CardHeader>
          <CardContent
            id="accept"
            className="flex flex-wrap items-center gap-4"
          >
            {canChangeQuoteStatus ? (
              <QuoteStatusControls
                id={quote.id}
                locale={locale}
                current={quote.status}
              />
            ) : null}
            {canAcceptQuote ? (
              <AcceptQuoteButton
                id={quote.id}
                locale={locale}
                amendment={!!quote.amendmentOrderId}
              />
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{t("costing.breakdown")}</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="flex flex-col gap-2">
            {lines.map((l) => (
              <div
                key={l.key}
                className="flex justify-between border-b border-[var(--color-border)] pb-2 text-sm"
              >
                <dt className="text-[var(--color-muted-foreground)]">
                  {t(`costing.${l.key}`)}
                </dt>
                <dd className="font-medium">{money(l.val)}</dd>
              </div>
            ))}
            <div className="flex justify-between pt-2 text-lg font-bold">
              <dt>{ka ? "დღგ-ის გარეშე" : "Net price"}</dt>
              <dd className="text-[var(--color-primary)]">
                {money(quote.quotedPrice)}
              </dd>
            </div>
            {studio && (
              <>
                <div className="flex justify-between text-sm">
                  <dt>
                    {ka ? "დღგ" : "VAT"} · {studio.vat}%
                  </dt>
                  <dd>{money(totals.vat)}</dd>
                </div>
                <div className="flex justify-between text-lg font-bold">
                  <dt>{ka ? "გადასახდელი" : "Total payable"}</dt>
                  <dd>{money(totals.total)}</dd>
                </div>
              </>
            )}
          </dl>
          <p className="mt-3 text-sm text-[var(--color-muted-foreground)]">
            {ka ? "ფასნამატი" : "Markup"} {quote.markupPercent.toString()}% ·{" "}
            {ka ? "მარჟა" : "Gross margin"} {margin.toFixed(2)}%
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
