import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { inventoryUser } from "../../access";
import { hasPermission } from "@/lib/permissions";
import { CreateSupplierForm } from "@/components/inventory/catalog-forms";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function NewSupplierPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await inventoryUser(locale);

  if (!hasPermission(user.role, "SLABS_CREATE")) {
    redirect(`/${locale}/inventory/suppliers`);
  }

  const t = await getTranslations();

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <h1 className="text-2xl font-bold">{t("inventory.addSupplier")}</h1>
      <Card>
        <CardHeader>
          <CardTitle>{t("inventory.addSupplier")}</CardTitle>
        </CardHeader>
        <CardContent>
          <CreateSupplierForm locale={locale} />
        </CardContent>
      </Card>
    </div>
  );
}
