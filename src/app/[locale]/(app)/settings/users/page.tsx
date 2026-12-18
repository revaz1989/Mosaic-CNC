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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { UserDirectory } from "@/components/settings/user-directory";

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
              <UserDirectory
                users={users}
                currentId={currentUser.id}
                locale={locale}
              />
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
