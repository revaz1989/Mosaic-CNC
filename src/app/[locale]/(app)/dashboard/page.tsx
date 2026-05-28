import { getTranslations, setRequestLocale } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { Link } from "@/i18n/navigation";
import {
  getDashboardStats,
  getLatestMovements,
  getMoneyPulse,
  getTaxAlerts,
  getInventoryHealth,
  getSalesPipeline,
  getProductionSummary,
  type MoneyPulse,
  type TaxAlerts,
  type InventoryHealth,
  type SalesPipeline,
  type ProductionSummary,
} from "@/server/services/dashboard.service";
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
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/format";

function StatCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-[var(--color-muted-foreground)]">
          {label}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-2xl font-bold">{value}</p>
        {hint ? (
          <p className="text-xs text-[var(--color-muted-foreground)]">{hint}</p>
        ) : null}
      </CardContent>
    </Card>
  );
}

export default async function DashboardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations();
  const user = await getCurrentUser();
  const canFinance = user ? hasPermission(user.role, "FINANCE_VIEW") : false;
  const canTax = user ? hasPermission(user.role, "TAX_VIEW") : false;
  const canSlabs = user ? hasPermission(user.role, "SLABS_VIEW") : false;
  const canQuotes = user ? hasPermission(user.role, "QUOTES_VIEW") : false;
  const canJobs = user ? hasPermission(user.role, "JOBS_VIEW") : false;

  const [stats, movements, money, tax, health, sales, production] = await Promise.all([
    getDashboardStats(),
    getLatestMovements(),
    canFinance ? getMoneyPulse() : Promise.resolve<MoneyPulse | null>(null),
    canTax ? getTaxAlerts() : Promise.resolve<TaxAlerts | null>(null),
    canSlabs ? getInventoryHealth() : Promise.resolve<InventoryHealth | null>(null),
    canQuotes ? getSalesPipeline() : Promise.resolve<SalesPipeline | null>(null),
    canJobs ? getProductionSummary() : Promise.resolve<ProductionSummary | null>(null),
  ]);

  const inventoryCards = [
    { key: "totalSlabs", value: formatNumber(stats.totalSlabs, locale, 0) },
    { key: "inStock", value: formatNumber(stats.inStock, locale, 0) },
    { key: "partlyUsed", value: formatNumber(stats.partlyUsed, locale, 0) },
    { key: "consumed", value: formatNumber(stats.consumed, locale, 0) },
    {
      key: "totalStockValue",
      value: formatCurrency(stats.totalStockValue, stats.currency, locale),
    },
  ];

  const profitPositive = money ? Number(money.grossProfit) >= 0 : true;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">{t("dashboard.title")}</h1>
        {user ? (
          <p className="text-[var(--color-muted-foreground)]">
            {t("dashboard.welcome")}, {user.name}
          </p>
        ) : null}
      </div>

      {/* Money pulse — this month (FINANCE_VIEW) */}
      {money ? (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
              {t("dashboard.moneyTitle")}
            </h2>
            <Link href="/finance" className="text-sm text-[var(--color-primary)] hover:underline">
              {t("dashboard.viewFinance")}
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard
              label={t("dashboard.revenue")}
              value={formatCurrency(money.revenueNet, money.currency, locale)}
              hint={t("dashboard.entriesCount", { count: money.revenueCount })}
            />
            <StatCard
              label={t("dashboard.expenses")}
              value={formatCurrency(money.expenseNet, money.currency, locale)}
            />
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-[var(--color-muted-foreground)]">
                  {t("dashboard.profit")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p
                  className={`text-2xl font-bold ${
                    profitPositive ? "text-[var(--color-primary)]" : "text-[var(--color-destructive)]"
                  }`}
                >
                  {formatCurrency(money.grossProfit, money.currency, locale)}
                </p>
              </CardContent>
            </Card>
            <StatCard label={t("dashboard.margin")} value={`${money.marginPercent}%`} />
          </div>
        </section>
      ) : null}

      {/* Tax & compliance (TAX_VIEW) */}
      {tax ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>{t("dashboard.taxTitle")}</CardTitle>
            <Link href="/finance/taxes" className="text-sm text-[var(--color-primary)] hover:underline">
              {t("dashboard.viewTaxes")}
            </Link>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {/* VAT registration threshold */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--color-border)] p-3">
              <div>
                <p className="text-sm font-medium">{t("dashboard.vatThreshold")}</p>
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {formatCurrency(tax.threshold.turnover, tax.currency, locale)} /{" "}
                  {formatCurrency(String(tax.threshold.threshold), tax.currency, locale)} ·{" "}
                  {tax.threshold.percent}%
                </p>
              </div>
              <Badge
                variant={tax.threshold.status === "over" ? "destructive" : "secondary"}
                className={tax.threshold.status === "near" ? "bg-[var(--color-warning)] text-white" : ""}
              >
                {t(`dashboard.vat_${tax.threshold.status}`)}
              </Badge>
            </div>

            {/* Outstanding returns */}
            {tax.returns.length === 0 ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {t("dashboard.noReturns")}
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("dashboard.type")}</TableHead>
                    <TableHead>{t("dashboard.period")}</TableHead>
                    <TableHead>{t("dashboard.due")}</TableHead>
                    <TableHead className="text-right">{t("dashboard.amount")}</TableHead>
                    <TableHead>{t("common.status")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tax.returns.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        <Badge variant="outline">{t(`taxReturnType.${r.type}`)}</Badge>
                      </TableCell>
                      <TableCell className="font-mono text-sm">{r.period}</TableCell>
                      <TableCell
                        className={`whitespace-nowrap text-sm ${
                          r.overdue ? "font-medium text-[var(--color-destructive)]" : ""
                        }`}
                      >
                        {formatDateTime(new Date(r.dueDate), locale)}
                        {r.overdue ? ` · ${t("dashboard.overdue")}` : ""}
                      </TableCell>
                      <TableCell className="text-right">
                        {formatCurrency(r.amountDue, tax.currency, locale)}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">{t(`taxReturnStatus.${r.status}`)}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* Sales pipeline (QUOTES_VIEW) */}
      {sales ? (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
              {t("dashboard.salesTitle")}
            </h2>
            <Link href="/quotes" className="text-sm text-[var(--color-primary)] hover:underline">
              {t("dashboard.viewQuotes")}
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label={t("dashboard.openQuotes")} value={formatNumber(sales.openQuotes, locale, 0)} />
            <StatCard
              label={t("dashboard.pipelineValue")}
              value={formatCurrency(sales.pipelineValue, sales.currency, locale)}
            />
            <StatCard label={t("dashboard.acceptedThisMonth")} value={formatNumber(sales.acceptedThisMonth, locale, 0)} />
            <StatCard label={t("dashboard.openOrders")} value={formatNumber(sales.openOrders, locale, 0)} />
          </div>
          {sales.openOrders > 0 ? (
            <div className="flex flex-wrap gap-2">
              {sales.ordersByStatus
                .filter((s) => s.count > 0)
                .map((s) => (
                  <Badge key={s.status} variant="secondary">
                    {t(`orderStatus.${s.status}`)}: {s.count}
                  </Badge>
                ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Production (JOBS_VIEW) */}
      {production ? (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
              {t("dashboard.productionTitle")}
            </h2>
            <Link href="/production/jobs" className="text-sm text-[var(--color-primary)] hover:underline">
              {t("dashboard.viewProjects")}
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard label={t("dashboard.activeJobs")} value={formatNumber(production.activeJobs, locale, 0)} />
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-[var(--color-muted-foreground)]">
                  {t("dashboard.needsAttention")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p
                  className={`text-2xl font-bold ${
                    production.needsAttention > 0 ? "text-[var(--color-destructive)]" : ""
                  }`}
                >
                  {formatNumber(production.needsAttention, locale, 0)}
                </p>
              </CardContent>
            </Card>
            <StatCard
              label={t("dashboard.completedThisMonth")}
              value={formatNumber(production.completedThisMonth, locale, 0)}
            />
          </div>
          {production.byStatus.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {production.byStatus.map((s) => (
                <Badge key={s.status} variant="secondary">
                  {t(`jobStatus.${s.status}`)}: {s.count}
                </Badge>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Inventory stat cards (existing) */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
        {inventoryCards.map((card) => (
          <StatCard key={card.key} label={t(`dashboard.${card.key}`)} value={card.value} />
        ))}
      </div>

      {/* Inventory health (SLABS_VIEW) */}
      {health ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>{t("dashboard.inventoryHealth")}</CardTitle>
            <Link href="/inventory/slabs" className="text-sm text-[var(--color-primary)] hover:underline">
              {t("dashboard.viewSlabs")}
            </Link>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <StatCard
                label={t("dashboard.remnantArea")}
                value={`${formatNumber(health.remnantAreaM2, locale)} m²`}
                hint={t("dashboard.remnantCount", { count: health.remnantCount })}
              />
              <StatCard label={t("dashboard.reserved")} value={formatNumber(health.reservedCount, locale, 0)} />
              <StatCard
                label={t("dashboard.outOfStock")}
                value={formatNumber(health.outOfStockCount, locale, 0)}
              />
            </div>

            <div>
              <p className="mb-2 text-sm font-medium">{t("dashboard.lowStock")}</p>
              {health.lowStock.length === 0 ? (
                <p className="text-sm text-[var(--color-muted-foreground)]">{t("common.none")}</p>
              ) : (
                <ul className="divide-y divide-[var(--color-border)] text-sm">
                  {health.lowStock.map((m) => {
                    const out = Number(m.remainingM2) <= 0;
                    return (
                      <li key={m.id} className="flex items-center justify-between py-1.5">
                        <span>{m.name}</span>
                        <span
                          className={
                            out
                              ? "font-medium text-[var(--color-destructive)]"
                              : "text-[var(--color-muted-foreground)]"
                          }
                        >
                          {out
                            ? t("dashboard.outLabel")
                            : `${formatNumber(m.remainingM2, locale)} m²`}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Latest movements (existing) */}
      <Card>
        <CardHeader>
          <CardTitle>{t("dashboard.latestMovements")}</CardTitle>
        </CardHeader>
        <CardContent>
          {movements.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("dashboard.noMovements")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("common.createdAt")}</TableHead>
                  <TableHead>{t("inventory.slabCode")}</TableHead>
                  <TableHead>{t("common.status")}</TableHead>
                  <TableHead className="text-right">
                    {t("inventory.remainingArea")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {movements.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="whitespace-nowrap text-[var(--color-muted-foreground)]">
                      {formatDateTime(m.createdAt, locale)}
                    </TableCell>
                    <TableCell className="font-mono">{m.slabCode}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        {t(`movementType.${m.movementType}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {m.areaAfterM2 ? formatNumber(m.areaAfterM2, locale) : "—"}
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
