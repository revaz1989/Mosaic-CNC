"use client";

import { useTranslations } from "next-intl";
import { updateProjectAction } from "@/server/actions/production";

const controlClass =
  "h-9 rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

export function ProjectQuantityForm({
  jobId,
  locale,
  quantity,
  plannedDurationMinutes,
}: {
  jobId: string;
  locale: string;
  quantity: number | null;
  plannedDurationMinutes: number | null;
}) {
  const t = useTranslations();
  const plannedHours =
    plannedDurationMinutes && plannedDurationMinutes > 0
      ? String(plannedDurationMinutes / 60)
      : "";
  return (
    <form action={updateProjectAction} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="id" value={jobId} />
      <input type="hidden" name="locale" value={locale} />
      <div className="flex flex-col gap-1">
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
          className={`${controlClass} w-32`}
        />
      </div>
      <div className="flex flex-col gap-1">
        <label
          htmlFor="plannedDurationHours"
          className="text-xs text-[var(--color-muted-foreground)]"
        >
          {t("project.plannedTime")}
        </label>
        <input
          key={`pd-${plannedDurationMinutes ?? ""}`}
          id="plannedDurationHours"
          name="plannedDurationHours"
          type="number"
          min="0.25"
          step="0.25"
          defaultValue={plannedHours}
          placeholder={t("project.plannedTimePlaceholder")}
          onBlur={(e) => e.currentTarget.form?.requestSubmit()}
          className={`${controlClass} w-32`}
        />
      </div>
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
