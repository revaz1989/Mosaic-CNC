import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { customerOptions } from "@/server/services/customer.service";
import { listUsers } from "@/server/services/users.service";
import {
  UpdateOwnEmailForm,
  UpdateOwnPasswordForm,
} from "@/components/settings/account-forms";
import { CreateUserForm } from "@/components/settings/create-user-form";
import { ToggleUserActiveButton } from "@/components/settings/toggle-user-active";
import { ChangeUserRoleForm } from "@/components/settings/change-user-role";
import { deleteUserAction } from "@/server/actions/users";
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
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/format";

export default async function UsersPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const currentUser = await getCurrentUser();
  if (!currentUser) {
    redirect(`/${locale}/login`);
  }

  const t = await getTranslations();
  const canManageUsers = hasPermission(currentUser.role, "USERS_MANAGE");
  const users = canManageUsers ? await listUsers() : [];

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">{t("settings.usersTitle")}</h1>

      <Card>
        <CardHeader>
          <CardTitle>{t("settings.myAccount")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <h2 className="mb-4 text-sm font-semibold">
                {t("settings.changeEmail")}
              </h2>
              <UpdateOwnEmailForm locale={locale} email={currentUser.email} />
            </div>
            <div>
              <h2 className="mb-4 text-sm font-semibold">
                {t("settings.changePassword")}
              </h2>
              <UpdateOwnPasswordForm locale={locale} />
            </div>
          </div>
        </CardContent>
      </Card>

      {canManageUsers ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle>{t("settings.newUser")}</CardTitle>
            </CardHeader>
            <CardContent>
              <CreateUserForm
                locale={locale}
                customers={await customerOptions()}
              />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("settings.name")}</TableHead>
                    <TableHead>{t("auth.email")}</TableHead>
                    <TableHead>{t("settings.role")}</TableHead>
                    <TableHead>{t("common.status")}</TableHead>
                    <TableHead>{t("settings.lastLogin")}</TableHead>
                    <TableHead className="text-right">
                      {t("common.actions")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell className="font-medium">{u.name}</TableCell>
                      <TableCell>{u.email}</TableCell>
                      <TableCell>
                        <ChangeUserRoleForm
                          id={u.id}
                          role={u.role}
                          locale={locale}
                          disabled={
                            u.id === currentUser.id || u.role === "CLIENT"
                          }
                        />
                        {u.portalCustomer && (
                          <div className="text-xs">
                            {u.portalCustomer.displayName}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={u.isActive ? "success" : "outline"}>
                          {u.isActive
                            ? t("settings.active")
                            : t("settings.inactive")}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-[var(--color-muted-foreground)]">
                        {u.lastLoginAt
                          ? formatDateTime(u.lastLoginAt, locale)
                          : t("settings.neverLoggedIn")}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex flex-wrap justify-end gap-2">
                          <ToggleUserActiveButton
                            id={u.id}
                            isActive={u.isActive}
                            locale={locale}
                            disabled={u.id === currentUser.id}
                          />
                          {u.id !== currentUser.id ? (
                            <DeleteButton
                              action={deleteUserAction}
                              id={u.id}
                              locale={locale}
                              label={u.email}
                            />
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
