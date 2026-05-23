import { getTranslations, setRequestLocale } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import {
  getDashboardStats,
  getLatestMovements,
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

export default async function DashboardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations();
  const [user, stats, movements] = await Promise.all([
    getCurrentUser(),
    getDashboardStats(),
    getLatestMovements(),
  ]);

  const cards = [
    { key: "totalSlabs", value: formatNumber(stats.totalSlabs, locale, 0) },
    { key: "inStock", value: formatNumber(stats.inStock, locale, 0) },
    { key: "partlyUsed", value: formatNumber(stats.partlyUsed, locale, 0) },
    { key: "consumed", value: formatNumber(stats.consumed, locale, 0) },
    {
      key: "totalStockValue",
      value: formatCurrency(stats.totalStockValue, stats.currency, locale),
    },
  ];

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

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
        {cards.map((card) => (
          <Card key={card.key}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-[var(--color-muted-foreground)]">
                {t(`dashboard.${card.key}`)}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{card.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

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
