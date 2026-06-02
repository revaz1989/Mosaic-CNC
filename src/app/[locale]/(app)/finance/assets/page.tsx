import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import {
  computeFixedAssetDepreciationAmount,
  listFixedAssets,
} from "@/server/services/tax.service";
import { getTaxSettings } from "@/server/services/settings.service";
import {
  FixedAssetDepreciationForm,
  NewFixedAssetForm,
} from "@/components/finance/dividend-forms";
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
import { Decimal } from "@/lib/decimal";

export default async function AssetsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "FINANCE_VIEW")) {
    redirect(`/${locale}/dashboard`);
  }
  const canManage = hasPermission(user.role, "FINANCE_MANAGE");

  const [t, settings, assets] = await Promise.all([
    getTranslations(),
    getTaxSettings(),
    listFixedAssets(),
  ]);
  const cur = settings.currency;
  const today = new Date().toISOString().slice(0, 10);
  const currentYear = new Date().getUTCFullYear();
  const depreciableAssets = assets
    .filter((asset) =>
      asset.isActive &&
      new Decimal(asset.bookValue.toString()).greaterThan(0) &&
      new Decimal(asset.depreciationRatePercent.toString()).greaterThan(0),
    )
    .map((asset) => ({
      id: asset.id,
      name: asset.name,
      bookValue: formatCurrency(asset.bookValue.toString(), cur, locale),
      depreciationRatePercent: asset.depreciationRatePercent.toString(),
    }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/finance">
            <ArrowLeft className="size-4" />
            {t("common.back")}
          </Link>
        </Button>
        <h1 className="text-2xl font-bold">{t("asset.title")}</h1>
      </div>

      {canManage ? (
        <div className="grid grid-cols-1 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>{t("asset.addAsset")}</CardTitle>
            </CardHeader>
            <CardContent>
              <NewFixedAssetForm locale={locale} today={today} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("asset.postDepreciation")}</CardTitle>
            </CardHeader>
            <CardContent>
              <FixedAssetDepreciationForm
                locale={locale}
                year={currentYear}
                assets={depreciableAssets}
              />
            </CardContent>
          </Card>
        </div>
      ) : null}

      <Card>
        <CardContent className="pt-6">
          {assets.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("asset.noAssets")}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("asset.name")}</TableHead>
                    <TableHead>{t("asset.acquiredAt")}</TableHead>
                    <TableHead className="text-right">{t("asset.cost")}</TableHead>
                    <TableHead className="text-right">{t("asset.bookValue")}</TableHead>
                    <TableHead className="text-right">
                      {t("asset.accumulatedDepreciation")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("asset.depreciationRateShort")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("asset.nextDepreciation")}
                    </TableHead>
                    <TableHead>{t("asset.realEstate")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {assets.map((a) => {
                    const accumulated = Decimal.max(
                      0,
                      new Decimal(a.cost.toString()).minus(a.bookValue.toString()),
                    );
                    const nextDepreciation = computeFixedAssetDepreciationAmount({
                      bookValue: a.bookValue.toString(),
                      depreciationRatePercent: a.depreciationRatePercent.toString(),
                    });
                    return (
                      <TableRow key={a.id}>
                        <TableCell className="font-medium">{a.name}</TableCell>
                        <TableCell className="whitespace-nowrap text-[var(--color-muted-foreground)]">
                          {formatDate(a.acquiredAt, locale)}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(a.cost.toString(), cur, locale)}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(a.bookValue.toString(), cur, locale)}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(accumulated.toString(), cur, locale)}
                        </TableCell>
                        <TableCell className="text-right">
                          {a.depreciationRatePercent.toString()}%
                        </TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(nextDepreciation, cur, locale)}
                        </TableCell>
                        <TableCell>
                          {a.isRealEstate ? t("common.yes") : t("common.no")}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
