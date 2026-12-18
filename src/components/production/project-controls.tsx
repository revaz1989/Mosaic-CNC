"use client";

import { useActionState, useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import {
  Printer,
  ClipboardCheck,
  Droplets,
  CirclePause,
  Play,
  Layers,
  PackageCheck,
  Truck,
  SquareCheckBig,
  Handshake,
  CircleX,
  RefreshCw,
  Wrench,
  LayoutGrid,
  Timer,
} from "lucide-react";
import { workshopDate } from "@/lib/production/board";
import { Hint } from "@/components/shared/hint";
const commands = {
  reserve: [
    RefreshCw,
    "Check again for available stone and reserve it for this job.",
    "თავისუფალი ქვა ხელახლა შეამოწმეთ და პროექტს დაუჯავშნეთ.",
  ],
  prepare: [
    ClipboardCheck,
    "Save the drawing, stone and template checks.",
    "შეინახეთ ნახაზის, ქვისა და შაბლონების შემოწმების შედეგი.",
  ],
  cut: [
    Droplets,
    "Log the start of cutting. This does not start the machine.",
    "აღრიცხეთ ჭრის დაწყება. ღილაკი დანადგარს არ რთავს.",
  ],
  pause: [
    CirclePause,
    "Record a cutting pause in the job log.",
    "აღრიცხეთ ჭრის შეჩერება პროექტის ჟურნალში.",
  ],
  resume: [
    Play,
    "Record that cutting has resumed.",
    "აღრიცხეთ ჭრის განახლება.",
  ],
  consume: [
    Layers,
    "Subtract the entered area from the selected slab.",
    "ჩამოაკელით მითითებული ფართობი არჩეულ ფილას.",
  ],
  first: [
    SquareCheckBig,
    "Record the first tile quality check.",
    "დაადასტურეთ პირველი ფილის ხარისხის შემოწმება.",
  ],
  assemble: [
    LayoutGrid,
    "Finish cutting, release remaining stone and start assembly.",
    "დაასრულეთ ჭრა, გაათავისუფლეთ დარჩენილი ქვა და დაიწყეთ აწყობა.",
  ],
  cure: [
    Timer,
    "Start the curing timer for the entered hours.",
    "დაიწყეთ გაშრობის დროის ათვლა მითითებული საათებით.",
  ],
  pack: [
    PackageCheck,
    "Confirm the final count and mark the order ready.",
    "დაადასტურეთ რაოდენობა და შეკვეთის მზადყოფნა.",
  ],
  deliver: [
    Truck,
    "Record that the order was delivered.",
    "აღრიცხეთ შეკვეთის მიტანა.",
  ],
  install: [
    Wrench,
    "Record completion of installation.",
    "აღრიცხეთ მონტაჟის დასრულება.",
  ],
  handover: [
    Handshake,
    "Close the project and its linked order.",
    "დახურეთ პროექტი და მასთან დაკავშირებული შეკვეთა.",
  ],
  cancel: [
    CircleX,
    "Cancel this job and any linked order. This cannot be undone.",
    "გააუქმეთ პროექტი და მიბმული შეკვეთა. მოქმედება შეუქცევადია.",
  ],
} as const;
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
  const [Icon, en, geo] = commands[action];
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
      <Hint text={ka ? geo : en}>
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
          className="h-auto min-h-11 w-full whitespace-normal py-2"
        >
          <Icon aria-hidden />
          {pending ? "…" : label}
        </Button>
      </Hint>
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
        <time dateTime={until}>{workshopDate(until, true)}</time>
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
  const t = useTranslations();
  return (
    <Hint text={t("production.printHint")}>
      <Button
        className="no-print"
        variant="outline"
        size="sm"
        onClick={() => window.print()}
      >
        <Printer />
        {label}
      </Button>
    </Hint>
  );
}
