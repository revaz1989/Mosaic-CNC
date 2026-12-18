import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Plus } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { listCustomers } from "@/server/services/customer.service";
import { CustomerTable } from "@/components/crm/customer-table";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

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

  const [t, customers] = await Promise.all([
    getTranslations(),
    listCustomers(),
  ]);
  const canManage = hasPermission(user.role, "CUSTOMERS_MANAGE");
  const customerRows = customers.map((c) => ({
    id: c.id,
    displayName: c.displayName,
    referenceId: c.referenceId,
    contactName: c.contactName,
    phone: c.phone,
    email: c.email,
    address: c.address,
    notes: c.notes,
    isEdited: c.isEdited,
    editNote: c.editNote,
    quoteCount: c._count.quotes,
    orderCount: c._count.orders,
  }));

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
          {customerRows.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("crm.noCustomers")}
            </p>
          ) : (
            <CustomerTable
              customers={customerRows}
              canManage={canManage}
              locale={locale}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
