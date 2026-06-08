import { setRequestLocale, getTranslations } from "next-intl/server";
import { Plus, Printer, Tags } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { listSlabs } from "@/server/services/inventory.service";
import { deleteSlabAction } from "@/server/actions/inventory";
import { materialOptions, supplierOptions } from "@/server/services/catalog.service";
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
import { formatCurrency, formatNumber } from "@/lib/format";

export default async function SlabsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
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

  const [t, user, { rows, total, page, pageSize }, materials, suppliers] =
    await Promise.all([
      getTranslations(),
      getCurrentUser(),
      listSlabs(filter),
      materialOptions(),
      supplierOptions(),
    ]);

  const canCreate = user ? hasPermission(user.role, "SLABS_CREATE") : false;
  const canExport = user ? hasPermission(user.role, "SLABS_EXPORT") : false;
  const canDelete = user ? hasPermission(user.role, "SLABS_EDIT") : false;
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  function pageHref(targetPage: number) {
    const p = new URLSearchParams();
    if (filter.q) p.set("q", filter.q);
    if (filter.status) p.set("status", filter.status);
    if (filter.materialId) p.set("materialId", filter.materialId);
    if (filter.supplierId) p.set("supplierId", filter.supplierId);
    if (filter.groupId) p.set("groupId", filter.groupId);
    if (filter.kind && filter.kind !== "all") p.set("kind", filter.kind);
    p.set("page", String(targetPage));
    return `/inventory/slabs?${p.toString()}`;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t("inventory.slabsTitle")}</h1>
        <div className="flex items-center gap-2">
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

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-[var(--color-muted-foreground)]">
          {t("inventory.scanToFind")}
        </span>
        <div className="w-full max-w-sm">
          <ScanForm locale={locale} autoFocus={false} />
        </div>
      </div>

      <SlabFilters
        materials={materials.map((m) => ({ id: m.id, name: m.name }))}
        suppliers={suppliers}
        current={{
          q: filter.q,
          status: filter.status,
          materialId: filter.materialId,
          supplierId: filter.supplierId,
          groupId: filter.groupId,
          kind: filter.kind,
        }}
        canExport={canExport}
      />

      <Card>
        <CardContent className="pt-6">
          {rows.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("inventory.noSlabs")}
            </p>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-16">{t("inventory.photo")}</TableHead>
                    <TableHead>{t("inventory.slabCode")}</TableHead>
                    <TableHead>{t("inventory.material")}</TableHead>
                    <TableHead>{t("common.status")}</TableHead>
                    <TableHead className="text-right">
                      {t("inventory.remainingArea")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("inventory.costPerM2")}
                    </TableHead>
                    <TableHead className="text-right">{t("common.actions")}</TableHead>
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
                                ? t("inventory.remnantOf", { code: s.parentSlab.slabCode })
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
                          status={s.status}
                          label={t(`slabStatus.${s.status}`)}
                        />
                      </TableCell>
                      <TableCell className="text-right">
                        {formatNumber(s.remainingUsableAreaM2.toString(), locale)} m²
                      </TableCell>
                      <TableCell className="text-right">
                        {formatCurrency(s.costPerM2.toString(), s.currency, locale)}
                      </TableCell>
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
                          {canDelete ? (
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
    </div>
  );
}
