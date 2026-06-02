import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, Printer } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import {
  listRevenue,
  orderRevenuePrefill,
} from "@/server/services/finance.service";
import { customerOptions } from "@/server/services/customer.service";
import { listOrders } from "@/server/services/order.service";
import { getTaxSettings } from "@/server/services/settings.service";
import { NewRevenueForm } from "@/components/finance/finance-forms";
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

export default async function RevenuePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;

  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "FINANCE_VIEW")) {
    redirect(`/${locale}/dashboard`);
  }
  const canManage = hasPermission(user.role, "FINANCE_MANAGE");

  let prefill:
    | { customerId?: string | null; orderId?: string | null; netAmount?: string }
    | undefined;
  if (canManage && typeof sp.orderId === "string" && sp.orderId) {
    try {
      prefill = await orderRevenuePrefill(sp.orderId);
    } catch {
      prefill = undefined;
    }
  }

  const [t, settings, customers, orders, entries] = await Promise.all([
    getTranslations(),
    getTaxSettings(),
    customerOptions(),
    listOrders(),
    listRevenue(),
  ]);
  const cur = settings.currency;
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/finance">
            <ArrowLeft className="size-4" />
            {t("common.back")}
          </Link>
        </Button>
        <h1 className="text-2xl font-bold">{t("finance.revenue")}</h1>
      </div>

      {canManage ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("finance.recordRevenue")}</CardTitle>
          </CardHeader>
          <CardContent>
            <NewRevenueForm
              locale={locale}
              today={today}
              defaultVatRate={settings.vatRate}
              customers={customers.map((c) => ({ id: c.id, label: c.displayName }))}
              orders={orders.map((o) => ({ id: o.id, label: o.orderNumber }))}
              prefill={prefill}
            />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="pt-6">
          {entries.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("finance.noRevenue")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("finance.date")}</TableHead>
                  <TableHead>{t("finance.docNumber")}</TableHead>
                  <TableHead>{t("crm.customer")}</TableHead>
                  <TableHead className="text-right">{t("finance.netAmount")}</TableHead>
                  <TableHead className="text-right">{t("finance.vat")}</TableHead>
                  <TableHead className="text-right">{t("finance.gross")}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="whitespace-nowrap text-[var(--color-muted-foreground)]">
                      {formatDate(e.date, locale)}
                    </TableCell>
                    <TableCell className="font-mono">
                      <Link
                        href={`/finance/revenue/${e.id}`}
                        className="text-[var(--color-primary)] hover:underline"
                      >
                        {e.docNumber}
                      </Link>
                    </TableCell>
                    <TableCell>
                      {e.customer?.displayName ??
                        e.order?.orderNumber ??
                        e.description ??
                        "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatCurrency(e.netAmount.toString(), cur, locale)}
                    </TableCell>
                    <TableCell className="text-right text-[var(--color-muted-foreground)]">
                      {formatCurrency(e.vatAmount.toString(), cur, locale)}
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      {formatCurrency(e.grossAmount.toString(), cur, locale)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button asChild variant="ghost" size="sm">
                        <a
                          href={`/${locale}/finance/revenue/${e.id}/print`}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`${t("invoice.print")} ${e.docNumber}`}
                        >
                          <Printer className="size-4" />
                        </a>
                      </Button>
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
