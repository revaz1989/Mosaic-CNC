import { inventoryUser } from "../access";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { ScanForm } from "@/components/inventory/scan-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function ScanPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  await inventoryUser(locale);
  const t = await getTranslations();

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <h1 className="text-2xl font-bold">{t("inventory.scanSlab")}</h1>
      <Card>
        <CardHeader>
          <CardTitle>{t("inventory.scanSlab")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ScanForm locale={locale} />
        </CardContent>
      </Card>
    </div>
  );
}
