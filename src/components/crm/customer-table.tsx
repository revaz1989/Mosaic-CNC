"use client";

import { Fragment, useState } from "react";
import { contactMatch, shortId } from "@/lib/contact-search";
import { ContactSearch } from "./contact-search";
import { Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { deleteCustomerAction } from "@/server/actions/crm";
import { DeleteButton } from "@/components/shared/delete-button";
import { EditCustomerForm } from "@/components/crm/crm-forms";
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

export interface CustomerTableRow {
  id: string;
  referenceId: string | null;
  displayName: string;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  isEdited: boolean;
  editNote: string | null;
  quoteCount: number;
  orderCount: number;
}

export function CustomerTable({
  customers,
  canManage,
  locale,
}: {
  customers: CustomerTableRow[];
  canManage: boolean;
  locale: string;
}) {
  const t = useTranslations();
  const [openCustomerId, setOpenCustomerId] = useState<string | null>(null);
  const colSpan = canManage ? 6 : 5;

  const [query, search] = useState("");
  const [limit, more] = useState(50);
  const results = customers.filter((c) => contactMatch(c, query));
  return (
    <div className="space-y-3">
      <ContactSearch
        ka={locale === "ka"}
        value={query}
        onChange={(v) => {
          search(v);
          more(50);
          setOpenCustomerId(null);
        }}
      />
      <div role="status" className="text-sm">
        {results.length
          ? (locale === "ka" ? "ნაპოვნია" : "Results") + " · " + results.length
          : t("common.noResults")}
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("crm.displayName")}</TableHead>
            <TableHead>{t("crm.contactName")}</TableHead>
            <TableHead>{t("inventory.phone")}</TableHead>
            <TableHead className="text-right">{t("nav.quotes")}</TableHead>
            <TableHead className="text-right">{t("nav.orders")}</TableHead>
            {canManage ? (
              <TableHead className="text-right">
                {t("common.actions")}
              </TableHead>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {results.slice(0, limit).map((c) => {
            const isOpen = openCustomerId === c.id;
            return (
              <Fragment key={c.id}>
                <TableRow>
                  <TableCell className="font-medium">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/customers/${c.id}`}
                          className="text-[var(--color-primary)] hover:underline"
                        >
                          {c.displayName}
                        </Link>
                        {c.isEdited ? (
                          <Badge variant="outline">{t("common.edited")}</Badge>
                        ) : null}
                      </div>
                      <span className="text-xs text-slate-600" title={c.id}>
                        ID {shortId(c)}
                        {c.email ? " · " + c.email : ""}
                      </span>
                      {c.isEdited && c.editNote ? (
                        <span className="text-xs font-normal text-[var(--color-muted-foreground)]">
                          {t("common.editNote")}: {c.editNote}
                        </span>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell>{c.contactName ?? "—"}</TableCell>
                  <TableCell>{c.phone ?? "—"}</TableCell>
                  <TableCell className="text-right">{c.quoteCount}</TableCell>
                  <TableCell className="text-right">{c.orderCount}</TableCell>
                  {canManage ? (
                    <TableCell className="text-right align-top">
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button
                          type="button"
                          variant={isOpen ? "secondary" : "outline"}
                          size="sm"
                          onClick={() =>
                            setOpenCustomerId(isOpen ? null : c.id)
                          }
                        >
                          <Pencil className="size-4" />
                          {t("common.edit")}
                        </Button>
                        <DeleteButton
                          action={deleteCustomerAction}
                          id={c.id}
                          locale={locale}
                          label={c.displayName}
                        />
                      </div>
                    </TableCell>
                  ) : null}
                </TableRow>
                {isOpen ? (
                  <TableRow className="bg-[var(--color-muted)]/20">
                    <TableCell colSpan={colSpan} className="p-4">
                      <div className="mx-auto max-w-3xl rounded-md border border-[var(--color-border)] bg-[var(--color-card)] p-4">
                        <EditCustomerForm
                          locale={locale}
                          customer={c}
                          onSuccess={() => setOpenCustomerId(null)}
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
      {results.length > limit && (
        <Button
          type="button"
          variant="outline"
          onClick={() => more(limit + 50)}
        >
          {locale === "ka" ? "მეტის ნახვა" : "Show more"}
        </Button>
      )}
    </div>
  );
}
