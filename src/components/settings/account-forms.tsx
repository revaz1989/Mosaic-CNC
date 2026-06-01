"use client";

import { useActionState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  updateOwnEmailAction,
  updateOwnPasswordAction,
  type UserActionState,
} from "@/server/actions/users";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function UpdateOwnEmailForm({
  locale,
  email,
}: {
  locale: string;
  email: string;
}) {
  const t = useTranslations();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState<UserActionState, FormData>(
    updateOwnEmailAction,
    {},
  );

  useEffect(() => {
    if (state.success) {
      toast.success(t("settings.accountUpdated"));
      const passwordInput = formRef.current?.querySelector<HTMLInputElement>(
        'input[name="currentPassword"]',
      );
      if (passwordInput) passwordInput.value = "";
    }
  }, [state.success, t]);

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />

      <div className="flex flex-col gap-2">
        <Label htmlFor="accountEmail">{t("auth.email")}</Label>
        <Input
          id="accountEmail"
          name="email"
          type="email"
          defaultValue={email}
          autoComplete="email"
          required
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="accountEmailCurrentPassword">
          {t("auth.currentPassword")}
        </Label>
        <Input
          id="accountEmailCurrentPassword"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
        />
      </div>

      {state.error ? (
        <p className="text-sm text-[var(--color-destructive)]" role="alert">
          {t(state.error)}
        </p>
      ) : null}

      <Button type="submit" disabled={pending}>
        {t("settings.updateEmail")}
      </Button>
    </form>
  );
}

export function UpdateOwnPasswordForm({ locale }: { locale: string }) {
  const t = useTranslations();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState<UserActionState, FormData>(
    updateOwnPasswordAction,
    {},
  );

  useEffect(() => {
    if (state.success) {
      toast.success(t("auth.passwordChanged"));
      formRef.current?.reset();
    }
  }, [state.success, t]);

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />

      <div className="flex flex-col gap-2">
        <Label htmlFor="accountPasswordCurrent">
          {t("auth.currentPassword")}
        </Label>
        <Input
          id="accountPasswordCurrent"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="accountPasswordNew">{t("auth.newPassword")}</Label>
        <Input
          id="accountPasswordNew"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          minLength={10}
          required
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="accountPasswordConfirm">
          {t("auth.confirmPassword")}
        </Label>
        <Input
          id="accountPasswordConfirm"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          minLength={10}
          required
        />
      </div>

      {state.error ? (
        <p className="text-sm text-[var(--color-destructive)]" role="alert">
          {t(state.error)}
        </p>
      ) : null}

      <Button type="submit" disabled={pending}>
        {t("settings.updatePassword")}
      </Button>
    </form>
  );
}
