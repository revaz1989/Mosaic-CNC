import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import {
  listExpenses,
  slabExpensePrefill,
} from "@/server/services/finance.service";
import { supplierOptions } from "@/server/services/catalog.service";
import { getTaxSettings } from "@/server/services/settings.service";
import { NewExpenseForm } from "@/components/finance/finance-forms";
import { Button } from "@/components/ui/button";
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

export default async function ExpensesPage({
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
  if (!user || !hasPermission(user.role, "FINANCE_VIEW")) {
    redirect(`/${locale}/dashboard`);
  }
  const canManage = hasPermission(user.role, "FINANCE_MANAGE");

  let prefill:
    | {
        supplierId?: string | null;
        slabId?: string | null;
        slabCode?: string | null;
        netAmount?: string;
        category?: string;
      }
    | undefined;
  if (canManage && typeof sp.slabId === "string" && sp.slabId) {
    try {
      const p = await slabExpensePrefill(sp.slabId);
      prefill = { ...p, category: "MATERIAL" };
    } catch {
      prefill = undefined;
    }
  }

  const [t, settings, suppliers, entries] = await Promise.all([
    getTranslations(),
    getTaxSettings(),
    supplierOptions(),
    listExpenses(),
  ]);
  const cur = settings.currency;
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/finance">
            <ArrowLeft className="size-4" />
            {t("common.back")}
          </Link>
        </Button>
        <h1 className="text-2xl font-bold">{t("finance.expenses")}</h1>
      </div>

      {canManage ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("finance.recordExpense")}</CardTitle>
          </CardHeader>
          <CardContent>
            <NewExpenseForm
              locale={locale}
              today={today}
              defaultVatRate={settings.vatRate}
              suppliers={suppliers.map((s) => ({ id: s.id, label: s.name }))}
              prefill={prefill}
            />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="pt-6">
          {entries.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("finance.noExpenses")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("finance.date")}</TableHead>
                  <TableHead>{t("finance.docNumber")}</TableHead>
                  <TableHead>{t("finance.category")}</TableHead>
                  <TableHead>{t("inventory.supplier")}</TableHead>
                  <TableHead className="text-right">{t("finance.netAmount")}</TableHead>
                  <TableHead className="text-right">{t("finance.gross")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="whitespace-nowrap text-[var(--color-muted-foreground)]">
                      {formatDate(e.date, locale)}
                    </TableCell>
                    <TableCell className="font-mono">{e.docNumber}</TableCell>
                    <TableCell>
                      {t(`expenseCategory.${e.category}`)}
                      {e.isBusinessRelated ? null : (
                        <span className="ml-1 text-[var(--color-destructive)]">*</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {e.supplier?.name ?? e.slab?.slabCode ?? e.description ?? "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatCurrency(e.netAmount.toString(), cur, locale)}
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      {formatCurrency(e.grossAmount.toString(), cur, locale)}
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
