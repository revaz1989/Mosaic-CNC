"use client";

import { useActionState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  consumeSlabAction,
  splitOffcutAction,
  updateSlabAction,
  type SlabFormState,
} from "@/server/actions/inventory";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const selectClass =
  "flex h-10 w-full rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

interface Opt {
  id: string;
  name: string;
}
interface GroupOpt {
  id: string;
  groupCode: string;
  name: string | null;
}

export function ConsumeForm({
  id,
  version,
  locale,
}: {
  id: string;
  version: number;
  locale: string;
}) {
  const t = useTranslations();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState<SlabFormState, FormData>(
    consumeSlabAction,
    {},
  );

  useEffect(() => {
    if (state.success) {
      toast.success(t("inventory.areaConsumed"));
      formRef.current?.reset();
    }
  }, [state, t]);

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="areaUsedM2">{t("inventory.consumeArea")}</Label>
        <Input
          id="areaUsedM2"
          name="areaUsedM2"
          type="number"
          step="0.0001"
          min="0.0001"
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="reason">
          {t("inventory.reason")}{" "}
          <span className="text-[var(--color-muted-foreground)]">
            ({t("common.optional")})
          </span>
        </Label>
        <Input id="reason" name="reason" />
      </div>
      {state.error ? (
        <p className="text-sm text-[var(--color-destructive)]" role="alert">
          {t(state.error)}
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {t("inventory.consume")}
      </Button>
    </form>
  );
}

export function OffcutForm({
  id,
  version,
  locale,
}: {
  id: string;
  version: number;
  locale: string;
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<SlabFormState, FormData>(
    splitOffcutAction,
    {},
  );

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor="offcutWidth">{t("inventory.width")}</Label>
          <Input
            id="offcutWidth"
            name="widthMm"
            type="number"
            step="0.01"
            min="0.01"
            required
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="offcutHeight">{t("inventory.height")}</Label>
          <Input
            id="offcutHeight"
            name="heightMm"
            type="number"
            step="0.01"
            min="0.01"
            required
          />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="offcutNotes">
          {t("common.notes")}{" "}
          <span className="text-[var(--color-muted-foreground)]">
            ({t("common.optional")})
          </span>
        </Label>
        <Input id="offcutNotes" name="notes" />
      </div>
      {state.error ? (
        <p className="text-sm text-[var(--color-destructive)]" role="alert">
          {t(state.error)}
        </p>
      ) : null}
      <Button type="submit" variant="secondary" disabled={pending}>
        {t("inventory.splitOffcut")}
      </Button>
    </form>
  );
}

export function EditSlabForm({
  id,
  version,
  locale,
  materials,
  suppliers,
  groups,
  current,
}: {
  id: string;
  version: number;
  locale: string;
  materials: { id: string; name: string; type: string }[];
  suppliers: Opt[];
  groups: GroupOpt[];
  current: {
    materialId: string;
    supplierId: string | null;
    groupId: string | null;
    location: string | null;
    batchCode: string | null;
    veiningNotes: string | null;
    notes: string | null;
  };
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<SlabFormState, FormData>(
    updateSlabAction,
    {},
  );

  useEffect(() => {
    if (state.success) toast.success(t("inventory.slabUpdated"));
  }, [state, t]);

  return (
    <form action={formAction} className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />

      <div className="flex flex-col gap-2">
        <Label htmlFor="edit-materialId">{t("inventory.material")}</Label>
        <select
          id="edit-materialId"
          name="materialId"
          required
          defaultValue={current.materialId}
          className={selectClass}
        >
          {materials.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} ({m.type})
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="edit-supplierId">{t("inventory.supplier")}</Label>
        <select
          id="edit-supplierId"
          name="supplierId"
          defaultValue={current.supplierId ?? ""}
          className={selectClass}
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
        <Label htmlFor="edit-groupId">{t("inventory.group")}</Label>
        <select
          id="edit-groupId"
          name="groupId"
          defaultValue={current.groupId ?? ""}
          className={selectClass}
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
        <Label htmlFor="edit-batchCode">{t("inventory.batch")}</Label>
        <Input
          id="edit-batchCode"
          name="batchCode"
          defaultValue={current.batchCode ?? ""}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="edit-location">{t("inventory.location")}</Label>
        <Input
          id="edit-location"
          name="location"
          defaultValue={current.location ?? ""}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="edit-veiningNotes">{t("inventory.veiningNotes")}</Label>
        <Input
          id="edit-veiningNotes"
          name="veiningNotes"
          defaultValue={current.veiningNotes ?? ""}
        />
      </div>

      <div className="flex flex-col gap-2 md:col-span-2">
        <Label htmlFor="edit-notes">{t("common.notes")}</Label>
        <Input id="edit-notes" name="notes" defaultValue={current.notes ?? ""} />
      </div>

      {state.error ? (
        <p className="text-sm text-[var(--color-destructive)] md:col-span-2" role="alert">
          {t(state.error)}
        </p>
      ) : null}

      <div className="md:col-span-2">
        <Button type="submit" disabled={pending}>
          {t("common.save")}
        </Button>
      </div>
    </form>
  );
}
