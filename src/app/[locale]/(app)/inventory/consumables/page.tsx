import { setRequestLocale, getTranslations } from "next-intl/server";
import { inventoryUser } from "../access";
import { hasPermission } from "@/lib/permissions";
import { listConsumables } from "@/server/services/catalog.service";
import { deleteConsumableAction } from "@/server/actions/catalog";
import { CreateConsumableForm } from "@/components/inventory/catalog-forms";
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
import { formatCurrency } from "@/lib/format";

export default async function ConsumablesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await inventoryUser(locale);

  const canViewCosts = hasPermission(user.role, "STOCK_COSTS_VIEW");

  const [t, consumables] = await Promise.all([
    getTranslations(),
    listConsumables(),
  ]);
  const canCreate = hasPermission(user.role, "SLABS_CREATE");
  const canDelete = hasPermission(user.role, "SLABS_EDIT");

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">{t("consumables.title")}</h1>
        <p className="mt-1 max-w-prose text-sm text-[var(--color-muted-foreground)]">
          {t("consumables.hint")}
        </p>
      </div>

      {canCreate ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("consumables.add")}</CardTitle>
          </CardHeader>
          <CardContent>
            <CreateConsumableForm locale={locale} />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="pt-6">
          {consumables.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("consumables.empty")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("inventory.name")}</TableHead>
                  <TableHead>{t("consumables.unit")}</TableHead>
                  {canViewCosts && (
                    <TableHead className="text-right">
                      {t("consumables.unitCost")}
                    </TableHead>
                  )}
                  {canDelete ? (
                    <TableHead className="text-right">
                      {t("common.actions")}
                    </TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {consumables.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.name}</TableCell>
                    <TableCell>{t(`units.${c.unit}`)}</TableCell>
                    {canViewCosts && (
                      <TableCell className="text-right">
                        {formatCurrency(
                          c.unitCost.toString(),
                          c.currency,
                          locale,
                        )}
                      </TableCell>
                    )}
                    {canDelete ? (
                      <TableCell className="text-right">
                        <DeleteButton
                          action={deleteConsumableAction}
                          id={c.id}
                          locale={locale}
                          label={c.name}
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
