import { setRequestLocale, getTranslations } from "next-intl/server";
import { Plus } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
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

  const [t, user, suppliers] = await Promise.all([
    getTranslations(),
    getCurrentUser(),
    listSuppliers(),
  ]);
  const canCreate = user ? hasPermission(user.role, "SLABS_CREATE") : false;
  const canEdit = user ? hasPermission(user.role, "SLABS_EDIT") : false;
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
      <div className="flex items-center justify-between">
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
