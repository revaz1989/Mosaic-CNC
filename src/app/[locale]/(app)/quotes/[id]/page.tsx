import { notFound, redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, Printer } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { getQuote } from "@/server/services/quote.service";
import {snapshotInfo} from "@/lib/studio/price";
import {
  QuoteStatusControls,
  AcceptQuoteButton,
} from "@/components/crm/crm-forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";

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
  const studio=snapshotInfo(quote.calculationInput);

  const canManage = hasPermission(user.role, "QUOTES_ACCEPT");
  const canChangeQuoteStatus =
    (quote.status === "DRAFT" || quote.status === "SENT") && quote.orderCount === 0;
  const canAcceptQuote = quote.status === "DRAFT" || quote.status === "SENT";
  const money = (v: unknown) =>
    formatCurrency(String(v ?? "0"), quote.currency, locale);

  const lines = [
    { key: "materialCost", val: quote.materialCost },
    { key: "cuttingCost", val: quote.machineCost },
    { key: "labourCost", val: quote.labourCost },
    { key: "consumablesCost", val: quote.consumablesCost },
    { key: "overheadCost", val: quote.overheadCost },
    { key: "productionCost", val: quote.productionCost },
    { key: "marginAmount", val: Number(quote.quotedPrice) - Number(quote.productionCost) },
  ];

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div className="flex items-center gap-3">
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
          <a href={`/${locale}/quotes/${quote.id}/print`} target="_blank" rel="noreferrer">
            <Printer className="size-4" />
            {t("crm.printDocument")}
          </a>
        </Button>
      </div>

      {quote.title ? <p className="text-lg">{quote.title}</p> : null}
      {studio && <div className="rounded-lg border p-4">
        <b>Design Studio · {studio.quantity} × {studio.config.mm} mm · {studio.actual.toFixed(4)} m²</b>
        <p>{studio.materials.join(" · ")}</p>
        {hasPermission(user.role,"QUOTES_CREATE")&&<Link className="underline" href={"/calculator?quote="+quote.id}>{locale==="ka"?"მიმდინარე ფასებით გადათვლა":"Recalculate at current prices"}</Link>}
      </div>}

      {canManage && (canChangeQuoteStatus || canAcceptQuote) ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("crm.quoteActions")}</CardTitle>
          </CardHeader>
          <CardContent id="accept" className="flex flex-wrap items-center gap-4">
            {canChangeQuoteStatus ? (
              <QuoteStatusControls id={quote.id} locale={locale} current={quote.status} />
            ) : null}
            {canAcceptQuote ? (
              <AcceptQuoteButton id={quote.id} locale={locale} />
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
              <dt>{t("costing.price")}</dt>
              <dd className="text-[var(--color-primary)]">
                {money(quote.quotedPrice)}
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-sm text-[var(--color-muted-foreground)]">
            {t("costing.marginPercent")}: {quote.markupPercent.toString()}%
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
