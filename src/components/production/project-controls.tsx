"use client";

import { useActionState, useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { jobCommandAction } from "@/server/actions/production";
import type { WorkflowCommand } from "@/lib/validation/production";
import { issues } from "@/lib/production/workflow";

export function Command({
  id,
  version,
  ka,
  action,
  label,
  children,
  secondary,
}: {
  id: string;
  version: number;
  ka: boolean;
  action: WorkflowCommand["action"];
  label: string;
  children?: ReactNode;
  secondary?: boolean;
}) {
  const t = useTranslations();
  const [state, submit, pending] = useActionState(jobCommandAction, {});
  return (
    <form action={submit} className="grid min-w-0 gap-3">
      <input type="hidden" name="jobId" value={id} />
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="action" value={action} />
      {children}
      {state.error || state.issue ? (
        <p role="alert" className="text-sm text-destructive">
          {state.issue ? issues[state.issue][ka ? 1 : 0] : t(state.error!)}
        </p>
      ) : null}
      {state.success && action === "consume" && (
        <p role="status" className="text-sm text-success">
          {t("production.consumptionRecorded")}
        </p>
      )}
      <Button
        variant={
          action === "cancel"
            ? "destructive"
            : secondary
              ? "outline"
              : "default"
        }
        type="submit"
        disabled={pending}
        className="h-auto min-h-11 whitespace-normal py-2"
      >
        {pending ? "…" : label}
      </Button>
    </form>
  );
}

export function CureGate({
  until,
  ka,
  children,
}: {
  until: string;
  ka: boolean;
  children: ReactNode;
}) {
  const [minutes, setMinutes] = useState<number | null>(null);
  useEffect(() => {
    const tick = () =>
      setMinutes(
        Math.max(0, Math.ceil((Date.parse(until) - Date.now()) / 60000)),
      );
    const timer = setInterval(tick, 10000);
    const first = setTimeout(tick, 0);
    return () => {
      clearInterval(timer);
      clearTimeout(first);
    };
  }, [until]);
  return (
    <>
      <p className="rounded-lg bg-muted p-3 text-sm" role="status">
        {ka ? "გაშრობის დასრულება" : "Curing ends"}{" "}
        <time dateTime={until}>
          {new Date(until).toLocaleString(ka ? "ka-GE" : "en-GB", {
            timeZone: "Asia/Tbilisi",
            dateStyle: "medium",
            timeStyle: "short",
          })}
        </time>
        {" · "}
        {ka ? "თბილისი" : "Tbilisi"}
        {minutes ? " · " + minutes + (ka ? " წთ" : " min") : ""}
      </p>
      <fieldset
        disabled={minutes !== 0}
        className="min-w-0 disabled:opacity-50"
      >
        {children}
      </fieldset>
    </>
  );
}

export function PrintSheet({ label }: { label: string }) {
  return (
    <Button
      className="no-print"
      variant="outline"
      size="sm"
      onClick={() => window.print()}
    >
      <Printer />
      {label}
    </Button>
  );
}
