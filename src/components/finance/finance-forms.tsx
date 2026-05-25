"use client";

import { useActionState } from "react";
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
  const [state, formAction, pending] = useActionState<FinanceFormState, FormData>(
    createRevenueAction,
    {},
  );
  return (
    <form action={formAction} className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="rev-date">{t("finance.date")}</Label>
        <Input id="rev-date" name="date" type="date" defaultValue={today} required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="rev-net">{t("finance.netAmount")}</Label>
        <Input
          id="rev-net"
          name="netAmount"
          type="number"
          step="0.01"
          min="0"
          defaultValue={prefill?.netAmount ?? ""}
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="rev-customer">{t("crm.customer")}</Label>
        <select
          id="rev-customer"
          name="customerId"
          defaultValue={prefill?.customerId ?? ""}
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
        <Label htmlFor="rev-order">{t("finance.order")}</Label>
        <select
          id="rev-order"
          name="orderId"
          defaultValue={prefill?.orderId ?? ""}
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
          defaultValue={defaultVatRate}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="rev-desc">{t("finance.description")}</Label>
        <Input id="rev-desc" name="description" />
      </div>
      <div className="flex flex-wrap items-center gap-4 md:col-span-2">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="isVatExempt" /> {t("finance.vatExempt")}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="isExport" /> {t("finance.export")}
        </label>
      </div>
      {state.error ? (
        <p className="text-sm text-[var(--color-destructive)] md:col-span-2" role="alert">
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
  const [state, formAction, pending] = useActionState<FinanceFormState, FormData>(
    createExpenseAction,
    {},
  );
  return (
    <form action={formAction} className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />
      {prefill?.slabId ? (
        <input type="hidden" name="slabId" value={prefill.slabId} />
      ) : null}
      <div className="flex flex-col gap-2">
        <Label htmlFor="exp-date">{t("finance.date")}</Label>
        <Input id="exp-date" name="date" type="date" defaultValue={today} required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="exp-net">{t("finance.netAmount")}</Label>
        <Input
          id="exp-net"
          name="netAmount"
          type="number"
          step="0.01"
          min="0"
          defaultValue={prefill?.netAmount ?? ""}
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="exp-category">{t("finance.category")}</Label>
        <select
          id="exp-category"
          name="category"
          defaultValue={prefill?.category ?? "OTHER"}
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
          name="supplierId"
          defaultValue={prefill?.supplierId ?? ""}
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
          defaultValue={defaultVatRate}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="exp-docref">{t("finance.documentRef")}</Label>
        <Input id="exp-docref" name="documentRef" />
      </div>
      <div className="flex flex-col gap-2 md:col-span-2">
        <Label htmlFor="exp-desc">{t("finance.description")}</Label>
        <Input
          id="exp-desc"
          name="description"
          defaultValue={prefill?.slabCode ? `${prefill.slabCode}` : ""}
        />
      </div>
      <div className="flex flex-wrap items-center gap-4 md:col-span-2">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="vatDeductible" defaultChecked />{" "}
          {t("finance.vatDeductible")}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="isBusinessRelated" defaultChecked />{" "}
          {t("finance.businessRelated")}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="reverseCharge" /> {t("finance.reverseCharge")}
        </label>
      </div>
      {state.error ? (
        <p className="text-sm text-[var(--color-destructive)] md:col-span-2" role="alert">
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
