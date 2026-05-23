"use client";

import { useActionState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  createMaterialAction,
  createSupplierAction,
  createGroupAction,
  type CatalogFormState,
} from "@/server/actions/catalog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const selectClass =
  "flex h-10 w-full rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

interface Opt {
  id: string;
  name: string;
}

export function CreateMaterialForm({ locale }: { locale: string }) {
  const t = useTranslations();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState<CatalogFormState, FormData>(
    createMaterialAction,
    {},
  );
  useEffect(() => {
    if (state.success) {
      toast.success(t("inventory.materialCreated"));
      formRef.current?.reset();
    }
  }, [state, t]);

  return (
    <form ref={formRef} action={formAction} className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="type">{t("inventory.materialType")}</Label>
        <Input id="type" name="type" required placeholder="marble, granite, metal…" />
      </div>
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
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="isMetal" className="size-4" />
        {t("inventory.isMetal")}
      </label>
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
