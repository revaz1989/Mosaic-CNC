import { payable } from "@/lib/commercial";
import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Plus } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { listQuotes } from "@/server/services/quote.service";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { replyLabel } from "@/lib/client-reply";
import { formatCurrency, formatDate } from "@/lib/format";

export default async function QuotesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "QUOTES_VIEW")) {
    redirect(`/${locale}/dashboard`);
  }

  const [t, quotes] = await Promise.all([getTranslations(), listQuotes()]);
  const canCreate = hasPermission(user.role, "QUOTES_CREATE");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("nav.quotes")}</h1>
        {canCreate ? (
          <Button asChild>
            <Link href="/calculator">
              <Plus className="size-4" />
              {t("costing.newQuote")}
            </Link>
          </Button>
        ) : null}
      </div>

      <Card>
        <CardContent className="pt-6">
          {quotes.length === 0 ? (
            <div className="flex flex-col items-start gap-3">
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {t("costing.noQuotes")}
              </p>
              {canCreate ? (
                <Button asChild size="sm">
                  <Link href="/calculator">{t("costing.newQuote")}</Link>
                </Button>
              ) : null}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("costing.quoteNumber")}</TableHead>
                  <TableHead>{t("costing.quoteTitle")}</TableHead>
                  <TableHead>{t("common.status")}</TableHead>
                  <TableHead className="text-right">
                    {t("costing.price")}
                  </TableHead>
                  <TableHead>{t("common.createdAt")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {quotes.map((q) => (
                  <TableRow key={q.id}>
                    <TableCell className="font-mono">
                      <Link
                        href={`/quotes/${q.id}`}
                        className="text-[var(--color-primary)] hover:underline"
                      >
                        {q.quoteNumber} · V{q.revision}
                      </Link>
                    </TableCell>
                    <TableCell>{q.title ?? "—"}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        {t(`quoteStatus.${q.status}`)}
                        {canCreate &&
                          q.clientReply &&
                          " · " + replyLabel(q.clientReply, locale === "ka")}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {formatCurrency(
                        String(payable(q).total),
                        q.currency,
                        locale,
                      )}
                    </TableCell>
                    <TableCell className="text-[var(--color-muted-foreground)]">
                      {formatDate(q.createdAt, locale)}
                    </TableCell>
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
