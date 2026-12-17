import { getTranslations, setRequestLocale } from "next-intl/server";
import {
  TrendingUp,
  Landmark,
  FileText,
  Factory,
  Layers,
  History,
} from "lucide-react";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/format";

// Bounded, labelled panel with a coloured icon — gives each metric group a
// clear visual identity instead of one long undifferentiated page.
function Section({
  icon,
  iconClass,
  headerClass,
  title,
  link,
  children,
}: {
  icon: React.ReactNode;
  iconClass: string;
  headerClass?: string;
  title: string;
  link?: { href: string; label: string };
  children: React.ReactNode;
}) {
  return (
    <section
      className="overflow-hidden rounded-xl border-[3px] bg-[var(--color-card)]"
      style={{ borderColor: "#000" }}
    >
      <div
        className={`flex items-center justify-between gap-2 border-b border-[var(--color-border)] px-4 py-2.5 ${headerClass ?? ""}`}
      >
        <div className="flex items-center gap-2">
          <span className={`flex size-7 items-center justify-center rounded-md ${iconClass}`}>
            {icon}
          </span>
          <h2 className="text-sm font-semibold">{title}</h2>
        </div>
        {link ? (
          <Link
            href={link.href}
            className="text-xs font-medium text-[var(--color-primary)] hover:underline"
          >
            {link.label}
          </Link>
        ) : null}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

// Compact KPI tile (replaces the oversized Cards).
function Metric({
  label,
  value,
  tone,
  hint,
}: {
  label: string;
  value: string;
  tone?: "positive" | "alert";
  hint?: string;
}) {
  const color =
    tone === "positive"
      ? "text-[var(--color-primary)]"
      : tone === "alert"
        ? "text-[var(--color-destructive)]"
        : "";
  return (
    <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2">
      <p className="text-xs text-[var(--color-muted-foreground)]">{label}</p>
      <p className={`text-lg font-semibold tabular-nums ${color}`}>{value}</p>
      {hint ? (
        <p className="text-[11px] text-[var(--color-muted-foreground)]">{hint}</p>
      ) : null}
    </div>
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

  const cur = (v: string, c: string) => formatCurrency(v, c, locale);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">{t("dashboard.title")}</h1>
        {user&&hasPermission(user.role,"QUOTES_CREATE")&&<Link className="mt-3 mb-2 inline-flex rounded-lg bg-[#193b36] px-4 py-2 text-sm font-semibold text-white" href="/calculator">Design Studio · {locale==="ka"?"კალკულატორი":"Calculator"} →</Link>}
        {user ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            {t("dashboard.welcome")}, {user.name}
          </p>
        ) : null}
      </div>

      {/* Money pulse — this month (FINANCE_VIEW) */}
      {money ? (
        <Section
          icon={<TrendingUp className="size-4" />}
          iconClass="bg-emerald-50 text-emerald-600"
          headerClass="bg-emerald-50/60"
          title={t("dashboard.moneyTitle")}
          link={{ href: "/finance", label: t("dashboard.viewFinance") }}
        >
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Metric
              label={t("dashboard.revenue")}
              value={cur(money.revenueNet, money.currency)}
              hint={t("dashboard.entriesCount", { count: money.revenueCount })}
            />
            <Metric label={t("dashboard.expenses")} value={cur(money.expenseNet, money.currency)} />
            <Metric
              label={t("dashboard.profit")}
              value={cur(money.grossProfit, money.currency)}
              tone={Number(money.grossProfit) >= 0 ? "positive" : "alert"}
            />
            <Metric label={t("dashboard.margin")} value={`${money.marginPercent}%`} />
          </div>
        </Section>
      ) : null}

      {/* Tax & compliance (TAX_VIEW) */}
      {tax ? (
        <Section
          icon={<Landmark className="size-4" />}
          iconClass="bg-amber-50 text-amber-600"
          headerClass="bg-amber-50/60"
          title={t("dashboard.taxTitle")}
          link={{ href: "/finance/taxes", label: t("dashboard.viewTaxes") }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2">
            <div>
              <p className="text-sm font-medium">{t("dashboard.vatThreshold")}</p>
              <p className="text-xs text-[var(--color-muted-foreground)]">
                {cur(tax.threshold.turnover, tax.currency)} /{" "}
                {cur(String(tax.threshold.threshold), tax.currency)} · {tax.threshold.percent}%
              </p>
            </div>
            <Badge
              variant={tax.threshold.status === "over" ? "destructive" : "secondary"}
              className={tax.threshold.status === "near" ? "bg-[var(--color-warning)] text-white" : ""}
            >
              {t(`dashboard.vat_${tax.threshold.status}`)}
            </Badge>
          </div>

          {tax.returns.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--color-muted-foreground)]">
              {t("dashboard.noReturns")}
            </p>
          ) : (
            <Table className="mt-2">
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
                    <TableCell className="text-right tabular-nums">
                      {cur(r.amountDue, tax.currency)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{t(`taxReturnStatus.${r.status}`)}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Section>
      ) : null}

      {/* Sales pipeline (QUOTES_VIEW) */}
      {sales ? (
        <Section
          icon={<FileText className="size-4" />}
          iconClass="bg-blue-50 text-blue-600"
          headerClass="bg-blue-50/60"
          title={t("dashboard.salesTitle")}
          link={{ href: "/quotes", label: t("dashboard.viewQuotes") }}
        >
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Metric label={t("dashboard.openQuotes")} value={formatNumber(sales.openQuotes, locale, 0)} />
            <Metric label={t("dashboard.pipelineValue")} value={cur(sales.pipelineValue, sales.currency)} />
            <Metric label={t("dashboard.acceptedThisMonth")} value={formatNumber(sales.acceptedThisMonth, locale, 0)} />
            <Metric label={t("dashboard.openOrders")} value={formatNumber(sales.openOrders, locale, 0)} />
          </div>
          {sales.openOrders > 0 ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {sales.ordersByStatus
                .filter((s) => s.count > 0)
                .map((s) => (
                  <Badge key={s.status} variant="secondary">
                    {t(`orderStatus.${s.status}`)}: {s.count}
                  </Badge>
                ))}
            </div>
          ) : null}
        </Section>
      ) : null}

      {/* Production (JOBS_VIEW) */}
      {production ? (
        <Section
          icon={<Factory className="size-4" />}
          iconClass="bg-violet-50 text-violet-600"
          headerClass="bg-violet-50/60"
          title={t("dashboard.productionTitle")}
          link={{ href: "/production/jobs", label: t("dashboard.viewProjects") }}
        >
          <div className="grid grid-cols-3 gap-3">
            <Metric label={t("dashboard.activeJobs")} value={formatNumber(production.activeJobs, locale, 0)} />
            <Metric
              label={t("dashboard.needsAttention")}
              value={formatNumber(production.needsAttention, locale, 0)}
              tone={production.needsAttention > 0 ? "alert" : undefined}
            />
            <Metric label={t("dashboard.completedThisMonth")} value={formatNumber(production.completedThisMonth, locale, 0)} />
          </div>
          {production.byStatus.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {production.byStatus.map((s) => (
                <Badge key={s.status} variant="secondary">
                  {t(`jobStatus.${s.status}`)}: {s.count}
                </Badge>
              ))}
            </div>
          ) : null}
        </Section>
      ) : null}

      {/* Inventory (summary + health) */}
      <Section
        icon={<Layers className="size-4" />}
        iconClass="bg-slate-100 text-slate-600"
        headerClass="bg-slate-50"
        title={t("nav.inventory")}
        link={{ href: "/inventory/slabs", label: t("dashboard.viewSlabs") }}
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <Metric label={t("dashboard.totalSlabs")} value={formatNumber(stats.totalSlabs, locale, 0)} />
          <Metric label={t("dashboard.inStock")} value={formatNumber(stats.inStock, locale, 0)} />
          <Metric label={t("dashboard.partlyUsed")} value={formatNumber(stats.partlyUsed, locale, 0)} />
          <Metric label={t("dashboard.consumed")} value={formatNumber(stats.consumed, locale, 0)} />
          <Metric label={t("dashboard.totalStockValue")} value={cur(stats.totalStockValue, stats.currency)} />
        </div>

        {health ? (
          <>
            <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
              {t("dashboard.inventoryHealth")}
            </p>
            <div className="grid grid-cols-3 gap-3">
              <Metric
                label={t("dashboard.remnantArea")}
                value={`${formatNumber(health.remnantAreaM2, locale)} m²`}
                hint={t("dashboard.remnantCount", { count: health.remnantCount })}
              />
              <Metric label={t("dashboard.reserved")} value={formatNumber(health.reservedCount, locale, 0)} />
              <Metric
                label={t("dashboard.outOfStock")}
                value={formatNumber(health.outOfStockCount, locale, 0)}
                tone={health.outOfStockCount > 0 ? "alert" : undefined}
              />
            </div>

            {health.lowStock.length > 0 ? (
              <div className="mt-3">
                <p className="mb-1 text-xs font-medium text-[var(--color-muted-foreground)]">
                  {t("dashboard.lowStock")}
                </p>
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
                          {out ? t("dashboard.outLabel") : `${formatNumber(m.remainingM2, locale)} m²`}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
          </>
        ) : null}
      </Section>

      {/* Latest movements */}
      <Section
        icon={<History className="size-4" />}
        iconClass="bg-slate-100 text-slate-600"
        headerClass="bg-slate-50"
        title={t("dashboard.latestMovements")}
      >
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
                <TableHead className="text-right">{t("inventory.remainingArea")}</TableHead>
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
                    <Badge variant="secondary">{t(`movementType.${m.movementType}`)}</Badge>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {m.areaAfterM2 ? formatNumber(m.areaAfterM2, locale) : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>
    </div>
  );
}
