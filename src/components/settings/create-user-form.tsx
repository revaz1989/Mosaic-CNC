"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { createUserAction, type CreateUserState } from "@/server/actions/users";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const ROLES = [
  "ADMIN",
  "IT",
  "SHOP_SALES",
  "WAREHOUSE",
  "OPERATOR",
  "ACCOUNTANT",
  "CLIENT",
] as const;

export function CreateUserForm({
  locale,
  customers,
}: {
  locale: string;
  customers: { id: string; displayName: string }[];
}) {
  const [client, setClient] = useState(false);
  const t = useTranslations();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState<
    CreateUserState,
    FormData
  >(createUserAction, {});

  useEffect(() => {
    if (state.success) {
      toast.success(t("settings.userCreated"));
      formRef.current?.reset();
    }
  }, [state, t]);

  return (
    <form
      ref={formRef}
      onReset={() => setClient(false)}
      action={formAction}
      className="grid grid-cols-1 gap-4 md:grid-cols-2"
    >
      <input type="hidden" name="locale" value={locale} />

      <div className="flex flex-col gap-2">
        <Label htmlFor="name">{t("settings.name")}</Label>
        <Input id="name" name="name" required />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="email">{t("auth.email")}</Label>
        <Input id="email" name="email" type="email" required />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="role">{t("settings.role")}</Label>
        <select
          id="role"
          name="role"
          required
          defaultValue="WAREHOUSE"
          onChange={(e) => setClient(e.target.value === "CLIENT")}
          className="flex h-10 w-full rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
        >
          {ROLES.map((role) => (
            <option key={role} value={role}>
              {t(`roles.${role}`)}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="password">{t("auth.password")}</Label>
        <Input
          id="password"
          name="password"
          type="password"
          minLength={10}
          autoComplete="new-password"
          required
        />
      </div>

      {client && (
        <label className="flex flex-col gap-2 md:col-span-2">
          {locale === "ka"
            ? "კლიენტი · წვდომა მხოლოდ ამ კლიენტის გაგზავნილ და დამტკიცებულ შეთავაზებებსა და შეკვეთებზე"
            : "Customer · access to this customer’s sent and approved quotes and orders only"}
          <select
            name="customerId"
            required
            defaultValue=""
            className="h-10 rounded-md border bg-[var(--color-background)] px-2"
          >
            <option value="">—</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.displayName} · {c.id.slice(-6)}
              </option>
            ))}
          </select>
        </label>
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
          {t("settings.newUser")}
        </Button>
      </div>
    </form>
  );
}
