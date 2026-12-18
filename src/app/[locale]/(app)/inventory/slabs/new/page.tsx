import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { inventoryUser } from "../../access";
import { hasPermission } from "@/lib/permissions";
import {
  materialOptions,
  supplierOptions,
  groupOptions,
} from "@/server/services/catalog.service";
import { NewSlabForm } from "@/components/inventory/new-slab-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default async function NewSlabPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await inventoryUser(locale);

  if (!hasPermission(user.role, "SLABS_CREATE")) {
    redirect(`/${locale}/inventory/slabs`);
  }

  const t = await getTranslations();
  const [materials, suppliers, groups] = await Promise.all([
    materialOptions(),
    supplierOptions(),
    groupOptions(),
  ]);

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-bold">{t("inventory.newSlab")}</h1>

      {materials.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-start gap-3 pt-6">
            <p className="text-sm">{t("inventory.needMaterialFirst")}</p>
            <Button asChild>
              <Link href="/inventory/materials">
                {t("inventory.addMaterial")}
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>{t("inventory.newSlab")}</CardTitle>
          </CardHeader>
          <CardContent>
            <NewSlabForm
              locale={locale}
              materials={materials.map((m) => ({
                id: m.id,
                name: m.name,
                type: m.type,
              }))}
              suppliers={suppliers}
              groups={groups}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
