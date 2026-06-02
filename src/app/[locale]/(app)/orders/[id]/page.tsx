import { notFound, redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, FileText, Printer } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { getOrder } from "@/server/services/order.service";
import { JobStatusBadge } from "@/components/production/job-status-badge";
import {
  OrderStatusControls,
  CreateJobFromOrderButton,
  CreateInvoiceFromOrderForm,
} from "@/components/crm/crm-forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency, formatDate } from "@/lib/format";

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);

  const user = await getCurrentUser();
  if (
    !user ||
    (!hasPermission(user.role, "QUOTES_VIEW") &&
      !hasPermission(user.role, "JOBS_MANAGE"))
  ) {
    redirect(`/${locale}/dashboard`);
  }

  const [t, order] = await Promise.all([getTranslations(), getOrder(id)]);
  if (!order) notFound();

  const canManageSales = hasPermission(user.role, "QUOTES_ACCEPT");
  const canManageJobs = hasPermission(user.role, "JOBS_MANAGE");
  const canViewFinance = hasPermission(user.role, "FINANCE_VIEW");
  const canManageFinance = hasPermission(user.role, "FINANCE_MANAGE");
  const today = new Date().toISOString().slice(0, 10);
  const invoice = order.revenues[0];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/orders">
            <ArrowLeft className="size-4" />
            {t("common.back")}
          </Link>
        </Button>
        <h1 className="font-mono text-2xl font-bold">{order.orderNumber}</h1>
        <Badge variant="secondary">{t(`orderStatus.${order.status}`)}</Badge>
        {order.customer ? (
          <Link
            href={`/customers/${order.customer.id}`}
            className="text-sm text-[var(--color-primary)] hover:underline"
          >
            {order.customer.displayName}
          </Link>
        ) : null}
        {order.quote ? (
          <span className="text-sm text-[var(--color-muted-foreground)]">
            {order.quote.quoteNumber} ·{" "}
            {formatCurrency(order.quote.quotedPrice.toString(), order.quote.currency, locale)}
          </span>
        ) : null}
      </div>

      {canManageSales ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("crm.orderStatus")}</CardTitle>
          </CardHeader>
          <CardContent>
            <OrderStatusControls id={order.id} locale={locale} current={order.status} />
          </CardContent>
        </Card>
      ) : null}

      {(canViewFinance && invoice) || canManageFinance ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("invoice.officialInvoice")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3">
            {invoice ? (
              <>
                <div className="mr-auto">
                  <p className="font-mono text-lg font-semibold">{invoice.docNumber}</p>
                  <p className="text-sm text-[var(--color-muted-foreground)]">
                    {formatDate(invoice.date, locale)} ·{" "}
                    {formatCurrency(invoice.grossAmount.toString(), invoice.currency, locale)}
                  </p>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link href={`/finance/revenue/${invoice.id}`}>
                    <FileText className="size-4" />
                    {t("invoice.view")}
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <a
                    href={`/${locale}/finance/revenue/${invoice.id}/print`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Printer className="size-4" />
                    {t("invoice.print")}
                  </a>
                </Button>
              </>
            ) : canManageFinance ? (
              <CreateInvoiceFromOrderForm
                orderId={order.id}
                locale={locale}
                today={today}
              />
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between gap-3">
            <span>{t("crm.productionJobs")}</span>
            {canManageJobs ? (
              <CreateJobFromOrderButton orderId={order.id} locale={locale} />
            ) : null}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {order.jobs.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("production.noJobs")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("production.jobNumber")}</TableHead>
                  <TableHead>{t("common.status")}</TableHead>
                  <TableHead>{t("common.createdAt")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {order.jobs.map((j) => (
                  <TableRow key={j.id}>
                    <TableCell className="font-mono">
                      <Link href={`/production/jobs/${j.id}`} className="text-[var(--color-primary)] hover:underline">
                        {j.jobNumber}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <JobStatusBadge status={j.status} label={t(`jobStatus.${j.status}`)} />
                    </TableCell>
                    <TableCell className="text-[var(--color-muted-foreground)]">
                      {formatDate(j.createdAt, locale)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
