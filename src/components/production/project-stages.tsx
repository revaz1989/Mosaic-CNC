"use client";

import { Save } from "lucide-react";
import { useTranslations } from "next-intl";
import { updateProjectStageAction } from "@/server/actions/production";
import { isResolvedProjectStageStatus } from "@/lib/validation/production";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const STAGE_STATUSES = ["PENDING", "IN_PROGRESS", "DONE", "SKIPPED"] as const;

const STATUS_VARIANT: Record<string, "outline" | "secondary" | "success"> = {
  PENDING: "outline",
  IN_PROGRESS: "secondary",
  DONE: "success",
  SKIPPED: "outline",
};

const controlClass =
  "h-9 rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

interface Stage {
  id: string;
  kind: string;
  status: string;
  startedAt: string | null;
  completedAt: string | null;
  quantity: number | null;
  version: number;
}

export function ProjectStages({
  jobId,
  locale,
  stages,
  canManage,
}: {
  jobId: string;
  locale: string;
  stages: Stage[];
  canManage: boolean;
}) {
  const t = useTranslations();

  return (
    <ol className="flex flex-col gap-2">
      {stages.map((s, i) => {
        const previousStagesResolved = stages
          .slice(0, i)
          .every((stage) => isResolvedProjectStageStatus(stage.status));
        const stageLocked = !previousStagesResolved;

        return (
          <li
            key={s.id}
            className="flex flex-wrap items-center gap-3 rounded-md border border-[var(--color-border)] p-3"
          >
            <span className="w-5 text-sm text-[var(--color-muted-foreground)]">
              {i + 1}
            </span>
            <span className="min-w-44 font-medium">
              {t(`projectStage.${s.kind}`)}
            </span>
            <Badge variant={STATUS_VARIANT[s.status] ?? "outline"}>
              {t(`projectStageStatus.${s.status}`)}
            </Badge>
            {s.completedAt ? (
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {"\u2713"} {new Date(s.completedAt).toLocaleDateString(locale)}
              </span>
            ) : s.startedAt ? (
              <span className="text-xs text-[var(--color-muted-foreground)]">
                ... {new Date(s.startedAt).toLocaleDateString(locale)}
              </span>
            ) : null}

            {canManage ? (
              <form
                action={updateProjectStageAction}
                className="ml-auto flex items-center gap-2"
              >
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="jobId" value={jobId} />
                <input type="hidden" name="stageId" value={s.id} />
                <input type="hidden" name="version" value={s.version} />
                {s.kind === "TEMPLATES" ? (
                  <input
                    key={`qty-${s.quantity ?? ""}`}
                    name="quantity"
                    type="number"
                    min="0"
                    defaultValue={s.quantity ?? ""}
                    placeholder={t("project.templateCount")}
                    aria-label={t("project.templateCount")}
                    onBlur={(e) => e.currentTarget.form?.requestSubmit()}
                    disabled={stageLocked}
                    className={`${controlClass} w-24`}
                  />
                ) : null}
                {s.kind === "TEMPLATES" ? (
                  <Button
                    type="submit"
                    size="icon"
                    variant="secondary"
                    disabled={stageLocked}
                    aria-label={t("common.save")}
                    title={t("common.save")}
                  >
                    <Save className="size-4" />
                  </Button>
                ) : null}
                {/* key forces a remount after the server round-trip so React 19's
                    post-action form reset doesn't strand an uncontrolled <select>
                    on its mount-time defaultValue. */}
                <select
                  key={s.status}
                  name="status"
                  defaultValue={s.status}
                  aria-label={t("common.status")}
                  onChange={(e) => e.currentTarget.form?.requestSubmit()}
                  disabled={stageLocked}
                  className={controlClass}
                >
                  {STAGE_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {t(`projectStageStatus.${st}`)}
                    </option>
                  ))}
                </select>
              </form>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
