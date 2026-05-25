import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { listTaxReturns } from "@/server/services/tax.service";
import { getTaxSettings } from "@/server/services/settings.service";
import {
  computeVatReturnAction,
  markVatFiledAction,
  markVatPaidAction,
} from "@/server/actions/tax";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency, formatDate } from "@/lib/format";

const controlClass =
  "h-9 rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

const STATUS_VARIANT: Record<string, "outline" | "secondary" | "success"> = {
  DRAFT: "outline",
  READY: "secondary",
  FILED: "secondary",
  PAID: "success",
};

function lastMonth(): string {
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default async function TaxesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "TAX_VIEW")) {
    redirect(`/${locale}/dashboard`);
  }
  const canManage = hasPermission(user.role, "TAX_MANAGE");

  const [t, settings, returns] = await Promise.all([
    getTranslations(),
    getTaxSettings(),
    listTaxReturns(),
  ]);
  const cur = settings.currency;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/finance">
            <ArrowLeft className="size-4" />
            {t("common.back")}
          </Link>
        </Button>
        <h1 className="text-2xl font-bold">{t("nav.taxReturns")}</h1>
      </div>

      {canManage ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("tax.compute")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form action={computeVatReturnAction} className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="locale" value={locale} />
              <div className="flex flex-col gap-1">
                <label htmlFor="period" className="text-xs text-[var(--color-muted-foreground)]">
                  {t("tax.period")}
                </label>
                <input
                  id="period"
                  name="period"
                  type="month"
                  defaultValue={lastMonth()}
                  className={controlClass}
                  required
                />
              </div>
              <Button type="submit">{t("tax.compute")}</Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="pt-6">
          {returns.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("tax.noReturns")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("tax.type")}</TableHead>
                  <TableHead>{t("tax.period")}</TableHead>
                  <TableHead className="text-right">{t("tax.outputVat")}</TableHead>
                  <TableHead className="text-right">{t("tax.inputVat")}</TableHead>
                  <TableHead className="text-right">{t("tax.amountDue")}</TableHead>
                  <TableHead>{t("tax.deadline")}</TableHead>
                  <TableHead>{t("common.status")}</TableHead>
                  {canManage ? <TableHead /> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {returns.map((r) => {
                  const c = (r.computed ?? {}) as Record<string, unknown>;
                  const isVat = r.type === "VAT";
                  const refundable = isVat && c.refundable === true;
                  return (
                    <TableRow key={r.id}>
                      <TableCell>
                        <Badge variant="outline">{t(`taxReturnType.${r.type}`)}</Badge>
                      </TableCell>
                      <TableCell className="font-mono">{r.period}</TableCell>
                      <TableCell className="text-right">
                        {isVat
                          ? formatCurrency(String(c.outputVat ?? "0"), cur, locale)
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        {isVat
                          ? formatCurrency(String(c.deductibleInputVat ?? "0"), cur, locale)
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        {refundable ? (
                          <span className="text-[var(--color-muted-foreground)]">
                            {formatCurrency(String(c.vatDue ?? "0"), cur, locale)} ·{" "}
                            {t("tax.refundable")}
                          </span>
                        ) : (
                          formatCurrency(r.amountDue.toString(), cur, locale)
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {formatDate(r.dueDate, locale)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={STATUS_VARIANT[r.status] ?? "outline"}>
                          {t(`taxReturnStatus.${r.status}`)}
                        </Badge>
                      </TableCell>
                      {canManage ? (
                        <TableCell className="text-right">
                          {r.status !== "FILED" && r.status !== "PAID" ? (
                            <form action={markVatFiledAction} className="inline">
                              <input type="hidden" name="locale" value={locale} />
                              <input type="hidden" name="id" value={r.id} />
                              <Button type="submit" size="sm" variant="outline">
                                {t("tax.markFiled")}
                              </Button>
                            </form>
                          ) : null}
                          {r.status === "FILED" ? (
                            <form action={markVatPaidAction} className="inline">
                              <input type="hidden" name="locale" value={locale} />
                              <input type="hidden" name="id" value={r.id} />
                              <Button type="submit" size="sm" variant="outline">
                                {t("tax.markPaid")}
                              </Button>
                            </form>
                          ) : null}
                        </TableCell>
                      ) : null}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
