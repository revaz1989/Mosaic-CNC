"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Download } from "lucide-react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { SLAB_STATUSES, SLAB_KINDS } from "@/lib/validation/slab";

interface Option {
  id: string;
  name: string;
}

export interface SlabFilterValues {
  q?: string;
  status?: string;
  materialId?: string;
  supplierId?: string;
  groupId?: string;
  kind?: string;
  batch?: string;
}

const selectClass =
  "h-10 max-w-full rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

export function SlabFilters({
  materials,
  suppliers,
  table = false,
  current,
  canExport,
}: {
  materials: Option[];
  suppliers: Option[];
  table?: boolean;
  current: SlabFilterValues;
  canExport: boolean;
}) {
  const t = useTranslations();
  const router = useRouter();
  const pathname = usePathname();
  const [q, setQ] = useState(current.q ?? "");

  function buildQuery(next: SlabFilterValues): string {
    const params = new URLSearchParams();
    if (next.batch) params.set("batch", next.batch);
    if (next.q) params.set("q", next.q);
    if (next.status) params.set("status", next.status);
    if (next.materialId) params.set("materialId", next.materialId);
    if (next.supplierId) params.set("supplierId", next.supplierId);
    if (next.groupId) params.set("groupId", next.groupId);
    if (next.kind && next.kind !== "all") params.set("kind", next.kind);
    return params.toString();
  }

  function apply(overrides: SlabFilterValues) {
    const merged = { ...current, q, ...overrides };
    if (overrides.kind === "reuse") delete merged.status;
    else if (overrides.status && merged.kind === "reuse") delete merged.kind;
    const qs = buildQuery(merged);
    router.push(
      table
        ? pathname + "?view=table&" + qs
        : qs
          ? `${pathname}?${qs}`
          : pathname,
    );
  }

  const exportQuery = buildQuery({ ...current, q });

  return (
    <div className="flex flex-wrap items-end gap-3">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          apply({ q });
        }}
        className="flex w-full items-end gap-2 sm:w-auto"
      >
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("inventory.searchPlaceholder")}
          className="min-w-0 flex-1 sm:w-64"
          aria-label={t("common.search")}
        />
        <Button type="submit" variant="secondary">
          {t("common.search")}
        </Button>
      </form>

      <select
        className={selectClass}
        value={current.status ?? ""}
        onChange={(e) => apply({ status: e.target.value || undefined })}
        aria-label={t("common.status")}
      >
        <option value="">{t("common.all")}</option>
        {SLAB_STATUSES.map((s) => (
          <option key={s} value={s}>
            {t(`slabStatus.${s}`)}
          </option>
        ))}
      </select>

      <select
        className={selectClass}
        value={current.kind ?? "all"}
        onChange={(e) => apply({ kind: e.target.value || undefined })}
        aria-label={t("inventory.kind")}
      >
        {SLAB_KINDS.map((k) => (
          <option key={k} value={k}>
            {t(`inventory.kind_${k}`)}
          </option>
        ))}
      </select>

      <select
        className={selectClass}
        value={current.materialId ?? ""}
        onChange={(e) => apply({ materialId: e.target.value || undefined })}
        aria-label={t("inventory.material")}
      >
        <option value="">{t("inventory.material")}</option>
        {materials.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
      </select>

      <select
        className={selectClass}
        value={current.supplierId ?? ""}
        onChange={(e) => apply({ supplierId: e.target.value || undefined })}
        aria-label={t("inventory.supplier")}
      >
        <option value="">{t("inventory.supplier")}</option>
        {suppliers.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>

      {canExport ? (
        <a
          href={`/api/v1/export/slabs${exportQuery ? `?${exportQuery}` : ""}`}
          className="ml-auto inline-flex h-10 items-center gap-2 rounded-md border border-[var(--color-border)] px-4 text-sm font-medium hover:bg-[var(--color-accent)]"
        >
          <Download className="size-4" />
          {t("inventory.exportCsv")}
        </a>
      ) : null}
    </div>
  );
}
