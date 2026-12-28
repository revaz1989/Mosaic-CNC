import { OutlineEditor } from "@/components/inventory/outline-editor";
import { remnant } from "@/server/services/remnant";
import { notFound } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, Printer } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { inventoryUser } from "../../access";
import { hasPermission } from "@/lib/permissions";
import { getSlab, isReserved } from "@/server/services/inventory.service";
import { deleteSlabAction } from "@/server/actions/inventory";
import {
  materialOptions,
  supplierOptions,
  groupOptions,
} from "@/server/services/catalog.service";
import { SlabStatusBadge } from "@/components/inventory/slab-status-badge";
import {
  ConsumeForm,
  OffcutForm,
  EditSlabForm,
} from "@/components/inventory/slab-forms";
import { DeleteButton } from "@/components/shared/delete-button";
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
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/format";

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs uppercase tracking-wide text-[var(--color-muted-foreground)]">
        {label}
      </dt>
      <dd className="text-sm">{value || "—"}</dd>
    </div>
  );
}

export default async function SlabDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await inventoryUser(locale);

  const [t, slab] = await Promise.all([getTranslations(), getSlab(id)]);

  if (!slab) notFound();

  const geometry = remnant({
    ...slab,
    movements: slab.movements.filter(
      (m) =>
        Number(m.areaChangeM2) !== 0 ||
        (m.metadata as { outlineConfirmed?: boolean } | null)
          ?.outlineConfirmed === true,
    ),
  });
  const reserved = isReserved(slab);
  const status = reserved ? "RESERVED" : slab.status;
  const canViewCosts = hasPermission(user.role, "STOCK_COSTS_VIEW");
  const canEdit = !reserved && hasPermission(user.role, "SLABS_EDIT");
  const canConsume =
    (status === "IN_STOCK" || status === "PARTLY_USED") &&
    Number(slab.remainingUsableAreaM2) > 0 &&
    hasPermission(user.role, "SLABS_CONSUME");

  const [materials, suppliers, groups] = canEdit
    ? await Promise.all([materialOptions(), supplierOptions(), groupOptions()])
    : [[], [], []];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Button asChild variant="ghost" size="sm">
            <Link href="/inventory/slabs">
              <ArrowLeft className="size-4" />
              {t("common.back")}
            </Link>
          </Button>
          <h1 className="font-mono text-2xl font-bold">{slab.slabCode}</h1>
          <SlabStatusBadge status={status} label={t(`slabStatus.${status}`)} />
          {slab.parentSlab ? (
            <Link
              href={`/inventory/slabs/${slab.parentSlab.id}`}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--color-accent)] px-2.5 py-1 text-xs font-medium text-[var(--color-foreground)] hover:underline"
            >
              {t("inventory.remnantOf", { code: slab.parentSlab.slabCode })}
            </Link>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          {canEdit ? (
            <DeleteButton
              action={deleteSlabAction}
              id={slab.id}
              locale={locale}
              label={slab.slabCode}
              redirectTo="slabs"
            />
          ) : null}
          <Button asChild variant="outline" size="sm">
            <Link href={`/inventory/labels?slabIds=${slab.id}`}>
              <Printer className="size-4" />
              {t("inventory.printLabel")}
            </Link>
          </Button>
        </div>
      </div>

      {reserved && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          {locale === "ka"
            ? "ფილა დაჯავშნილია. მისი გამოყენება ან გათავისუფლება მხოლოდ წარმოების პროექტიდან შეიძლება."
            : "Reserved for production. Use or release this slab from its project."}
          {slab.reservedJobId && hasPermission(user.role, "JOBS_VIEW") && (
            <Link
              href={`/production/jobs/${slab.reservedJobId}`}
              className="font-medium underline"
            >
              {locale === "ka" ? "პროექტის ნახვა" : "View project"}
            </Link>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{t("inventory.details")}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-4 md:grid-cols-3">
              <Detail
                label={t("inventory.material")}
                value={slab.material.name}
              />
              <Detail
                label={t("inventory.color")}
                value={slab.material.color}
              />
              <Detail
                label={t("inventory.finish")}
                value={slab.material.finish}
              />
              <Detail
                label={t("inventory.supplier")}
                value={slab.supplier?.name}
              />
              <Detail
                label={t("inventory.group")}
                value={slab.group?.groupCode}
              />
              <Detail label={t("inventory.batch")} value={slab.batchCode} />
              <Detail
                label={t("inventory.dimensions")}
                value={`${formatNumber(slab.widthMm.toString(), locale, 2)} × ${formatNumber(slab.heightMm.toString(), locale, 2)} mm`}
              />
              <Detail
                label={t("inventory.originalArea")}
                value={`${formatNumber(slab.originalAreaM2.toString(), locale)} m²`}
              />
              <Detail
                label={t("inventory.remainingArea")}
                value={`${formatNumber(slab.remainingUsableAreaM2.toString(), locale)} m²`}
              />
              {canViewCosts && (
                <>
                  <Detail
                    label={t("inventory.cost")}
                    value={formatCurrency(
                      slab.costAmount.toString(),
                      slab.currency,
                      locale,
                    )}
                  />
                  <Detail
                    label={t("inventory.costPerM2")}
                    value={formatCurrency(
                      slab.costPerM2.toString(),
                      slab.currency,
                      locale,
                    )}
                  />
                </>
              )}
              <Detail label={t("inventory.location")} value={slab.location} />
              {slab.parentSlab ? (
                <Detail
                  label={t("inventory.parentSlab")}
                  value={
                    <Link
                      href={`/inventory/slabs/${slab.parentSlab.id}`}
                      className="font-mono text-[var(--color-primary)] hover:underline"
                    >
                      {slab.parentSlab.slabCode}
                    </Link>
                  }
                />
              ) : null}
            </dl>

            {slab.veiningNotes || slab.notes ? (
              <div className="mt-4 flex flex-col gap-2 border-t border-[var(--color-border)] pt-4">
                {slab.veiningNotes ? (
                  <Detail
                    label={t("inventory.veiningNotes")}
                    value={slab.veiningNotes}
                  />
                ) : null}
                {slab.notes ? (
                  <Detail label={t("common.notes")} value={slab.notes} />
                ) : null}
              </div>
            ) : null}

            {slab.offcuts.length > 0 ? (
              <div className="mt-4 border-t border-[var(--color-border)] pt-4">
                <p className="mb-2 text-xs uppercase tracking-wide text-[var(--color-muted-foreground)]">
                  {t("inventory.offcuts")}
                </p>
                <div className="flex flex-wrap gap-2">
                  {slab.offcuts.map((o) => (
                    <Link
                      key={o.id}
                      href={`/inventory/slabs/${o.id}`}
                      className="rounded-md border border-[var(--color-border)] px-2 py-1 font-mono text-xs text-[var(--color-primary)] hover:underline"
                    >
                      {o.slabCode}
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("inventory.barcode")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/v1/labels/slabs/${slab.id}/barcode`}
              alt={slab.barcodeValue}
              className="w-full max-w-[240px]"
            />
            <span className="font-mono text-sm">{slab.barcodeValue}</span>
          </CardContent>
        </Card>
      </div>

      {canConsume ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>{t("inventory.consume")}</CardTitle>
            </CardHeader>
            <CardContent>
              <ConsumeForm
                id={slab.id}
                version={slab.version}
                locale={locale}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("inventory.splitOffcut")}</CardTitle>
            </CardHeader>
            <CardContent>
              <OffcutForm id={slab.id} version={slab.version} locale={locale} />
            </CardContent>
          </Card>
        </div>
      ) : null}

      {canEdit ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("inventory.editSlab")}</CardTitle>
          </CardHeader>
          <CardContent>
            <EditSlabForm
              id={slab.id}
              version={slab.version}
              locale={locale}
              materials={materials.map((m) => ({
                id: m.id,
                name: m.name,
                type: m.type,
              }))}
              suppliers={suppliers}
              groups={groups}
              current={{
                materialId: slab.materialId,
                supplierId: slab.supplierId,
                groupId: slab.groupId,
                location: slab.location,
                batchCode: slab.batchCode,
                veiningNotes: slab.veiningNotes,
                notes: slab.notes,
              }}
            />
          </CardContent>
        </Card>
      ) : null}

      {canEdit &&
        (status === "PARTLY_USED" ||
          (status === "IN_STOCK" && slab.parentSlabId)) &&
        Number(slab.remainingUsableAreaM2) > 0 && (
          <OutlineEditor
            key={slab.version}
            id={id}
            version={slab.version}
            w={Number(slab.widthMm)}
            h={Number(slab.heightMm)}
            area={Number(slab.remainingUsableAreaM2)}
            ka={locale === "ka"}
            replace={!!geometry}
          />
        )}
      {geometry && (
        <Card>
          <CardHeader>
            <CardTitle>
              {locale === "ka"
                ? "ნარჩენის დადასტურებული კონტური"
                : "Verified remnant geometry"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <svg
              role="img"
              aria-label={slab.slabCode}
              className="w-full max-h-80"
              viewBox={"0 0 " + slab.widthMm + " " + slab.heightMm}
            >
              <rect width="100%" height="100%" fill="#37695f" />
              {geometry.holes.map((ring, i) => (
                <polygon
                  key={i}
                  points={ring.map((p) => p.join(",")).join(" ")}
                  fill="white"
                />
              ))}
            </svg>
            <p className="mt-3 text-sm">
              {locale === "ka"
                ? "მწვანე — დარჩენილი ქვა · თეთრი — ამოჭრილი ნაწილი"
                : "Green — remaining stone · White — previous cuts"}{" "}
              · {Number(slab.remainingUsableAreaM2)} m²
            </p>
          </CardContent>
        </Card>
      )}
      <Card>
        <CardHeader>
          <CardTitle>{t("inventory.movementLog")}</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("common.createdAt")}</TableHead>
                <TableHead>{t("common.status")}</TableHead>
                <TableHead className="text-right">
                  {t("inventory.areaBefore")}
                </TableHead>
                <TableHead className="text-right">
                  {t("inventory.areaChange")}
                </TableHead>
                <TableHead className="text-right">
                  {t("inventory.areaAfter")}
                </TableHead>
                <TableHead>{t("inventory.reason")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {slab.movements.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="whitespace-nowrap text-[var(--color-muted-foreground)]">
                    {formatDateTime(m.createdAt, locale)}
                  </TableCell>
                  <TableCell>{t(`movementType.${m.movementType}`)}</TableCell>
                  <TableCell className="text-right">
                    {m.areaBeforeM2 != null
                      ? formatNumber(m.areaBeforeM2.toString(), locale)
                      : "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    {m.areaChangeM2 != null
                      ? formatNumber(m.areaChangeM2.toString(), locale)
                      : "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    {m.areaAfterM2 != null
                      ? formatNumber(m.areaAfterM2.toString(), locale)
                      : "—"}
                  </TableCell>
                  <TableCell className="text-[var(--color-muted-foreground)]">
                    {m.reason ?? "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
