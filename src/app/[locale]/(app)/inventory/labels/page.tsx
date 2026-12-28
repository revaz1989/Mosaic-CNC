import { SlabQr } from "@/components/inventory/slab-qr";
import { inventoryUser } from "../access";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getSlabsForLabels } from "@/server/services/inventory.service";
import { PrintButton } from "@/components/inventory/print-button";
import { formatNumber } from "@/lib/format";

export default async function LabelsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  await inventoryUser(locale);
  const sp = await searchParams;
  const t = await getTranslations();

  const ids =
    typeof sp.slabIds === "string" && sp.slabIds.length > 0
      ? sp.slabIds.split(",").filter(Boolean)
      : null;

  const slabs = await getSlabsForLabels(ids);

  return (
    <div className="flex flex-col gap-6">
      <div className="no-print flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t("inventory.labelsTitle")}</h1>
          <p className="text-sm text-[var(--color-muted-foreground)]">
            {t("inventory.labelsHint")}
          </p>
        </div>
        <PrintButton label={t("inventory.printLabels")} />
      </div>

      {slabs.length === 0 ? (
        <p className="rounded-md border border-[var(--color-border)] bg-[var(--color-card)] p-4 text-sm text-[var(--color-muted-foreground)]">
          {t("inventory.noLabels")}
        </p>
      ) : (
        <>
          <style>{`
            @media print {
              #slab-label-grid.print-single .slab-label-card {
                display: none !important;
              }

              #slab-label-grid.print-single .slab-label-card.print-target {
                display: flex !important;
              }
            }
          `}</style>
          <div
            id="slab-label-grid"
            className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4"
          >
            {slabs.map((s) => {
              const labelId = `slab-label-${s.id}`;

              return (
                <div
                  key={s.id}
                  id={labelId}
                  className="slab-label-card flex flex-col gap-1 rounded-md border border-[var(--color-border)] bg-white p-3 text-black"
                >
                  <div className="no-print mb-2 flex justify-end">
                    <PrintButton
                      label={t("inventory.printLabel")}
                      ariaLabel={`${t("inventory.printLabel")} ${s.slabCode}`}
                      targetId={labelId}
                      targetRootId="slab-label-grid"
                      variant="outline"
                      size="sm"
                    />
                  </div>
                  <span className="font-mono text-sm font-bold">
                    {s.slabCode}
                  </span>
                  <span className="text-xs">
                    {s.material.name}
                    {s.material.color ? ` / ${s.material.color}` : ""}
                    {s.material.finish ? ` / ${s.material.finish}` : ""}
                  </span>
                  <span className="text-xs text-neutral-600">
                    {formatNumber(s.widthMm.toString(), locale, 0)} x{" "}
                    {formatNumber(s.heightMm.toString(), locale, 0)} mm
                  </span>
                  <SlabQr value={s.barcodeValue} />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/v1/labels/slabs/${s.id}/barcode`}
                    alt={s.barcodeValue}
                    className="mt-1 w-full"
                  />
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
