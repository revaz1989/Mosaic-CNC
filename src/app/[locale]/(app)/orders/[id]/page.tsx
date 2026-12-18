import { RevisionTrail, Specification } from "@/components/crm/specification";
import { payable, publicDesign } from "@/lib/commercial";
import {
  nextStep,
  phase,
  phaseTitles,
  readWorkflow,
} from "@/lib/production/workflow";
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
  if (!user || !hasPermission(user.role, "QUOTES_VIEW")) {
    redirect(`/${locale}/dashboard`);
  }

  const [t, order] = await Promise.all([getTranslations(), getOrder(id)]);
  if (!order) notFound();

  const canManageSales = hasPermission(user.role, "QUOTES_CREATE");
  const canManageJobs = hasPermission(user.role, "JOBS_MANAGE");
  const canViewFinance = hasPermission(user.role, "FINANCE_VIEW");
  const canManageFinance = hasPermission(user.role, "FINANCE_MANAGE");
  const today = new Date().toISOString().slice(0, 10);
  const invoice = order.revenues[0];
  const job = order.jobs[0];
  const current = job
    ? phase(nextStep(job.status, readWorkflow(job.workflow)))
    : -1;
  const pendingId = job?.pendingQuoteId;
  const quote = order.quote;
  const ka = locale === "ka";
  const canAmend =
    canManageSales &&
    !!quote &&
    !["COMPLETED", "CANCELLED"].includes(order.status) &&
    !!job;
  const latest = order.history.at(-1);
  const invoiced = order.revenues.reduce(
    (sum, r) => sum + Number(r.grossAmount),
    0,
  );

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
        {quote && (
          <span className="ml-auto text-lg font-semibold">
            {formatCurrency(
              String(payable(quote).total),
              quote.currency,
              locale,
            )}
          </span>
        )}
      </div>

      {pendingId && (
        <div className="rounded-lg border border-amber-400 p-4" role="status">
          <strong>
            {ka
              ? "ცვლილების გამო წარმოება შეჩერებულია"
              : "Production on hold for a revision"}
          </strong>
          {" · "}
          <Link className="underline" href={"/quotes/" + pendingId}>
            {ka ? "ახალი ვერსიის განხილვა" : "Review revision"} V
            {latest?.revision}
          </Link>
          <p className="mt-1 text-sm">
            {ka
              ? "განახლებული შეთავაზების დამტკიცებით შეიცვლება იმავე პროექტის დავალება. ხელახლა გადაამოწმე მარაგი, CAM და უკვე დამზადებული რაოდენობა."
              : "Approval updates this project. Recheck stock, CAM and any work already produced."}
          </p>
        </div>
      )}
      <Card>
        <CardContent className="space-y-5 pt-5">
          {quote && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Link
                  href={"/quotes/" + quote.id}
                  className="font-semibold underline"
                >
                  {quote.title || quote.quoteNumber} · V{quote.revision}
                </Link>
                {canAmend &&
                  !pendingId &&
                  publicDesign(
                    quote.calculationInput,
                    quote.calculationOutput,
                  ) && (
                    <Button size="sm" variant="outline" asChild>
                      <Link href={"/calculator?quote=" + quote.id}>
                        {ka ? "ახალი ვერსია" : "Revise order"}
                      </Link>
                    </Button>
                  )}
              </div>
              <Specification
                design={publicDesign(
                  quote.calculationInput,
                  quote.calculationOutput,
                )}
                currency={quote.currency}
                locale={locale}
              />
              <RevisionTrail
                history={order.history}
                locale={locale}
                selected={quote.id}
              />
            </>
          )}
          {job && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <b>
                  {job.jobNumber} · {t("jobStatus." + job.status)}
                </b>
                {hasPermission(user.role, "JOBS_VIEW") && (
                  <Button asChild size="sm">
                    <Link href={"/production/jobs/" + job.id}>
                      {ka ? "პროექტის გახსნა" : "Open project"}
                    </Link>
                  </Button>
                )}
              </div>
              <ol className="grid grid-cols-2 gap-2 md:grid-cols-4">
                {phaseTitles(ka).map((label, i) => (
                  <li
                    key={label}
                    aria-current={i === current ? "step" : undefined}
                    className="rounded-md border p-3 text-sm aria-[current=step]:border-[var(--color-primary)] aria-[current=step]:font-semibold"
                  >
                    {i < current ? "✓" : i + 1} · {label}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </CardContent>
      </Card>
      {canManageSales && !job ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("crm.orderStatus")}</CardTitle>
          </CardHeader>
          <CardContent>
            <OrderStatusControls
              id={order.id}
              locale={locale}
              current={order.status}
            />
          </CardContent>
        </Card>
      ) : null}

      {(canViewFinance && invoice) || canManageFinance ? (
        <Card>
          <CardHeader>
            <CardTitle id="invoice">{t("invoice.officialInvoice")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3">
            {invoice &&
              quote &&
              Math.abs(invoiced - payable(quote).total) > 0.005 && (
                <p
                  role="status"
                  className="w-full rounded border border-amber-500 p-3 text-sm"
                >
                  {ka
                    ? "ინვოისის თანხა და მიმდინარე ვერსიის ფასი განსხვავდება. საჭიროა ბუღალტრის შემოწმება."
                    : "Invoice and current revision totals differ. Accounting review required."}
                </p>
              )}
            {invoice ? (
              <>
                <div className="mr-auto">
                  <p className="font-mono text-lg font-semibold">
                    {invoice.docNumber}
                  </p>
                  <p className="text-sm text-[var(--color-muted-foreground)]">
                    {formatDate(invoice.date, locale)} ·{" "}
                    {formatCurrency(
                      invoice.grossAmount.toString(),
                      invoice.currency,
                      locale,
                    )}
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
            ) : canManageFinance &&
              !pendingId &&
              order.status !== "CANCELLED" ? (
              <CreateInvoiceFromOrderForm
                orderId={order.id}
                locale={locale}
                today={today}
              />
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {order.jobs.length !== 1 && hasPermission(user.role, "JOBS_VIEW") && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between gap-3">
              <span>{t("crm.productionJobs")}</span>
              {canManageJobs && !job ? (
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
                        <Link
                          href={`/production/jobs/${j.id}`}
                          className="text-[var(--color-primary)] hover:underline"
                        >
                          {j.jobNumber}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <JobStatusBadge
                          status={j.status}
                          label={t(`jobStatus.${j.status}`)}
                        />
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
      )}
    </div>
  );
}
