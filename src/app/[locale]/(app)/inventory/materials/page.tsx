import { setRequestLocale, getTranslations } from "next-intl/server";
import { inventoryUser } from "../access";
import { hasPermission } from "@/lib/permissions";
import { listMaterials } from "@/server/services/catalog.service";
import { deleteMaterialAction } from "@/server/actions/catalog";
import { CreateMaterialForm } from "@/components/inventory/catalog-forms";
import { DeleteButton } from "@/components/shared/delete-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default async function MaterialsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await inventoryUser(locale);

  const [t, materials] = await Promise.all([
    getTranslations(),
    listMaterials(),
  ]);
  const canCreate = hasPermission(user.role, "SLABS_CREATE");
  const canDelete = hasPermission(user.role, "SLABS_EDIT");

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">{t("inventory.materialsTitle")}</h1>

      {canCreate ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("inventory.addMaterial")}</CardTitle>
          </CardHeader>
          <CardContent>
            <CreateMaterialForm locale={locale} />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="pt-6">
          {materials.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("inventory.noMaterials")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("inventory.materialType")}</TableHead>
                  <TableHead>{t("inventory.name")}</TableHead>
                  <TableHead>{t("inventory.color")}</TableHead>
                  <TableHead>{t("inventory.finish")}</TableHead>
                  <TableHead>{t("inventory.isMetal")}</TableHead>
                  {canDelete ? (
                    <TableHead className="text-right">
                      {t("common.actions")}
                    </TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {materials.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>{m.type}</TableCell>
                    <TableCell className="font-medium">{m.name}</TableCell>
                    <TableCell>{m.color ?? "—"}</TableCell>
                    <TableCell>{m.finish ?? "—"}</TableCell>
                    <TableCell>
                      {m.isMetal ? t("common.yes") : t("common.no")}
                    </TableCell>
                    {canDelete ? (
                      <TableCell className="text-right">
                        <DeleteButton
                          action={deleteMaterialAction}
                          id={m.id}
                          locale={locale}
                          label={m.name}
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
