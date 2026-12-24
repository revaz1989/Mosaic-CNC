import { setRequestLocale, getTranslations } from "next-intl/server";
import { Plus } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { inventoryUser } from "../access";
import { hasPermission } from "@/lib/permissions";
import { listSuppliers } from "@/server/services/catalog.service";
import { SupplierTable } from "@/components/inventory/supplier-table";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default async function SuppliersPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await inventoryUser(locale);

  const [t, suppliers] = await Promise.all([
    getTranslations(),
    listSuppliers(),
  ]);
  const canCreate = hasPermission(user.role, "SLABS_CREATE");
  const canEdit = hasPermission(user.role, "SLABS_EDIT");
  const supplierRows = suppliers.map((s) => ({
    id: s.id,
    name: s.name,
    phone: s.phone,
    email: s.email,
    address: s.address,
    notes: s.notes,
    isEdited: s.isEdited,
    editNote: s.editNote,
  }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("inventory.suppliersTitle")}</h1>
        {canCreate ? (
          <Button asChild>
            <Link href="/inventory/suppliers/new">
              <Plus className="size-4" />
              {t("inventory.addSupplier")}
            </Link>
          </Button>
        ) : null}
      </div>

      <Card>
        <CardContent className="pt-6">
          {supplierRows.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("inventory.noSuppliers")}
            </p>
          ) : (
            <SupplierTable
              suppliers={supplierRows}
              canEdit={canEdit}
              locale={locale}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
