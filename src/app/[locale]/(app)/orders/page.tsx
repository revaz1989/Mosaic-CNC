import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Plus } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { listOrders } from "@/server/services/order.service";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate } from "@/lib/format";

export default async function OrdersPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "QUOTES_VIEW")) {
    redirect(`/${locale}/dashboard`);
  }

  const [t, orders] = await Promise.all([getTranslations(), listOrders()]);
  const canCreate = hasPermission(user.role, "QUOTES_CREATE");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t("nav.orders")}</h1>
        {canCreate ? (
          <Button asChild>
            <Link href="/calculator">
              <Plus className="size-4" />
              {t("costing.newQuote")}
            </Link>
          </Button>
        ) : null}
      </div>
      <Card>
        <CardContent className="pt-6">
          {orders.length === 0 ? (
            <div className="flex flex-col items-start gap-3">
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {t("crm.noOrders")}
              </p>
              <p className="max-w-prose text-sm">{t("crm.ordersFlowHint")}</p>
              {canCreate ? (
                <div className="flex gap-2">
                  <Button asChild size="sm">
                    <Link href="/calculator">{t("costing.newQuote")}</Link>
                  </Button>
                  <Button asChild size="sm" variant="outline">
                    <Link href="/quotes">{t("nav.quotes")}</Link>
                  </Button>
                </div>
              ) : null}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("crm.orderNumber")}</TableHead>
                  <TableHead>{t("crm.customer")}</TableHead>
                  <TableHead>{t("common.status")}</TableHead>
                  <TableHead className="text-right">{t("nav.jobs")}</TableHead>
                  <TableHead>{t("common.createdAt")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell className="font-mono">
                      <Link href={`/orders/${o.id}`} className="text-[var(--color-primary)] hover:underline">
                        {o.orderNumber}
                      </Link>
                    </TableCell>
                    <TableCell>{o.customer?.displayName ?? "—"}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{t(`orderStatus.${o.status}`)}</Badge>
                    </TableCell>
                    <TableCell className="text-right">{o._count.jobs}</TableCell>
                    <TableCell className="text-[var(--color-muted-foreground)]">
                      {formatDate(o.createdAt, locale)}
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
