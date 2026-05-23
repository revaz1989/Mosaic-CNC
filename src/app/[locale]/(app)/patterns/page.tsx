import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { listPatterns } from "@/server/services/pattern.service";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatNumber } from "@/lib/format";

export default async function PatternsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "PATTERNS_VIEW")) {
    redirect(`/${locale}/dashboard`);
  }

  const [t, patterns] = await Promise.all([getTranslations(), listPatterns()]);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">{t("nav.patterns")}</h1>
      <Card>
        <CardContent className="pt-6">
          {patterns.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("costing.noPatterns")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("costing.patternCode")}</TableHead>
                  <TableHead>{t("inventory.name")}</TableHead>
                  <TableHead className="text-right">{t("costing.figureArea")}</TableHead>
                  <TableHead className="text-right">{t("costing.cutLength")}</TableHead>
                  <TableHead className="text-right">{t("costing.pieces")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {patterns.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono">{p.code}</TableCell>
                    <TableCell className="font-medium">{p.name}</TableCell>
                    <TableCell className="text-right">
                      {p.figureAreaM2 ? formatNumber(p.figureAreaM2.toString(), locale) : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      {p.cutLengthMm ? formatNumber(p.cutLengthMm.toString(), locale, 0) : "—"}
                    </TableCell>
                    <TableCell className="text-right">{p.pieceCount}</TableCell>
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
