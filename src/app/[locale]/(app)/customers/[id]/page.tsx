import { shortId } from "@/lib/contact-search";
import { payable } from "@/lib/commercial";
import { notFound, redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { getCustomer } from "@/server/services/customer.service";
import { deleteCustomerAction } from "@/server/actions/crm";
import { DeleteButton } from "@/components/shared/delete-button";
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

export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);

  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "CUSTOMERS_VIEW")) {
    redirect(`/${locale}/dashboard`);
  }

  const [t, customer] = await Promise.all([getTranslations(), getCustomer(id)]);
  if (!customer) notFound();
  const canManage = hasPermission(user.role, "CUSTOMERS_MANAGE");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/customers">
            <ArrowLeft className="size-4" />
            {t("common.back")}
          </Link>
        </Button>
        <h1 className="text-2xl font-bold">{customer.displayName}</h1>
        {canManage && (
          <Button asChild size="sm">
            <Link href={"/calculator?customer=" + customer.id}>
              {locale === "ka" ? "ახალი შეთავაზება" : "New quotation"}
            </Link>
          </Button>
        )}
        {user.role === "ADMIN" && (
          <Link
            className="text-sm underline"
            href={"/portal?customer=" + customer.id}
          >
            {locale === "ka" ? "კლიენტის ხედის ნახვა" : "Preview client portal"}
          </Link>
        )}
        {customer.isEdited ? (
          <Badge variant="outline">{t("common.edited")}</Badge>
        ) : null}
        {canManage ? (
          <DeleteButton
            action={deleteCustomerAction}
            id={customer.id}
            locale={locale}
            label={customer.displayName}
            redirectTo="customers"
          />
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("crm.contactDetails")}</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 gap-4 md:grid-cols-3">
            <Detail label="ID" value={shortId(customer)} />
            <Detail
              label={locale === "ka" ? "სისტემური ID" : "System ID"}
              value={customer.id}
            />
            <Detail label={t("crm.contactName")} value={customer.contactName} />
            <Detail label={t("inventory.phone")} value={customer.phone} />
            <Detail label={t("inventory.email")} value={customer.email} />
            <Detail label={t("inventory.address")} value={customer.address} />
            <Detail label={t("common.notes")} value={customer.notes} />
            {customer.isEdited ? (
              <Detail label={t("common.editNote")} value={customer.editNote} />
            ) : null}
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("nav.quotes")}</CardTitle>
        </CardHeader>
        <CardContent>
          {customer.quotes.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("costing.noQuotes")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("costing.quoteNumber")}</TableHead>
                  <TableHead>{t("costing.quoteTitle")}</TableHead>
                  <TableHead>{t("common.status")}</TableHead>
                  <TableHead className="text-right">
                    {t("costing.price")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {customer.quotes.map((q) => (
                  <TableRow key={q.id}>
                    <TableCell className="font-mono">
                      <Link
                        href={`/quotes/${q.id}`}
                        className="text-[var(--color-primary)] hover:underline"
                      >
                        {q.quoteNumber} · V{q.revision}
                      </Link>
                    </TableCell>
                    <TableCell>{q.title ?? "—"}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        {t(`quoteStatus.${q.status}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {formatCurrency(
                        String(payable(q).total),
                        q.currency,
                        locale,
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("nav.orders")}</CardTitle>
        </CardHeader>
        <CardContent>
          {customer.orders.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("crm.noOrders")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("crm.orderNumber")}</TableHead>
                  <TableHead>{t("common.status")}</TableHead>
                  <TableHead>{t("common.createdAt")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {customer.orders.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell className="font-mono">
                      <Link
                        href={`/orders/${o.id}`}
                        className="text-[var(--color-primary)] hover:underline"
                      >
                        {o.orderNumber}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        {t(`orderStatus.${o.status}`)}
                      </Badge>
                    </TableCell>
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

function Detail({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs uppercase tracking-wide text-[var(--color-muted-foreground)]">
        {label}
      </dt>
      <dd className="text-sm">{value || "—"}</dd>
    </div>
  );
}
