import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { listAuditLogs } from "@/server/services/audit.service";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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

const PAGE_SIZE = 50;

export default async function AuditPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;

  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "AUDIT_VIEW")) {
    redirect(`/${locale}/dashboard`);
  }

  const page = Math.max(
    1,
    Number(typeof sp.page === "string" ? sp.page : 1) || 1,
  );
  const [t, { rows, total, pageSize }] = await Promise.all([
    getTranslations(),
    listAuditLogs(page, PAGE_SIZE, user.role !== "ADMIN"),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (total > 0 && page > totalPages) {
    redirect(`/${locale}/settings/audit?page=${totalPages}`);
  }

  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">{t("audit.title")}</h1>

      <Card>
        <CardContent className="pt-6">
          {rows.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("audit.empty")}
            </p>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("audit.when")}</TableHead>
                    <TableHead>{t("audit.actor")}</TableHead>
                    <TableHead>{t("audit.action")}</TableHead>
                    <TableHead>{t("audit.entity")}</TableHead>
                    <TableHead>{t("audit.details")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="whitespace-nowrap text-[var(--color-muted-foreground)]">
                        {formatDateTime(r.createdAt, locale)}
                      </TableCell>
                      <TableCell>{r.actorEmail ?? t("audit.system")}</TableCell>
                      <TableCell>
                        <Badge variant="secondary">{r.action}</Badge>
                      </TableCell>
                      <TableCell className="text-[var(--color-muted-foreground)]">
                        {r.entityType}
                        {r.entityId ? (
                          <span className="font-mono">
                            {" "}
                            · {r.entityId.slice(0, 8)}
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell className="max-w-xs truncate font-mono text-xs text-[var(--color-muted-foreground)]">
                        {r.metadata ? JSON.stringify(r.metadata) : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <div className="mt-4 flex items-center justify-between text-sm">
                <span className="text-[var(--color-muted-foreground)]">
                  {t("inventory.showing", { from, to, total })}
                </span>
                <div className="flex gap-2">
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                  >
                    <Link
                      href={`/settings/audit?page=${Math.max(1, page - 1)}`}
                    >
                      {t("common.previous")}
                    </Link>
                  </Button>
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                  >
                    <Link
                      href={`/settings/audit?page=${Math.min(totalPages, page + 1)}`}
                    >
                      {t("common.next")}
                    </Link>
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
