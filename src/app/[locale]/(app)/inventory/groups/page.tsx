import { setRequestLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { inventoryUser } from "../access";
import { hasPermission } from "@/lib/permissions";
import {
  listGroups,
  materialOptions,
  supplierOptions,
} from "@/server/services/catalog.service";
import { deleteGroupAction } from "@/server/actions/catalog";
import { CreateGroupForm } from "@/components/inventory/catalog-forms";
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

export default async function GroupsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await inventoryUser(locale);

  const [t, groups] = await Promise.all([getTranslations(), listGroups()]);
  const canCreate = hasPermission(user.role, "SLABS_CREATE");
  const canDelete = hasPermission(user.role, "SLABS_EDIT");
  const [materials, suppliers] = canCreate
    ? await Promise.all([materialOptions(), supplierOptions()])
    : [[], []];

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">{t("inventory.groupsTitle")}</h1>

      {canCreate ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("inventory.addGroup")}</CardTitle>
          </CardHeader>
          <CardContent>
            <CreateGroupForm
              locale={locale}
              materials={materials.map((m) => ({ id: m.id, name: m.name }))}
              suppliers={suppliers}
            />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="pt-6">
          {groups.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("inventory.noGroups")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("inventory.groupCode")}</TableHead>
                  <TableHead>{t("inventory.groupName")}</TableHead>
                  <TableHead>{t("inventory.batch")}</TableHead>
                  <TableHead className="text-right">
                    {t("inventory.slabsInGroup")}
                  </TableHead>
                  {canDelete ? (
                    <TableHead className="text-right">
                      {t("common.actions")}
                    </TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {groups.map((g) => (
                  <TableRow key={g.id}>
                    <TableCell className="font-mono">
                      <Link
                        href={`/inventory/slabs?groupId=${g.id}`}
                        className="text-[var(--color-primary)] hover:underline"
                      >
                        {g.groupCode}
                      </Link>
                    </TableCell>
                    <TableCell>{g.name ?? "—"}</TableCell>
                    <TableCell>{g.batchCode ?? "—"}</TableCell>
                    <TableCell className="text-right">
                      {g._count.slabs}
                    </TableCell>
                    {canDelete ? (
                      <TableCell className="text-right">
                        <DeleteButton
                          action={deleteGroupAction}
                          id={g.id}
                          locale={locale}
                          label={g.groupCode}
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
