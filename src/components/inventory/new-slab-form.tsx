"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { createSlabAction, type SlabFormState } from "@/server/actions/inventory";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface MaterialOpt {
  id: string;
  name: string;
  type: string;
}
interface Opt {
  id: string;
  name: string;
}
interface GroupOpt {
  id: string;
  groupCode: string;
  name: string | null;
}

const selectClass =
  "flex h-10 w-full rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

export function NewSlabForm({
  locale,
  materials,
  suppliers,
  groups,
}: {
  locale: string;
  materials: MaterialOpt[];
  suppliers: Opt[];
  groups: GroupOpt[];
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<SlabFormState, FormData>(
    createSlabAction,
    {},
  );
  const v = state.values ?? {};

  return (
    <form action={formAction} className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />

      <div className="flex flex-col gap-2">
        <Label htmlFor="materialId">{t("inventory.material")}</Label>
        <select
          key={v.materialId ?? "material-empty"}
          id="materialId"
          name="materialId"
          required
          className={selectClass}
          defaultValue={v.materialId}
        >
          {materials.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} ({m.type})
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="supplierId">
          {t("inventory.supplier")}{" "}
          <span className="text-[var(--color-muted-foreground)]">
            ({t("common.optional")})
          </span>
        </Label>
        <select
          key={v.supplierId ?? "supplier-empty"}
          id="supplierId"
          name="supplierId"
          className={selectClass}
          defaultValue={v.supplierId ?? ""}
        >
          <option value="">—</option>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="groupId">
          {t("inventory.group")}{" "}
          <span className="text-[var(--color-muted-foreground)]">
            ({t("common.optional")})
          </span>
        </Label>
        <select
          key={v.groupId ?? "group-empty"}
          id="groupId"
          name="groupId"
          className={selectClass}
          defaultValue={v.groupId ?? ""}
        >
          <option value="">—</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.groupCode}
              {g.name ? ` · ${g.name}` : ""}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="batchCode">
          {t("inventory.batch")}{" "}
          <span className="text-[var(--color-muted-foreground)]">
            ({t("common.optional")})
          </span>
        </Label>
        <Input id="batchCode" name="batchCode" defaultValue={v.batchCode ?? ""} />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="widthMm">{t("inventory.width")}</Label>
        <Input id="widthMm" name="widthMm" type="number" step="0.01" min="0.01" required defaultValue={v.widthMm ?? ""} />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="heightMm">{t("inventory.height")}</Label>
        <Input id="heightMm" name="heightMm" type="number" step="0.01" min="0.01" required defaultValue={v.heightMm ?? ""} />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="thicknessMm">
          {t("inventory.thickness")}{" "}
          <span className="text-[var(--color-muted-foreground)]">
            ({t("common.optional")})
          </span>
        </Label>
        <Input id="thicknessMm" name="thicknessMm" type="number" step="0.01" min="0.01" defaultValue={v.thicknessMm ?? ""} />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="costAmount">{t("inventory.costAmount")}</Label>
        <Input id="costAmount" name="costAmount" type="number" step="0.01" min="0" required defaultValue={v.costAmount ?? ""} />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="currency">{t("inventory.currency")}</Label>
        <Input id="currency" name="currency" defaultValue={v.currency || "GEL"} maxLength={8} />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="location">
          {t("inventory.location")}{" "}
          <span className="text-[var(--color-muted-foreground)]">
            ({t("common.optional")})
          </span>
        </Label>
        <Input id="location" name="location" defaultValue={v.location ?? ""} />
      </div>

      <div className="flex flex-col gap-2 md:col-span-2">
        <Label htmlFor="veiningNotes">
          {t("inventory.veiningNotes")}{" "}
          <span className="text-[var(--color-muted-foreground)]">
            ({t("common.optional")})
          </span>
        </Label>
        <Input id="veiningNotes" name="veiningNotes" defaultValue={v.veiningNotes ?? ""} />
      </div>

      <div className="flex flex-col gap-2 md:col-span-2">
        <Label htmlFor="notes">
          {t("common.notes")}{" "}
          <span className="text-[var(--color-muted-foreground)]">
            ({t("common.optional")})
          </span>
        </Label>
        <Input id="notes" name="notes" defaultValue={v.notes ?? ""} />
      </div>

      <div className="flex flex-col gap-2 md:col-span-2">
        <Label htmlFor="image">
          {t("inventory.photo")}{" "}
          <span className="text-[var(--color-muted-foreground)]">
            ({t("common.optional")})
          </span>
        </Label>
        <input
          id="image"
          name="image"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="text-sm"
        />
        <span className="text-xs text-[var(--color-muted-foreground)]">
          {t("inventory.photoHint")}
        </span>
      </div>

      {state.error ? (
        <p className="text-sm text-[var(--color-destructive)] md:col-span-2" role="alert">
          {t(state.error)}
        </p>
      ) : null}

      <div className="md:col-span-2">
        <Button type="submit" disabled={pending}>
          {t("common.create")}
        </Button>
      </div>
    </form>
  );
}
