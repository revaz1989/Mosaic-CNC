import { notFound, redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, Printer } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { getRevenueEntry } from "@/server/services/finance.service";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency, formatDate } from "@/lib/format";

export default async function RevenueInvoiceDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);

  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "FINANCE_VIEW")) {
    redirect(`/${locale}/dashboard`);
  }

  const [t, invoice] = await Promise.all([getTranslations(), getRevenueEntry(id)]);
  if (!invoice) notFound();

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/finance/revenue">
            <ArrowLeft className="size-4" />
            {t("common.back")}
          </Link>
        </Button>
        <h1 className="font-mono text-2xl font-bold">{invoice.docNumber}</h1>
        <Badge variant="secondary">{t(`financeStatus.${invoice.status}`)}</Badge>
        <Button asChild variant="outline" size="sm" className="ml-auto">
          <a href={`/${locale}/finance/revenue/${invoice.id}/print`} target="_blank" rel="noreferrer">
            <Printer className="size-4" />
            {t("invoice.print")}
          </a>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("invoice.officialInvoice")}</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-1 gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
            <div className="flex justify-between border-b border-[var(--color-border)] py-1">
              <dt className="text-[var(--color-muted-foreground)]">{t("invoice.date")}</dt>
              <dd>{formatDate(invoice.date, locale)}</dd>
            </div>
            <div className="flex justify-between border-b border-[var(--color-border)] py-1">
              <dt className="text-[var(--color-muted-foreground)]">{t("crm.customer")}</dt>
              <dd>
                {invoice.customer ? (
                  <Link
                    href={`/customers/${invoice.customer.id}`}
                    className="text-[var(--color-primary)] hover:underline"
                  >
                    {invoice.customer.displayName}
                  </Link>
                ) : (
                  "—"
                )}
              </dd>
            </div>
            <div className="flex justify-between border-b border-[var(--color-border)] py-1">
              <dt className="text-[var(--color-muted-foreground)]">{t("finance.order")}</dt>
              <dd>
                {invoice.order ? (
                  <Link
                    href={`/orders/${invoice.order.id}`}
                    className="font-mono text-[var(--color-primary)] hover:underline"
                  >
                    {invoice.order.orderNumber}
                  </Link>
                ) : (
                  "—"
                )}
              </dd>
            </div>
            <div className="flex justify-between border-b border-[var(--color-border)] py-1">
              <dt className="text-[var(--color-muted-foreground)]">{t("finance.description")}</dt>
              <dd className="text-right">{invoice.description ?? t("invoice.item")}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("finance.breakdown")}</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="flex flex-col gap-2 text-sm">
            <div className="flex justify-between border-b border-[var(--color-border)] pb-2">
              <dt className="text-[var(--color-muted-foreground)]">{t("invoice.subtotal")}</dt>
              <dd>{formatCurrency(invoice.netAmount.toString(), invoice.currency, locale)}</dd>
            </div>
            <div className="flex justify-between border-b border-[var(--color-border)] pb-2">
              <dt className="text-[var(--color-muted-foreground)]">
                {t("invoice.vat")} ({invoice.vatRate.toString()}%)
              </dt>
              <dd>{formatCurrency(invoice.vatAmount.toString(), invoice.currency, locale)}</dd>
            </div>
            <div className="flex justify-between pt-2 text-lg font-bold">
              <dt>{t("invoice.total")}</dt>
              <dd className="text-[var(--color-primary)]">
                {formatCurrency(invoice.grossAmount.toString(), invoice.currency, locale)}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}
