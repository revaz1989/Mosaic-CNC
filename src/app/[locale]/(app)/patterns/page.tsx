import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Shapes } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { listPatterns } from "@/server/services/pattern.service";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatNumber, formatDate } from "@/lib/format";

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
  const canUse = hasPermission(user.role, "QUOTES_CREATE");

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">{t("nav.patterns")}</h1>
        <p className="mt-1 max-w-prose text-sm text-[var(--color-muted-foreground)]">
          {t("costing.patternsHint")}
        </p>
      </div>

      {patterns.length === 0 ? (
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("costing.noPatterns")}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {patterns.map((p) => {
            const geo = (p.geometry ?? {}) as unknown as {
              kind?: string;
              svg?: string;
            };
            const source =
              geo.kind === "dxf"
                ? t("costing.sourceDxf")
                : t("costing.sourceDrawn");
            return (
              <Card key={p.id} className="overflow-hidden">
                <div className="flex h-32 items-center justify-center border-b border-[var(--color-border)] bg-white p-2">
                  {geo.svg ? (
                    <div
                      className="max-h-28 w-full [&_svg]:mx-auto [&_svg]:h-28 [&_svg]:w-auto"
                      dangerouslySetInnerHTML={{ __html: geo.svg }}
                    />
                  ) : (
                    <Shapes className="size-10 text-[var(--color-muted-foreground)]/40" />
                  )}
                </div>
                <CardContent className="flex flex-col gap-2 pt-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-bold">{p.code}</span>
                    <span className="text-xs text-[var(--color-muted-foreground)]">
                      {source}
                    </span>
                  </div>
                  <p className="font-medium">{p.name}</p>
                  <dl className="grid grid-cols-3 gap-1 text-xs text-[var(--color-muted-foreground)]">
                    <div>
                      <dt>{t("costing.figureArea")}</dt>
                      <dd className="text-[var(--color-foreground)]">
                        {p.figureAreaM2
                          ? formatNumber(p.figureAreaM2.toString(), locale)
                          : "—"}{" "}
                        m²
                      </dd>
                    </div>
                    <div>
                      <dt>{t("costing.cutLength")}</dt>
                      <dd className="text-[var(--color-foreground)]">
                        {p.cutLengthMm
                          ? formatNumber(p.cutLengthMm.toString(), locale, 0)
                          : "—"}
                      </dd>
                    </div>
                    <div>
                      <dt>{t("costing.pieces")}</dt>
                      <dd className="text-[var(--color-foreground)]">
                        {p.pieceCount}
                      </dd>
                    </div>
                  </dl>
                  <p className="text-xs text-[var(--color-muted-foreground)]">
                    {formatDate(p.createdAt, locale)}
                  </p>
                  {canUse ? (
                    <Button
                      asChild
                      size="sm"
                      variant="outline"
                      className="mt-1 w-full"
                    >
                      <Link href={`/calculator?patternId=${p.id}`}>
                        {t("costing.openInCalculator")}
                      </Link>
                    </Button>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
