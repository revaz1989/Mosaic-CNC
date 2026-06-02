"use client";

import { useActionState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { usePathname, useRouter } from "@/i18n/navigation";
import {
  createJobAction,
  updateJobStatusAction,
  jobConsumeAction,
  type JobFormState,
} from "@/server/actions/production";
import type { JobStatus } from "@/lib/validation/production";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const selectClass =
  "flex h-10 w-full rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

interface QuoteOpt {
  id: string;
  quoteNumber: string;
  title: string | null;
}

export function NewJobForm({
  locale,
  quotes,
}: {
  locale: string;
  quotes: QuoteOpt[];
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<JobFormState, FormData>(
    createJobAction,
    {},
  );
  return (
    <form action={formAction} className="flex max-w-xl flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="quoteId">
          {t("production.fromQuote")}{" "}
          <span className="text-[var(--color-muted-foreground)]">
            ({t("common.optional")})
          </span>
        </Label>
        <select id="quoteId" name="quoteId" className={selectClass} defaultValue="">
          <option value="">—</option>
          {quotes.map((q) => (
            <option key={q.id} value={q.id}>
              {q.quoteNumber}
              {q.title ? ` · ${q.title}` : ""}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="plannedDurationHours">
          {t("project.plannedTime")}{" "}
          <span className="text-[var(--color-muted-foreground)]">
            ({t("common.optional")})
          </span>
        </Label>
        <Input
          id="plannedDurationHours"
          name="plannedDurationHours"
          type="number"
          step="0.25"
          min="0.25"
          placeholder={t("project.plannedTimePlaceholder")}
        />
        <p className="text-xs text-[var(--color-muted-foreground)]">
          {t("project.plannedTimeHint")}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="notes">{t("common.notes")}</Label>
        <Input id="notes" name="notes" />
      </div>
      {state.error ? (
        <p className="text-sm text-[var(--color-destructive)]" role="alert">
          {t(state.error)}
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {t("common.create")}
      </Button>
    </form>
  );
}

export function JobStatusControls({
  id,
  version,
  locale,
  allowed,
}: {
  id: string;
  version: number;
  locale: string;
  allowed: JobStatus[];
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<JobFormState, FormData>(
    updateJobStatusAction,
    {},
  );
  if (allowed.length === 0) {
    return (
      <p className="text-sm text-[var(--color-muted-foreground)]">
        {t("production.terminal")}
      </p>
    );
  }
  return (
    <form action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />
      <div className="flex flex-wrap gap-2">
        {allowed.map((s) => (
          <Button
            key={s}
            type="submit"
            name="status"
            value={s}
            size="sm"
            variant={s === "CANCELLED" ? "destructive" : "default"}
            disabled={pending}
          >
            {t(`jobStatus.${s}`)}
          </Button>
        ))}
      </div>
      {state.error ? (
        <p className="text-sm text-[var(--color-destructive)]" role="alert">
          {t(state.error)}
        </p>
      ) : null}
    </form>
  );
}

export function JobConsumeForm({
  jobId,
  locale,
}: {
  jobId: string;
  locale: string;
}) {
  const t = useTranslations();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState<JobFormState, FormData>(
    jobConsumeAction,
    {},
  );
  useEffect(() => {
    if (state.success) {
      toast.success(t("production.consumptionRecorded"));
      formRef.current?.reset();
    }
  }, [state, t]);
  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="jobId" value={jobId} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="slabCode">{t("production.slabCodeScan")}</Label>
        <Input id="slabCode" name="slabCode" autoComplete="off" required placeholder={t("inventory.scanPrompt")} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="areaUsedM2">{t("inventory.consumeArea")}</Label>
        <Input id="areaUsedM2" name="areaUsedM2" type="number" step="0.0001" min="0" required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="jobNotes">
          {t("common.notes")}{" "}
          <span className="text-[var(--color-muted-foreground)]">
            ({t("common.optional")})
          </span>
        </Label>
        <Input id="jobNotes" name="notes" />
      </div>
      {state.error ? (
        <p className="text-sm text-[var(--color-destructive)]" role="alert">
          {t(state.error)}
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {t("production.recordConsumption")}
      </Button>
    </form>
  );
}

export function RemnantFinder({
  materials,
  current,
}: {
  materials: { id: string; name: string }[];
  current: { matId?: string; reqArea?: string };
}) {
  const t = useTranslations();
  const router = useRouter();
  const pathname = usePathname();

  function apply(form: FormData) {
    const params = new URLSearchParams();
    const mat = String(form.get("matId") ?? "");
    const req = String(form.get("reqArea") ?? "");
    if (mat) params.set("matId", mat);
    if (req) params.set("reqArea", req);
    router.push(params.toString() ? `${pathname}?${params}` : pathname);
  }

  return (
    <form action={apply} className="flex flex-wrap items-end gap-2">
      <div className="flex flex-col gap-1">
        <Label htmlFor="reqArea">{t("production.requiredArea")}</Label>
        <Input id="reqArea" name="reqArea" type="number" step="0.0001" min="0" defaultValue={current.reqArea ?? ""} className="w-40" />
      </div>
      <select name="matId" className={selectClass + " w-48"} defaultValue={current.matId ?? ""}>
        <option value="">{t("common.all")}</option>
        {materials.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
      </select>
      <Button type="submit" variant="secondary">
        {t("production.findRemnants")}
      </Button>
    </form>
  );
}
