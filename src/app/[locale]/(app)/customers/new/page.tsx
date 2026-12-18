import { customerOptions } from "@/server/services/customer.service";
import { ReturningClient } from "@/components/crm/returning-client";
import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { NewCustomerForm } from "@/components/crm/crm-forms";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function NewCustomerPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "CUSTOMERS_MANAGE")) {
    redirect(`/${locale}/customers`);
  }

  const t = await getTranslations();
  const customers = await customerOptions();

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <h1 className="text-2xl font-bold">{t("crm.newCustomer")}</h1>
      <ReturningClient ka={locale === "ka"} customers={customers} />
      <Card>
        <CardHeader>
          <CardTitle>{t("crm.newCustomer")}</CardTitle>
        </CardHeader>
        <CardContent>
          <NewCustomerForm locale={locale} customers={customers} />
        </CardContent>
      </Card>
    </div>
  );
}
