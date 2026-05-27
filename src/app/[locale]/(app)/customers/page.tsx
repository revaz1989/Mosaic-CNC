import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Plus } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { listCustomers } from "@/server/services/customer.service";
import { deleteCustomerAction } from "@/server/actions/crm";
import { DeleteButton } from "@/components/shared/delete-button";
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

export default async function CustomersPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "CUSTOMERS_VIEW")) {
    redirect(`/${locale}/dashboard`);
  }

  const [t, customers] = await Promise.all([getTranslations(), listCustomers()]);
  const canManage = hasPermission(user.role, "CUSTOMERS_MANAGE");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t("nav.customers")}</h1>
        {canManage ? (
          <Button asChild>
            <Link href="/customers/new">
              <Plus className="size-4" />
              {t("crm.newCustomer")}
            </Link>
          </Button>
        ) : null}
      </div>

      <Card>
        <CardContent className="pt-6">
          {customers.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("crm.noCustomers")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("crm.displayName")}</TableHead>
                  <TableHead>{t("crm.contactName")}</TableHead>
                  <TableHead>{t("inventory.phone")}</TableHead>
                  <TableHead className="text-right">{t("nav.quotes")}</TableHead>
                  <TableHead className="text-right">{t("nav.orders")}</TableHead>
                  {canManage ? (
                    <TableHead className="text-right">{t("common.actions")}</TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {customers.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">
                      <Link
                        href={`/customers/${c.id}`}
                        className="text-[var(--color-primary)] hover:underline"
                      >
                        {c.displayName}
                      </Link>
                    </TableCell>
                    <TableCell>{c.contactName ?? "—"}</TableCell>
                    <TableCell>{c.phone ?? "—"}</TableCell>
                    <TableCell className="text-right">{c._count.quotes}</TableCell>
                    <TableCell className="text-right">{c._count.orders}</TableCell>
                    {canManage ? (
                      <TableCell className="text-right">
                        <DeleteButton
                          action={deleteCustomerAction}
                          id={c.id}
                          locale={locale}
                          label={c.displayName}
                        />
                      </TableCell>
                    ) : null}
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
