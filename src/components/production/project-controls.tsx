"use client";

import { useTranslations } from "next-intl";
import { updateProjectAction } from "@/server/actions/production";

const controlClass =
  "h-9 rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

export function ProjectQuantityForm({
  jobId,
  locale,
  quantity,
}: {
  jobId: string;
  locale: string;
  quantity: number | null;
}) {
  const t = useTranslations();
  return (
    <form action={updateProjectAction} className="flex flex-col gap-1">
      <input type="hidden" name="id" value={jobId} />
      <input type="hidden" name="locale" value={locale} />
      <label htmlFor="tileQuantity" className="text-xs text-[var(--color-muted-foreground)]">
        {t("project.tileQuantity")}
      </label>
      <input
        key={`tq-${quantity ?? ""}`}
        id="tileQuantity"
        name="tileQuantity"
        type="number"
        min="0"
        defaultValue={quantity ?? ""}
        onBlur={(e) => e.currentTarget.form?.requestSubmit()}
        className={`${controlClass} w-28`}
      />
    </form>
  );
}

export function ProjectDesignForm({
  jobId,
  locale,
  patternId,
  patterns,
}: {
  jobId: string;
  locale: string;
  patternId: string | null;
  patterns: { id: string; code: string; name: string }[];
}) {
  const t = useTranslations();
  return (
    <form action={updateProjectAction}>
      <input type="hidden" name="id" value={jobId} />
      <input type="hidden" name="locale" value={locale} />
      <select
        key={patternId ?? "none"}
        name="patternId"
        defaultValue={patternId ?? ""}
        aria-label={t("project.chooseDesign")}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className={`${controlClass} w-full`}
      >
        <option value="">{t("project.chooseDesign")}</option>
        {patterns.map((p) => (
          <option key={p.id} value={p.id}>
            {p.code} · {p.name}
          </option>
        ))}
      </select>
    </form>
  );
}
