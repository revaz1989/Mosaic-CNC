"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { createJobAction } from "@/server/actions/production";
import { Hint } from "@/components/shared/hint";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface DesignChoice {
  id: string;
  name: string;
  code: string;
}

export function DesignField({
  patterns,
  current,
}: {
  patterns: DesignChoice[];
  current?: string | null;
}) {
  const t = useTranslations();
  return (
    <label className="grid gap-1">
      {t("project.chooseDesign")}
      <select
        name="patternId"
        defaultValue={current || ""}
        required
        className="h-10 min-w-0 w-full rounded-md border bg-background px-2 text-sm"
      >
        <option value="">—</option>
        {patterns.map((p) => (
          <option key={p.id} value={p.id}>
            {p.code} · {p.name}
          </option>
        ))}
      </select>
    </label>
  );
}

export function NewJobForm({
  locale,
  patterns,
}: {
  locale: string;
  patterns: DesignChoice[];
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState(createJobAction, {});
  return (
    <form action={formAction} className="flex max-w-xl flex-col gap-4 text-sm">
      <input type="hidden" name="locale" value={locale} />
      <p className="text-muted-foreground">
        {locale === "ka"
          ? "დამოუკიდებელი სამუშაო შეკვეთის გარეშე. კლიენტის პროექტი ავტომატურად იქმნება შეთავაზების მიღებისას."
          : "For standalone work without a customer order. Accepting an offer creates its production job automatically."}
      </p>
      <DesignField patterns={patterns} />
      <label className="grid gap-1">
        {t("project.tileQuantity")}
        <Input
          name="tileQuantity"
          type="number"
          required
          min="1"
          max="10000000"
          defaultValue="1"
        />
      </label>
      <label className="grid gap-1">
        {t("project.plannedTime")} ({t("common.optional")})
        <Input
          name="plannedDurationHours"
          type="number"
          step="0.25"
          min="0.25"
          max="100000"
          placeholder={t("project.plannedTimePlaceholder")}
        />
      </label>
      <label className="grid gap-1">
        {t("common.notes")}
        <Input name="notes" maxLength={2000} />
      </label>
      {state.error && (
        <p className="text-sm text-destructive" role="alert">
          {t(state.error)}
        </p>
      )}
      <Hint
        text={
          locale === "ka"
            ? "შექმენით დამოუკიდებელი პროექტი და გახსენით სამუშაო ბარათი."
            : "Create a standalone project and open the job sheet."
        }
      >
        <Button type="submit" disabled={pending}>
          <Plus aria-hidden />
          {t("common.create")}
        </Button>
      </Hint>
    </form>
  );
}
