"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import {
  createRevenueAction,
  createExpenseAction,
  type FinanceFormState,
} from "@/server/actions/finance";
import { EXPENSE_CATEGORIES } from "@/lib/validation/finance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const selectClass =
  "h-9 rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

export interface Option {
  id: string;
  label: string;
}

function formText(
  values: FinanceFormState["values"],
  key: string,
  fallback = "",
): string {
  const value = values?.[key];
  return typeof value === "string" ? value : fallback;
}

function formBool(
  values: FinanceFormState["values"],
  key: string,
  fallback = false,
): boolean {
  const value = values?.[key];
  return typeof value === "boolean" ? value : fallback;
}

export function NewRevenueForm({
  locale,
  today,
  defaultVatRate,
  customers,
  orders,
  prefill,
}: {
  locale: string;
  today: string;
  defaultVatRate: number;
  customers: Option[];
  orders: Option[];
  prefill?: {
    customerId?: string | null;
    orderId?: string | null;
    netAmount?: string;
  };
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<
    FinanceFormState,
    FormData
  >(createRevenueAction, {});
  const dateValue = formText(state.values, "date", today);
  const netValue = formText(
    state.values,
    "netAmount",
    prefill?.netAmount ?? "",
  );
  const customerValue = formText(
    state.values,
    "customerId",
    prefill?.customerId ?? "",
  );

  const vatValue = formText(state.values, "vatRate", String(defaultVatRate));
  const descriptionValue = formText(state.values, "description");
  const exemptValue = formBool(state.values, "isVatExempt");
  const exportValue = formBool(state.values, "isExport");
  return (
    <form action={formAction} className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="rev-date">{t("finance.date")}</Label>
        <Input
          id="rev-date"
          name="date"
          type="date"
          defaultValue={dateValue}
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="rev-net">{t("finance.netAmount")}</Label>
        <Input
          id="rev-net"
          name="netAmount"
          type="number"
          step="0.01"
          min="0"
          defaultValue={netValue}
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="rev-customer">{t("crm.customer")}</Label>
        <select
          id="rev-customer"
          key={`rev-customer-${customerValue}`}
          name="customerId"
          defaultValue={customerValue}
          className={selectClass}
        >
          <option value="">—</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="rev-order">
          {locale === "ka" ? "ინვოისი შეკვეთიდან ↗" : "Invoice from order ↗"}
        </Label>
        <select
          id="rev-order"
          defaultValue=""
          onChange={(e) => {
            if (e.target.value)
              window.location.assign(
                "/" +
                  locale +
                  "/orders/" +
                  encodeURIComponent(e.target.value) +
                  "#invoice",
              );
          }}
          className={selectClass}
        >
          <option value="">—</option>
          {orders.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="rev-vat">{t("finance.vatRate")}</Label>
        <Input
          id="rev-vat"
          name="vatRate"
          type="number"
          step="0.001"
          min="0"
          max="100"
          defaultValue={vatValue}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="rev-desc">{t("finance.description")}</Label>
        <Input
          id="rev-desc"
          name="description"
          defaultValue={descriptionValue}
        />
      </div>
      <div className="flex flex-wrap items-center gap-4 md:col-span-2">
        <label className="flex items-center gap-2 text-sm">
          <input
            key={`rev-exempt-${String(exemptValue)}`}
            type="checkbox"
            name="isVatExempt"
            defaultChecked={exemptValue}
          />{" "}
          {t("finance.vatExempt")}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            key={`rev-export-${String(exportValue)}`}
            type="checkbox"
            name="isExport"
            defaultChecked={exportValue}
          />{" "}
          {t("finance.export")}
        </label>
      </div>
      {state.error ? (
        <p
          className="text-sm text-[var(--color-destructive)] md:col-span-2"
          role="alert"
        >
          {t(state.error)}
        </p>
      ) : null}
      <div className="md:col-span-2">
        <Button type="submit" disabled={pending}>
          {t("finance.recordRevenue")}
        </Button>
      </div>
    </form>
  );
}

export function NewExpenseForm({
  locale,
  today,
  defaultVatRate,
  suppliers,
  prefill,
}: {
  locale: string;
  today: string;
  defaultVatRate: number;
  suppliers: Option[];
  prefill?: {
    supplierId?: string | null;
    slabId?: string | null;
    slabCode?: string | null;
    netAmount?: string;
    category?: string;
  };
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<
    FinanceFormState,
    FormData
  >(createExpenseAction, {});
  const dateValue = formText(state.values, "date", today);
  const netValue = formText(
    state.values,
    "netAmount",
    prefill?.netAmount ?? "",
  );
  const categoryValue = formText(
    state.values,
    "category",
    prefill?.category ?? "OTHER",
  );
  const supplierValue = formText(
    state.values,
    "supplierId",
    prefill?.supplierId ?? "",
  );
  const vatValue = formText(state.values, "vatRate", String(defaultVatRate));
  const documentRefValue = formText(state.values, "documentRef");
  const descriptionValue = formText(
    state.values,
    "description",
    prefill?.slabCode ? `${prefill.slabCode}` : "",
  );
  const [category, setCategory] = useState(categoryValue);
  const [vatDeductible, setVatDeductible] = useState(
    formBool(state.values, "vatDeductible", true),
  );
  const [businessRelated, setBusinessRelated] = useState(
    formBool(state.values, "isBusinessRelated", true),
  );
  const [reverseCharge, setReverseCharge] = useState(
    formBool(state.values, "reverseCharge") &&
      categoryValue === "SERVICES_NONRES",
  );
  const canDeductVat = businessRelated;
  const canReverseCharge = category === "SERVICES_NONRES";
  const effectiveVatDeductible = canDeductVat && vatDeductible;
  const effectiveReverseCharge = canReverseCharge && reverseCharge;
  return (
    <form action={formAction} className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />
      {prefill?.slabId ? (
        <input type="hidden" name="slabId" value={prefill.slabId} />
      ) : null}
      <div className="flex flex-col gap-2">
        <Label htmlFor="exp-date">{t("finance.date")}</Label>
        <Input
          id="exp-date"
          name="date"
          type="date"
          defaultValue={dateValue}
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="exp-net">{t("finance.netAmount")}</Label>
        <Input
          id="exp-net"
          name="netAmount"
          type="number"
          step="0.01"
          min="0"
          defaultValue={netValue}
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="exp-category">{t("finance.category")}</Label>
        <select
          id="exp-category"
          name="category"
          value={category}
          onChange={(event) => {
            const next = event.target.value;
            setCategory(next);
            if (next !== "SERVICES_NONRES") setReverseCharge(false);
          }}
          className={selectClass}
          required
        >
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t(`expenseCategory.${c}`)}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="exp-supplier">{t("inventory.supplier")}</Label>
        <select
          id="exp-supplier"
          key={`exp-supplier-${supplierValue}`}
          name="supplierId"
          defaultValue={supplierValue}
          className={selectClass}
        >
          <option value="">—</option>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="exp-vat">{t("finance.vatRate")}</Label>
        <Input
          id="exp-vat"
          name="vatRate"
          type="number"
          step="0.001"
          min="0"
          max="100"
          defaultValue={vatValue}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="exp-docref">{t("finance.documentRef")}</Label>
        <Input
          id="exp-docref"
          name="documentRef"
          defaultValue={documentRefValue}
        />
      </div>
      <div className="flex flex-col gap-2 md:col-span-2">
        <Label htmlFor="exp-desc">{t("finance.description")}</Label>
        <Input
          id="exp-desc"
          name="description"
          defaultValue={descriptionValue}
        />
      </div>
      <div className="flex flex-wrap items-center gap-4 md:col-span-2">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="vatDeductible"
            checked={effectiveVatDeductible}
            disabled={!canDeductVat}
            onChange={(event) => setVatDeductible(event.target.checked)}
          />{" "}
          {t("finance.vatDeductible")}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="isBusinessRelated"
            checked={businessRelated}
            onChange={(event) => {
              const next = event.target.checked;
              setBusinessRelated(next);
              if (!next) setVatDeductible(false);
            }}
          />{" "}
          {t("finance.businessRelated")}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="reverseCharge"
            checked={effectiveReverseCharge}
            disabled={!canReverseCharge}
            onChange={(event) => setReverseCharge(event.target.checked)}
          />{" "}
          {t("finance.reverseCharge")}
        </label>
      </div>
      {state.error ? (
        <p
          className="text-sm text-[var(--color-destructive)] md:col-span-2"
          role="alert"
        >
          {t(state.error)}
        </p>
      ) : null}
      <div className="md:col-span-2">
        <Button type="submit" disabled={pending}>
          {t("finance.recordExpense")}
        </Button>
      </div>
    </form>
  );
}
