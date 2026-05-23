import { setRequestLocale, getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { listMaterials } from "@/server/services/catalog.service";
import { CreateMaterialForm } from "@/components/inventory/catalog-forms";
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

  const [t, user, materials] = await Promise.all([
    getTranslations(),
    getCurrentUser(),
    listMaterials(),
  ]);
  const canCreate = user ? hasPermission(user.role, "SLABS_CREATE") : false;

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
                </TableRow>
              </TableHeader>
              <TableBody>
                {materials.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>{m.type}</TableCell>
                    <TableCell className="font-medium">{m.name}</TableCell>
                    <TableCell>{m.color ?? "—"}</TableCell>
                    <TableCell>{m.finish ?? "—"}</TableCell>
                    <TableCell>{m.isMetal ? t("common.yes") : t("common.no")}</TableCell>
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
