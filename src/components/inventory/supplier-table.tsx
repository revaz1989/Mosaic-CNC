"use client";

import { Fragment, useState } from "react";
import { Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { deleteSupplierAction } from "@/server/actions/catalog";
import { EditSupplierForm } from "@/components/inventory/catalog-forms";
import { DeleteButton } from "@/components/shared/delete-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export interface SupplierTableRow {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  isEdited: boolean;
  editNote: string | null;
}

export function SupplierTable({
  suppliers,
  canEdit,
  locale,
}: {
  suppliers: SupplierTableRow[];
  canEdit: boolean;
  locale: string;
}) {
  const t = useTranslations();
  const [openSupplierId, setOpenSupplierId] = useState<string | null>(null);
  const colSpan = canEdit ? 5 : 4;

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("inventory.name")}</TableHead>
          <TableHead>{t("inventory.phone")}</TableHead>
          <TableHead>{t("inventory.email")}</TableHead>
          <TableHead>{t("inventory.address")}</TableHead>
          {canEdit ? (
            <TableHead className="text-right">{t("common.actions")}</TableHead>
          ) : null}
        </TableRow>
      </TableHeader>
      <TableBody>
        {suppliers.map((s) => {
          const isOpen = openSupplierId === s.id;
          return (
            <Fragment key={s.id}>
              <TableRow>
                <TableCell className="font-medium">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <span>{s.name}</span>
                      {s.isEdited ? (
                        <Badge variant="outline">{t("common.edited")}</Badge>
                      ) : null}
                    </div>
                    {s.isEdited && s.editNote ? (
                      <span className="text-xs font-normal text-[var(--color-muted-foreground)]">
                        {t("common.editNote")}: {s.editNote}
                      </span>
                    ) : null}
                  </div>
                </TableCell>
                <TableCell>{s.phone ?? "-"}</TableCell>
                <TableCell>{s.email ?? "-"}</TableCell>
                <TableCell>{s.address ?? "-"}</TableCell>
                {canEdit ? (
                  <TableCell className="text-right align-top">
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button
                        type="button"
                        variant={isOpen ? "secondary" : "outline"}
                        size="sm"
                        onClick={() => setOpenSupplierId(isOpen ? null : s.id)}
                      >
                        <Pencil className="size-4" />
                        {t("common.edit")}
                      </Button>
                      <DeleteButton
                        action={deleteSupplierAction}
                        id={s.id}
                        locale={locale}
                        label={s.name}
                      />
                    </div>
                  </TableCell>
                ) : null}
              </TableRow>
              {isOpen ? (
                <TableRow className="bg-[var(--color-muted)]/20">
                  <TableCell colSpan={colSpan} className="p-4">
                    <div className="mx-auto max-w-3xl rounded-md border border-[var(--color-border)] bg-[var(--color-card)] p-4">
                      <EditSupplierForm
                        locale={locale}
                        supplier={s}
                        onSuccess={() => setOpenSupplierId(null)}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ) : null}
            </Fragment>
          );
        })}
      </TableBody>
    </Table>
  );
}
