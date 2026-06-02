import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import {
  listEmployees,
  listPayrollRuns,
  getPayrollRun,
} from "@/server/services/payroll.service";
import { getTaxSettings } from "@/server/services/settings.service";
import { setEmployeeActiveAction } from "@/server/actions/payroll";
import {
  NewEmployeeForm,
  PaySalariesForm,
  RunPayrollForm,
} from "@/components/finance/payroll-forms";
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

function lastMonth(): string {
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default async function PayrollPage({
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

  const [t, settings, employees, runs] = await Promise.all([
    getTranslations(),
    getTaxSettings(),
    listEmployees(),
    listPayrollRuns(),
  ]);
  const cur = settings.currency;
  const today = new Date().toISOString().slice(0, 10);

  const selectedPeriod =
    typeof sp.period === "string" && /^\d{4}-\d{2}$/.test(sp.period)
      ? sp.period
      : runs[0]?.period;
  const run = selectedPeriod ? await getPayrollRun(selectedPeriod) : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/finance">
            <ArrowLeft className="size-4" />
            {t("common.back")}
          </Link>
        </Button>
        <h1 className="text-2xl font-bold">{t("payroll.title")}</h1>
      </div>

      {canManage ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("payroll.addEmployee")}</CardTitle>
          </CardHeader>
          <CardContent>
            <NewEmployeeForm locale={locale} />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{t("payroll.employees")}</CardTitle>
        </CardHeader>
        <CardContent>
          {employees.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("payroll.noEmployees")}
            </p>
          ) : (
            <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("payroll.employeeName")}</TableHead>
                  <TableHead>{t("payroll.position")}</TableHead>
                  <TableHead className="text-right">{t("payroll.grossSalary")}</TableHead>
                  <TableHead>{t("payroll.pensionOptIn")}</TableHead>
                  <TableHead>{t("common.status")}</TableHead>
                  {canManage ? <TableHead /> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {employees.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="font-medium">{e.name}</TableCell>
                    <TableCell className="text-[var(--color-muted-foreground)]">
                      {e.position ?? "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatCurrency(e.grossSalary.toString(), cur, locale)}
                    </TableCell>
                    <TableCell>{e.pensionOptIn ? "✓" : "—"}</TableCell>
                    <TableCell>
                      <Badge variant={e.isActive ? "success" : "outline"}>
                        {e.isActive ? t("payroll.active") : t("payroll.inactive")}
                      </Badge>
                    </TableCell>
                    {canManage ? (
                      <TableCell className="text-right">
                        <form action={setEmployeeActiveAction} className="inline">
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="id" value={e.id} />
                          <input type="hidden" name="isActive" value={e.isActive ? "false" : "true"} />
                          <Button type="submit" size="sm" variant="outline">
                            {e.isActive ? t("payroll.deactivate") : t("payroll.activate")}
                          </Button>
                        </form>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {canManage ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("payroll.runPayroll")}</CardTitle>
          </CardHeader>
          <CardContent>
            <RunPayrollForm locale={locale} defaultPeriod={lastMonth()} />
          </CardContent>
        </Card>
      ) : null}

      {run ? (
        <Card>
          <CardHeader>
            <CardTitle>
              {t("payroll.title")} · {run.period}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="mb-4 flex flex-col gap-3 rounded-md border border-[var(--color-border)] p-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm text-[var(--color-muted-foreground)]">
                    {t("payroll.netSalaryPayable")}
                  </span>
                  <span className="text-lg font-semibold">
                    {formatCurrency(run.totalNet.toString(), cur, locale)}
                  </span>
                  <Badge variant={run.salaryPayment ? "success" : "outline"}>
                    {run.salaryPayment ? t("payroll.salariesPaid") : t("payroll.unpaidSalaries")}
                  </Badge>
                </div>
                {run.salaryPayment ? (
                  <p className="text-sm text-[var(--color-muted-foreground)]">
                    {t("payroll.salaryPayment")} {run.salaryPayment.entryNumber} ·{" "}
                    {formatDate(run.salaryPayment.date, locale)}
                  </p>
                ) : null}
              </div>
              {canManage && !run.salaryPayment && Number(run.totalNet.toString()) > 0 ? (
                <PaySalariesForm locale={locale} period={run.period} today={today} />
              ) : null}
            </div>
            <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("payroll.employeeName")}</TableHead>
                  <TableHead className="text-right">{t("payroll.gross")}</TableHead>
                  <TableHead className="text-right">{t("payroll.pit")}</TableHead>
                  <TableHead className="text-right">{t("payroll.pensionEmp")}</TableHead>
                  <TableHead className="text-right">{t("payroll.pensionEr")}</TableHead>
                  <TableHead className="text-right">{t("payroll.net")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {run.payslips.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.employee.name}</TableCell>
                    <TableCell className="text-right">
                      {formatCurrency(p.grossSalary.toString(), cur, locale)}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatCurrency(p.pitAmount.toString(), cur, locale)}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatCurrency(p.pensionEmp.toString(), cur, locale)}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatCurrency(p.pensionEr.toString(), cur, locale)}
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      {formatCurrency(p.netPay.toString(), cur, locale)}
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow className="font-semibold">
                  <TableCell>{t("payroll.totals")}</TableCell>
                  <TableCell className="text-right">
                    {formatCurrency(run.totalGross.toString(), cur, locale)}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatCurrency(run.totalPit.toString(), cur, locale)}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatCurrency(run.totalPensionEmp.toString(), cur, locale)}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatCurrency(run.totalPensionEr.toString(), cur, locale)}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatCurrency(run.totalNet.toString(), cur, locale)}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
            </div>
            {runs.length > 1 ? (
              <div className="mt-4 flex flex-wrap gap-2">
                {runs.map((r) => (
                  <Button
                    key={r.id}
                    asChild
                    size="sm"
                    variant={r.period === run.period ? "secondary" : "ghost"}
                  >
                    <Link href={`/finance/payroll?period=${r.period}`}>{r.period}</Link>
                  </Button>
                ))}
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
