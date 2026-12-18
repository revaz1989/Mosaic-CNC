"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { listUsers } from "@/server/services/users.service";
import { ContactSearch } from "@/components/crm/contact-search";
import { contactMatch, shortId } from "@/lib/contact-search";
import { ToggleUserActiveButton } from "@/components/settings/toggle-user-active";
import { ChangeUserRoleForm } from "@/components/settings/change-user-role";
import { deleteUserAction } from "@/server/actions/users";
import { DeleteButton } from "@/components/shared/delete-button";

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
export function UserDirectory({
  users,
  locale,
  currentId,
}: {
  users: Awaited<ReturnType<typeof listUsers>>;
  locale: string;
  currentId: string;
}) {
  const t = useTranslations();
  const [query, search] = useState("");
  const matches = users.filter(
    (u) =>
      contactMatch({ id: u.id, displayName: u.name, email: u.email }, query) ||
      (u.portalCustomer && contactMatch(u.portalCustomer, query)),
  );
  return (
    <div className="space-y-3">
      <ContactSearch
        value={query}
        onChange={search}
        ka={locale === "ka"}
        account
      />
      <p role="status" className="text-sm">
        {matches.length
          ? (locale === "ka" ? "ნაპოვნია" : "Results") + " · " + matches.length
          : t("common.noResults")}
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("settings.name")}</TableHead>
            <TableHead>{t("auth.email")}</TableHead>
            <TableHead>{t("settings.role")}</TableHead>
            <TableHead>{t("common.status")}</TableHead>
            <TableHead>{t("settings.lastLogin")}</TableHead>
            <TableHead className="text-right">{t("common.actions")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {matches.map((u) => (
            <TableRow key={u.id}>
              <TableCell className="font-medium">
                {u.name}
                <div className="text-xs text-slate-600" title={u.id}>
                  ID {u.id.slice(-8).toUpperCase()}
                </div>
              </TableCell>
              <TableCell>{u.email}</TableCell>
              <TableCell>
                <ChangeUserRoleForm
                  id={u.id}
                  role={u.role}
                  locale={locale}
                  disabled={u.id === currentId || u.role === "CLIENT"}
                />
                {u.portalCustomer && (
                  <div className="text-xs">
                    {u.portalCustomer.displayName} · ID{" "}
                    {shortId(u.portalCustomer)}
                  </div>
                )}
              </TableCell>
              <TableCell>
                <Badge variant={u.isActive ? "success" : "outline"}>
                  {u.isActive ? t("settings.active") : t("settings.inactive")}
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
                    disabled={u.id === currentId}
                  />
                  {u.id !== currentId ? (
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
    </div>
  );
}
