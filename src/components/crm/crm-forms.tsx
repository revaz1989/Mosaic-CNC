"use client";

import { Link } from "@/i18n/navigation";
import { shortId, possibleDuplicate, type Contact } from "@/lib/contact-search";
import { useActionState, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  createCustomerAction,
  updateCustomerAction,
  updateQuoteStatusAction,
  acceptQuoteAction,
  updateOrderStatusAction,
  createJobFromOrderAction,
  type CrmFormState,
} from "@/server/actions/crm";
import {
  createInvoiceFromOrderAction,
  type FinanceFormState,
} from "@/server/actions/finance";
import { ORDER_STATUSES, nextOrderStatuses } from "@/lib/validation/crm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const QUOTE_STATUS_ACTIONS = [
  "SENT",
  "REJECTED",
  "EXPIRED",
  "CANCELLED",
] as const;
const textareaClass =
  "flex min-h-20 w-full rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

export function NewCustomerForm({
  locale,
  customers = [],
}: {
  locale: string;
  customers?: Contact[];
}) {
  const [possible, setPossible] = useState<Contact[]>([]);
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<CrmFormState, FormData>(
    createCustomerAction,
    {},
  );
  return (
    <form
      action={formAction}
      onChange={(e) => {
        const data = new FormData(e.currentTarget);
        setPossible(
          customers.filter((c) =>
            possibleDuplicate(
              c,
              String(data.get("referenceId") ?? ""),
              String(data.get("phone") ?? ""),
              String(data.get("email") ?? ""),
            ),
          ),
        );
      }}
      className="grid grid-cols-1 gap-4 md:grid-cols-2"
    >
      <input type="hidden" name="locale" value={locale} />
      <label className="grid gap-2 text-sm font-medium md:col-span-2">
        {locale === "ka"
          ? "კლიენტის ID (სურვილისამებრ)"
          : "Client ID (optional)"}
        <Input name="referenceId" maxLength={64} />
      </label>
      <div className="flex flex-col gap-2">
        <Label htmlFor="displayName">{t("crm.displayNameCompany")}</Label>
        <Input id="displayName" name="displayName" required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="contactName">{t("crm.contactName")}</Label>
        <Input id="contactName" name="contactName" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="phone">{t("inventory.phone")}</Label>
        <Input id="phone" name="phone" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">{t("inventory.email")}</Label>
        <Input id="email" name="email" type="email" />
      </div>
      <div className="flex flex-col gap-2 md:col-span-2">
        <Label htmlFor="address">{t("inventory.address")}</Label>
        <Input id="address" name="address" />
      </div>
      <div className="flex flex-col gap-2 md:col-span-2">
        <Label htmlFor="notes">{t("common.notes")}</Label>
        <Input id="notes" name="notes" />
      </div>
      {possible.length > 0 && (
        <div
          role="status"
          className="grid gap-2 rounded-lg bg-amber-50 p-3 text-sm md:col-span-2"
        >
          <strong>
            {locale === "ka"
              ? "მსგავსი კლიენტი უკვე არსებობს. შეამოწმეთ ბარათი."
              : "Possible duplicate. Check the existing record."}
          </strong>
          {possible.slice(0, 5).map((c) => (
            <Link className="underline" key={c.id} href={"/customers/" + c.id}>
              {c.displayName} · ID {shortId(c)}
            </Link>
          ))}
        </div>
      )}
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
          {t("common.create")}
        </Button>
      </div>
    </form>
  );
}

export function EditCustomerForm({
  locale,
  customer,
  onSuccess,
}: {
  locale: string;
  customer: {
    id: string;
    referenceId?: string | null;
    displayName: string;
    contactName: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    notes: string | null;
  };
  onSuccess?: () => void;
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<CrmFormState, FormData>(
    updateCustomerAction,
    {},
  );

  useEffect(() => {
    if (!state.success) return;
    toast.success(t("crm.customerUpdated"));
    onSuccess?.();
  }, [onSuccess, state.success, t]);

  const idPrefix = `edit-customer-${customer.id}`;

  return (
    <form action={formAction} className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={customer.id} />
      <label className="grid gap-2 text-sm font-medium md:col-span-2">
        {locale === "ka"
          ? "კლიენტის ID (სურვილისამებრ)"
          : "Client ID (optional)"}
        <Input
          name="referenceId"
          defaultValue={customer.referenceId ?? ""}
          maxLength={64}
        />
      </label>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${idPrefix}-displayName`}>
          {t("crm.displayNameCompany")}
        </Label>
        <Input
          id={`${idPrefix}-displayName`}
          name="displayName"
          defaultValue={customer.displayName}
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${idPrefix}-contactName`}>
          {t("crm.contactName")}
        </Label>
        <Input
          id={`${idPrefix}-contactName`}
          name="contactName"
          defaultValue={customer.contactName ?? ""}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${idPrefix}-phone`}>{t("inventory.phone")}</Label>
        <Input
          id={`${idPrefix}-phone`}
          name="phone"
          defaultValue={customer.phone ?? ""}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${idPrefix}-email`}>{t("inventory.email")}</Label>
        <Input
          id={`${idPrefix}-email`}
          name="email"
          type="email"
          defaultValue={customer.email ?? ""}
        />
      </div>
      <div className="flex flex-col gap-2 md:col-span-2">
        <Label htmlFor={`${idPrefix}-address`}>{t("inventory.address")}</Label>
        <Input
          id={`${idPrefix}-address`}
          name="address"
          defaultValue={customer.address ?? ""}
        />
      </div>
      <div className="flex flex-col gap-2 md:col-span-2">
        <Label htmlFor={`${idPrefix}-notes`}>{t("common.notes")}</Label>
        <Input
          id={`${idPrefix}-notes`}
          name="notes"
          defaultValue={customer.notes ?? ""}
        />
      </div>
      <div className="flex flex-col gap-2 md:col-span-2">
        <Label htmlFor={`${idPrefix}-editNote`}>{t("common.editNote")}</Label>
        <textarea
          id={`${idPrefix}-editNote`}
          name="editNote"
          required
          className={textareaClass}
          placeholder={t("common.editNotePlaceholder")}
        />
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
          {t("common.save")}
        </Button>
      </div>
    </form>
  );
}

export function QuoteStatusControls({
  id,
  locale,
  current,
}: {
  id: string;
  locale: string;
  current?: string;
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<CrmFormState, FormData>(
    updateQuoteStatusAction,
    {},
  );
  useEffect(() => {
    if (state.success) toast.success(t("settings.saved"));
  }, [state, t]);
  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      {QUOTE_STATUS_ACTIONS.map((s) => (
        <Button
          key={s}
          type="submit"
          name="status"
          value={s}
          size="sm"
          variant={s === current ? "default" : "outline"}
          disabled={pending || s === current}
        >
          {t(`quoteStatus.${s}`)}
        </Button>
      ))}
      {state.error ? (
        <span className="text-sm text-[var(--color-destructive)]">
          {t(state.error)}
        </span>
      ) : null}
    </form>
  );
}

export function AcceptQuoteButton({
  id,
  locale,
  amendment,
}: {
  id: string;
  locale: string;
  amendment?: boolean;
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<CrmFormState, FormData>(
    acceptQuoteAction,
    {},
  );
  return (
    <form action={formAction}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      <Button type="submit" disabled={pending}>
        {amendment
          ? locale === "ka"
            ? "ვერსიის დამტკიცება"
            : "Approve revision"
          : t("crm.acceptCreateOrder")}
      </Button>
      {state.error ? (
        <span className="ml-2 text-sm text-[var(--color-destructive)]">
          {t(state.error)}
        </span>
      ) : null}
    </form>
  );
}

export function OrderStatusControls({
  id,
  locale,
  current,
}: {
  id: string;
  locale: string;
  current?: string;
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<CrmFormState, FormData>(
    updateOrderStatusAction,
    {},
  );
  useEffect(() => {
    if (state.success) toast.success(t("settings.saved"));
  }, [state, t]);
  // Only the current status is highlighted; "Cancelled" is red only when the
  // order is actually cancelled (so it doesn't look perpetually selected).
  function variantFor(s: string) {
    if (s !== current) return "outline" as const;
    return s === "CANCELLED" ? ("destructive" as const) : ("default" as const);
  }
  const visibleStatuses = current
    ? [
        current,
        ...nextOrderStatuses(current as (typeof ORDER_STATUSES)[number]),
      ]
    : ORDER_STATUSES;
  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      {visibleStatuses.map((s) => (
        <Button
          key={s}
          type="submit"
          name="status"
          value={s}
          size="sm"
          variant={variantFor(s)}
          disabled={pending || s === current}
          aria-current={s === current ? "true" : undefined}
        >
          {t(`orderStatus.${s}`)}
        </Button>
      ))}
      {state.error ? (
        <span className="text-sm text-[var(--color-destructive)]">
          {t(state.error)}
        </span>
      ) : null}
    </form>
  );
}

export function CreateJobFromOrderButton({
  orderId,
  locale,
}: {
  orderId: string;
  locale: string;
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<CrmFormState, FormData>(
    createJobFromOrderAction,
    {},
  );
  return (
    <form action={formAction}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="orderId" value={orderId} />
      <Button type="submit" variant="secondary" disabled={pending}>
        {t("crm.createJob")}
      </Button>
      {state.error ? (
        <span className="ml-2 text-sm text-[var(--color-destructive)]">
          {t(state.error)}
        </span>
      ) : null}
    </form>
  );
}

export function CreateInvoiceFromOrderForm({
  orderId,
  locale,
  today,
}: {
  orderId: string;
  locale: string;
  today: string;
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<
    FinanceFormState,
    FormData
  >(createInvoiceFromOrderAction, {});
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="orderId" value={orderId} />
      <div className="flex flex-col gap-1">
        <Label
          htmlFor="invoice-date"
          className="text-xs text-[var(--color-muted-foreground)]"
        >
          {t("invoice.date")}
        </Label>
        <Input
          id="invoice-date"
          name="date"
          type="date"
          defaultValue={today}
          required
        />
      </div>
      <Button type="submit" disabled={pending}>
        {t("invoice.createOfficial")}
      </Button>
      {state.error ? (
        <span className="basis-full text-sm text-[var(--color-destructive)]">
          {t(state.error)}
        </span>
      ) : null}
    </form>
  );
}
