"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  createMaterialAction,
  createSupplierAction,
  createGroupAction,
  createConsumableAction,
  type CatalogFormState,
} from "@/server/actions/catalog";
import { CONSUMABLE_UNITS } from "@/lib/validation/catalog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const selectClass =
  "flex h-10 w-full rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

interface Opt {
  id: string;
  name: string;
}

// Common stone-mosaic material types. "Metal" replaces the old standalone
// checkbox (isMetal is derived from the chosen type); "Other" reveals a free
// text field for anything not listed.
const MATERIAL_TYPES = [
  "Marble",
  "Granite",
  "Travertine",
  "Onyx",
  "Limestone",
  "Metal",
  "Other",
] as const;

export function CreateMaterialForm({ locale }: { locale: string }) {
  const t = useTranslations();
  const formRef = useRef<HTMLFormElement>(null);
  const [type, setType] = useState("");
  const [state, formAction, pending] = useActionState<CatalogFormState, FormData>(
    createMaterialAction,
    {},
  );
  useEffect(() => {
    if (state.success) {
      toast.success(t("inventory.materialCreated"));
      formRef.current?.reset();
      queueMicrotask(() => setType(""));
    }
  }, [state, t]);

  return (
    <form ref={formRef} action={formAction} className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="type">{t("inventory.materialType")}</Label>
        <select
          id="type"
          name="type"
          required
          className={selectClass}
          value={type}
          onChange={(e) => setType(e.target.value)}
        >
          <option value="" disabled>
            {t("inventory.selectType")}
          </option>
          {MATERIAL_TYPES.map((mt) => (
            <option key={mt} value={mt}>
              {t(`materialTypes.${mt.toLowerCase()}`)}
            </option>
          ))}
        </select>
      </div>
      {type === "Other" ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="typeOther">{t("inventory.customType")}</Label>
          <Input
            id="typeOther"
            name="typeOther"
            required
            placeholder={t("inventory.customType")}
          />
        </div>
      ) : null}
      <div className="flex flex-col gap-2">
        <Label htmlFor="name">{t("inventory.name")}</Label>
        <Input id="name" name="name" required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="color">{t("inventory.color")}</Label>
        <Input id="color" name="color" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="finish">{t("inventory.finish")}</Label>
        <Input id="finish" name="finish" />
      </div>
      <div className="flex flex-col gap-2 md:col-span-2">
        <Label htmlFor="material-notes">{t("common.notes")}</Label>
        <Input id="material-notes" name="notes" />
      </div>
      {state.error ? (
        <p className="text-sm text-[var(--color-destructive)] md:col-span-2" role="alert">
          {t(state.error)}
        </p>
      ) : null}
      <div className="md:col-span-2">
        <Button type="submit" disabled={pending}>
          {t("inventory.addMaterial")}
        </Button>
      </div>
    </form>
  );
}

export function CreateSupplierForm({ locale }: { locale: string }) {
  const t = useTranslations();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState<CatalogFormState, FormData>(
    createSupplierAction,
    {},
  );
  useEffect(() => {
    if (state.success) {
      toast.success(t("inventory.supplierCreated"));
      formRef.current?.reset();
    }
  }, [state, t]);

  return (
    <form ref={formRef} action={formAction} className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="supplier-name">{t("inventory.name")}</Label>
        <Input id="supplier-name" name="name" required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="phone">{t("inventory.phone")}</Label>
        <Input id="phone" name="phone" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">{t("inventory.email")}</Label>
        <Input id="email" name="email" type="email" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="address">{t("inventory.address")}</Label>
        <Input id="address" name="address" />
      </div>
      <div className="flex flex-col gap-2 md:col-span-2">
        <Label htmlFor="supplier-notes">{t("common.notes")}</Label>
        <Input id="supplier-notes" name="notes" />
      </div>
      {state.error ? (
        <p className="text-sm text-[var(--color-destructive)] md:col-span-2" role="alert">
          {t(state.error)}
        </p>
      ) : null}
      <div className="md:col-span-2">
        <Button type="submit" disabled={pending}>
          {t("inventory.addSupplier")}
        </Button>
      </div>
    </form>
  );
}

export function CreateGroupForm({
  locale,
  materials,
  suppliers,
}: {
  locale: string;
  materials: Opt[];
  suppliers: Opt[];
}) {
  const t = useTranslations();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState<CatalogFormState, FormData>(
    createGroupAction,
    {},
  );
  useEffect(() => {
    if (state.success) {
      toast.success(t("inventory.groupCreated"));
      formRef.current?.reset();
    }
  }, [state, t]);

  return (
    <form ref={formRef} action={formAction} className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="group-name">{t("inventory.groupName")}</Label>
        <Input id="group-name" name="name" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="group-batch">{t("inventory.batch")}</Label>
        <Input id="group-batch" name="batchCode" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="group-material">{t("inventory.material")}</Label>
        <select id="group-material" name="materialId" className={selectClass}>
          <option value="">—</option>
          {materials.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="group-supplier">{t("inventory.supplier")}</Label>
        <select id="group-supplier" name="supplierId" className={selectClass}>
          <option value="">—</option>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-2 md:col-span-2">
        <Label htmlFor="group-notes">{t("common.notes")}</Label>
        <Input id="group-notes" name="notes" />
      </div>
      {state.error ? (
        <p className="text-sm text-[var(--color-destructive)] md:col-span-2" role="alert">
          {t(state.error)}
        </p>
      ) : null}
      <div className="md:col-span-2">
        <Button type="submit" disabled={pending}>
          {t("inventory.addGroup")}
        </Button>
      </div>
    </form>
  );
}

export function CreateConsumableForm({ locale }: { locale: string }) {
  const t = useTranslations();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState<CatalogFormState, FormData>(
    createConsumableAction,
    {},
  );
  useEffect(() => {
    if (state.success) {
      toast.success(t("consumables.created"));
      formRef.current?.reset();
    }
  }, [state, t]);

  return (
    <form ref={formRef} action={formAction} className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="c-name">{t("inventory.name")}</Label>
        <Input id="c-name" name="name" required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="c-unit">{t("consumables.unit")}</Label>
        <select id="c-unit" name="unit" defaultValue="PIECE" className={selectClass}>
          {CONSUMABLE_UNITS.map((u) => (
            <option key={u} value={u}>
              {t(`units.${u}`)}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="c-unitCost">{t("consumables.unitCost")}</Label>
        <Input id="c-unitCost" name="unitCost" type="number" step="0.01" min="0" required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="c-currency">{t("inventory.currency")}</Label>
        <Input id="c-currency" name="currency" defaultValue="GEL" maxLength={8} />
      </div>
      <div className="flex flex-col gap-2 md:col-span-2">
        <Label htmlFor="c-notes">{t("common.notes")}</Label>
        <Input id="c-notes" name="notes" />
      </div>
      {state.error ? (
        <p className="text-sm text-[var(--color-destructive)] md:col-span-2" role="alert">
          {t(state.error)}
        </p>
      ) : null}
      <div className="md:col-span-2">
        <Button type="submit" disabled={pending}>
          {t("consumables.add")}
        </Button>
      </div>
    </form>
  );
}
