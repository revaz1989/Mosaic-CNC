import { SlabQr } from "@/components/inventory/slab-qr";
import { remnant } from "@/server/services/remnant";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Plus, Printer, Tags } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { inventoryUser } from "../access";
import { hasPermission } from "@/lib/permissions";
import {
  listSlabs,
  isReserved,
  getStockSummary,
  getLatestMovements,
} from "@/server/services/inventory.service";
import { deleteSlabAction } from "@/server/actions/inventory";
import {
  materialOptions,
  supplierOptions,
} from "@/server/services/catalog.service";
import { slabFilterSchema } from "@/lib/validation/slab";
import { SlabFilters } from "@/components/inventory/slab-filters";
import { ScanForm } from "@/components/inventory/scan-form";
import { SlabStatusBadge } from "@/components/inventory/slab-status-badge";
import { DeleteButton } from "@/components/shared/delete-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency, formatNumber, formatDateTime } from "@/lib/format";

export default async function SlabsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await inventoryUser(locale);
  const sp = await searchParams;

  const filter = slabFilterSchema.parse({
    q: typeof sp.q === "string" ? sp.q : undefined,
    status: typeof sp.status === "string" ? sp.status : undefined,
    materialId: typeof sp.materialId === "string" ? sp.materialId : undefined,
    supplierId: typeof sp.supplierId === "string" ? sp.supplierId : undefined,
    groupId: typeof sp.groupId === "string" ? sp.groupId : undefined,
    kind: typeof sp.kind === "string" ? sp.kind : undefined,
    batch: typeof sp.batch === "string" ? sp.batch : undefined,
    page: typeof sp.page === "string" ? sp.page : undefined,
  });

  const [
    t,
    { rows, total, page, pageSize },
    materials,
    suppliers,
    summary,
    movements,
  ] = await Promise.all([
    getTranslations(),
    listSlabs(filter),
    materialOptions(),
    supplierOptions(),
    getStockSummary(),
    getLatestMovements(),
  ]);

  const canCreate = hasPermission(user.role, "SLABS_CREATE");
  const canViewCosts = hasPermission(user.role, "STOCK_COSTS_VIEW");
  const canExport = canViewCosts && hasPermission(user.role, "SLABS_EXPORT");
  const canDelete = hasPermission(user.role, "SLABS_EDIT");
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const ka = locale === "ka",
    grid = sp.view !== "table";
  function pageHref(targetPage: number, table = !grid, quick?: string) {
    const p = new URLSearchParams();
    if (filter.q) p.set("q", filter.q);
    if (filter.status) p.set("status", filter.status);
    if (filter.materialId) p.set("materialId", filter.materialId);
    if (filter.supplierId) p.set("supplierId", filter.supplierId);
    if (filter.batch) p.set("batch", filter.batch);
    if (filter.groupId) p.set("groupId", filter.groupId);
    if (filter.kind && filter.kind !== "all") p.set("kind", filter.kind);

    if (table) p.set("view", "table");
    if (quick) {
      p.delete("kind");
      p.delete("status");
      if (quick === "full") {
        p.set("kind", "purchased");
        p.set("status", "IN_STOCK");
      } else if (quick === "reuse") p.set("kind", "reuse");
      else if (quick !== "all") p.set("status", quick);
    }
    p.set("page", String(targetPage));
    return `/inventory/slabs?${p.toString()}`;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("inventory.slabsTitle")}</h1>
        <div className="flex flex-wrap items-center gap-2">
          {rows.length > 0 ? (
            <Button asChild variant="outline">
              <Link
                href={`/inventory/labels?slabIds=${rows.map((s) => s.id).join(",")}`}
              >
                <Tags className="size-4" />
                {t("inventory.printLabels")}
              </Link>
            </Button>
          ) : null}
          {canCreate ? (
            <Button asChild>
              <Link href="/inventory/slabs/new">
                <Plus className="size-4" />
                {t("inventory.newSlab")}
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          {
            label: locale === "ka" ? "ხელმისაწვდომი" : "Available",
            data: summary.available,
          },
          {
            label: t("dashboard.reserved"),
            data: summary.reserved,
            href: "/inventory/slabs?status=RESERVED",
          },
          {
            label: t("dashboard.remnantArea"),
            data: summary.remnants,
            href: "/inventory/slabs?kind=reuse",
          },
        ].map(({ label, data, href }) => (
          <div key={label} className="rounded-xl border bg-white px-4 py-3">
            <dt className="text-sm text-slate-600">
              {href ? (
                <Link href={href} className="underline underline-offset-4">
                  {label}
                </Link>
              ) : (
                label
              )}
            </dt>
            <dd className="mt-1 font-semibold tabular-nums">
              {formatNumber(
                data._sum.remainingUsableAreaM2?.toString() ?? "0",
                locale,
              )}{" "}
              m²
              <span className="ml-2 text-sm font-normal text-slate-600">
                ({formatNumber(data._count, locale)})
              </span>
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-[var(--color-muted-foreground)]">
          {t("inventory.scanToFind")}
        </span>
        <div className="w-full max-w-sm">
          <ScanForm locale={locale} autoFocus={false} />
        </div>
      </div>

      <SlabFilters
        table={!grid}
        materials={materials.map((m) => ({ id: m.id, name: m.name }))}
        suppliers={suppliers}
        current={{
          q: filter.q,
          batch: filter.batch,
          status: filter.status,
          materialId: filter.materialId,
          supplierId: filter.supplierId,
          groupId: filter.groupId,
          kind: filter.kind,
        }}
        canExport={canExport}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            ["all", ka ? "ყველა" : "All"],
            ["full", ka ? "მთელი ფილები" : "Full slabs"],
            ["reuse", ka ? "ნარჩენები" : "Remnants"],
            ["RESERVED", ka ? "დაჯავშნილი" : "Reserved"],
            ["CONSUMED", ka ? "ამოწურული" : "Depleted"],
          ].map(([key, label]) => (
            <Link
              key={key}
              className="rounded-full border bg-white px-4 py-2 text-sm hover:bg-accent"
              href={pageHref(1, !grid, key)}
            >
              {label}
            </Link>
          ))}
        </div>
        <div className="flex gap-2">
          {[ka ? "ბარათები" : "Cards", ka ? "ცხრილი" : "Table"].map(
            (label, i) => (
              <Button
                key={label}
                asChild
                variant={grid === (i === 0) ? "default" : "outline"}
              >
                <Link href={pageHref(page, i === 1)}>{label}</Link>
              </Button>
            ),
          )}
        </div>
      </div>
      <Card>
        <CardContent className="pt-6">
          {rows.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {locale === "ka" ? "ფილები ვერ მოიძებნა." : "No slabs found."}
            </p>
          ) : (
            <>
              {grid ? (
                <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,285px),1fr))]">
                  {rows.map((s) => {
                    const width = Number(s.widthMm),
                      height = Number(s.heightMm),
                      left = Number(s.remainingUsableAreaM2),
                      original = Number(s.originalAreaM2),
                      used = original
                        ? Math.min(
                            100,
                            Math.max(0, 100 * (1 - left / original)),
                          )
                        : 0;
                    const shape = remnant(s),
                      status = isReserved(s) ? "RESERVED" : s.status;

                    return (
                      <article
                        key={s.id}
                        className="overflow-hidden rounded-2xl border bg-white shadow-sm"
                      >
                        <Link
                          href={"/inventory/slabs/" + s.id}
                          className="block hover:bg-stone-50"
                        >
                          <div className="relative flex h-48 items-center justify-center bg-[#eff0e7]">
                            {s.image && (
                              <div
                                role="img"
                                aria-label={s.material.name}
                                className="absolute inset-0 bg-cover bg-center"
                                style={{
                                  backgroundImage:
                                    "url(/api/v1/slabs/" + s.id + "/image)",
                                }}
                              />
                            )}
                            {(!s.image || shape) && width > 0 && height > 0 && (
                              <svg
                                className={
                                  s.image
                                    ? "absolute right-2 bottom-2 h-24 w-36 rounded bg-white/95 p-2"
                                    : "h-36 w-4/5"
                                }
                                viewBox={`0 0 ${width} ${height}`}
                              >
                                <path
                                  fill={shape ? "#667749" : "#c5c9b5"}
                                  fillRule="evenodd"
                                  d={
                                    "M0 0H" +
                                    width +
                                    "V" +
                                    height +
                                    "H0Z" +
                                    (shape?.holes
                                      .map((r) => "M" + r.join("L") + "Z")
                                      .join("") ?? "")
                                  }
                                />
                              </svg>
                            )}
                            <span className="absolute top-3 left-3">
                              <SlabStatusBadge
                                status={status}
                                label={t(`slabStatus.${status}`)}
                              />
                            </span>
                          </div>
                          <div className="space-y-2 p-4 text-sm">
                            <div className="flex justify-between gap-2">
                              <strong className="break-all text-lg">
                                {s.material.name}
                              </strong>
                              <span>{s.slabCode}</span>
                            </div>
                            <p>
                              {width || "—"} × {height || "—"} ×{" "}
                              {s.thicknessMm?.toString() || "—"} mm
                            </p>
                            {(shape ||
                              status === "PARTLY_USED" ||
                              s.parentSlabId ||
                              (used > 0 && left > 0)) && (
                              <p className="text-xs">
                                {shape
                                  ? ka
                                    ? "დადასტურებული კონტური"
                                    : "Verified contour"
                                  : used > 0
                                    ? ka
                                      ? "კონტური დაუდასტურებელია"
                                      : "Unverified outline"
                                    : t("inventory.remnant")}
                              </p>
                            )}
                            <div className="flex justify-between">
                              <span>
                                {ka ? "გამოყენება" : "Used"} {used.toFixed(1)}%
                              </span>
                              <b>
                                {left} m² {ka ? "დარჩა" : "left"}
                              </b>
                            </div>
                            <div className="h-2 overflow-hidden rounded bg-[#e2e8d2]">
                              <div
                                className="h-full bg-[#657747]"
                                style={{ width: used + "%" }}
                              />
                            </div>
                            <p>
                              {ka ? "მდებარეობა" : "Location"} ·{" "}
                              {s.location || "—"}
                            </p>
                            {canViewCosts && (
                              <p>
                                {formatCurrency(
                                  s.costPerM2.toString(),
                                  s.currency,
                                  locale,
                                )}
                                /m² ·{" "}
                                {formatCurrency(
                                  String(Number(s.costPerM2) * left),
                                  s.currency,
                                  locale,
                                )}
                              </p>
                            )}
                          </div>
                        </Link>
                        <Link
                          href={"/inventory/labels?slabIds=" + s.id}
                          className="flex items-center justify-between border-t px-4 py-1 text-sm"
                        >
                          {t("inventory.printLabel")}
                          <SlabQr value={s.barcodeValue} />
                        </Link>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-16">
                        {t("inventory.photo")}
                      </TableHead>
                      <TableHead>{t("inventory.slabCode")}</TableHead>
                      <TableHead>{t("inventory.material")}</TableHead>
                      <TableHead>{t("common.status")}</TableHead>
                      <TableHead className="text-right">
                        {t("inventory.remainingArea")}
                      </TableHead>
                      {canViewCosts && (
                        <TableHead className="text-right">
                          {t("inventory.costPerM2")}
                        </TableHead>
                      )}
                      <TableHead className="text-right">
                        {t("common.actions")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((s) => (
                      <TableRow key={s.id}>
                        <TableCell>
                          {s.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={`/api/v1/slabs/${s.id}/image`}
                              alt=""
                              className="size-12 rounded border border-[var(--color-border)] object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <div
                              className="size-12 rounded bg-[var(--color-muted)]"
                              aria-hidden
                            />
                          )}
                        </TableCell>
                        <TableCell className="font-mono">
                          <Link
                            href={`/inventory/slabs/${s.id}`}
                            className="text-[var(--color-primary)] hover:underline"
                          >
                            {s.slabCode}
                          </Link>
                          {s.parentSlabId ? (
                            <span
                              className="ml-2 rounded bg-[var(--color-accent)] px-1.5 py-0.5 align-middle font-sans text-[10px] font-medium uppercase tracking-wide text-[var(--color-muted-foreground)]"
                              title={
                                s.parentSlab
                                  ? t("inventory.remnantOf", {
                                      code: s.parentSlab.slabCode,
                                    })
                                  : undefined
                              }
                            >
                              {t("inventory.remnant")}
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          {s.material.name}
                          {s.material.color ? (
                            <span className="text-[var(--color-muted-foreground)]">
                              {" "}
                              · {s.material.color}
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <SlabStatusBadge
                            status={isReserved(s) ? "RESERVED" : s.status}
                            label={t(
                              `slabStatus.${isReserved(s) ? "RESERVED" : s.status}`,
                            )}
                          />
                        </TableCell>
                        <TableCell className="text-right">
                          {formatNumber(
                            s.remainingUsableAreaM2.toString(),
                            locale,
                          )}{" "}
                          m²
                        </TableCell>
                        {canViewCosts && (
                          <TableCell className="text-right">
                            {formatCurrency(
                              s.costPerM2.toString(),
                              s.currency,
                              locale,
                            )}
                          </TableCell>
                        )}
                        <TableCell>
                          <div className="flex justify-end gap-2">
                            <Button asChild variant="outline" size="icon">
                              <Link
                                href={`/inventory/labels?slabIds=${s.id}`}
                                aria-label={`${t("inventory.printLabel")} ${s.slabCode}`}
                                title={`${t("inventory.printLabel")} ${s.slabCode}`}
                              >
                                <Printer className="size-4" />
                                <span className="sr-only">
                                  {t("inventory.printLabel")}
                                </span>
                              </Link>
                            </Button>
                            {canDelete && !isReserved(s) ? (
                              <DeleteButton
                                action={deleteSlabAction}
                                id={s.id}
                                locale={locale}
                                label={s.slabCode}
                              />
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}

              <div className="mt-4 flex items-center justify-between text-sm">
                <span className="text-[var(--color-muted-foreground)]">
                  {t("inventory.showing", { from, to, total })}
                </span>
                <div className="flex gap-2">
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                  >
                    <Link href={pageHref(Math.max(1, page - 1))}>
                      {t("common.previous")}
                    </Link>
                  </Button>
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                  >
                    <Link href={pageHref(Math.min(totalPages, page + 1))}>
                      {t("common.next")}
                    </Link>
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <details className="rounded-xl border bg-white p-4">
        <summary className="cursor-pointer font-medium">
          {t("dashboard.latestMovements")}
        </summary>
        {movements.length === 0 ? (
          <p className="pt-3 text-sm text-slate-600">
            {t("dashboard.noMovements")}
          </p>
        ) : (
          <ul className="mt-3 divide-y">
            {movements.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-sm"
              >
                <Link
                  className="font-mono underline"
                  href={`/inventory/slabs/${entry.slab.id}`}
                >
                  {entry.slab.slabCode}
                </Link>
                {t(`movementType.${entry.movementType}`)}
                {entry.areaAfterM2 != null && (
                  <span>
                    {formatNumber(entry.areaAfterM2.toString(), locale)} m²
                  </span>
                )}
                <span className="ml-auto text-slate-600">
                  {formatDateTime(entry.createdAt, locale)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </details>
    </div>
  );
}
