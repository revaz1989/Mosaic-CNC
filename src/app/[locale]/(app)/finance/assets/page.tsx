import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { listFixedAssets } from "@/server/services/tax.service";
import { getTaxSettings } from "@/server/services/settings.service";
import { NewFixedAssetForm } from "@/components/finance/dividend-forms";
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
        <Card>
          <CardHeader>
            <CardTitle>{t("asset.addAsset")}</CardTitle>
          </CardHeader>
          <CardContent>
            <NewFixedAssetForm locale={locale} today={today} />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="pt-6">
          {assets.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("asset.noAssets")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("asset.name")}</TableHead>
                  <TableHead>{t("asset.acquiredAt")}</TableHead>
                  <TableHead className="text-right">{t("asset.cost")}</TableHead>
                  <TableHead className="text-right">{t("asset.bookValue")}</TableHead>
                  <TableHead>{t("asset.realEstate")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assets.map((a) => (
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
                    <TableCell>{a.isRealEstate ? "✓" : "—"}</TableCell>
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
