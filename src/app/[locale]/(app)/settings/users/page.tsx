import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { listUsers } from "@/server/services/users.service";
import { CreateUserForm } from "@/components/settings/create-user-form";
import { ToggleUserActiveButton } from "@/components/settings/toggle-user-active";
import { ChangeUserRoleForm } from "@/components/settings/change-user-role";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
  if (!currentUser || !hasPermission(currentUser.role, "USERS_MANAGE")) {
    redirect(`/${locale}/dashboard`);
  }

  const t = await getTranslations();
  const users = await listUsers();

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">{t("settings.usersTitle")}</h1>

      <Card>
        <CardHeader>
          <CardTitle>{t("settings.newUser")}</CardTitle>
        </CardHeader>
        <CardContent>
          <CreateUserForm locale={locale} />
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
                      disabled={u.id === currentUser.id}
                    />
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
                    <div className="flex justify-end">
                      <ToggleUserActiveButton
                        id={u.id}
                        isActive={u.isActive}
                        locale={locale}
                        disabled={u.id === currentUser.id}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
