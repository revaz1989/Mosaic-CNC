import { setRequestLocale, getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { listSuppliers } from "@/server/services/catalog.service";
import { CreateSupplierForm } from "@/components/inventory/catalog-forms";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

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

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">{t("inventory.suppliersTitle")}</h1>

      {canCreate ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("inventory.addSupplier")}</CardTitle>
          </CardHeader>
          <CardContent>
            <CreateSupplierForm locale={locale} />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="pt-6">
          {suppliers.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("inventory.noSuppliers")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("inventory.name")}</TableHead>
                  <TableHead>{t("inventory.phone")}</TableHead>
                  <TableHead>{t("inventory.email")}</TableHead>
                  <TableHead>{t("inventory.address")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {suppliers.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell>{s.phone ?? "—"}</TableCell>
                    <TableCell>{s.email ?? "—"}</TableCell>
                    <TableCell>{s.address ?? "—"}</TableCell>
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
