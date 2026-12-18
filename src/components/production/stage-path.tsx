"use client";
import { useEffect, useState, useId } from "react";
import {
  ClipboardCheck,
  Droplets,
  LayoutGrid,
  PackageCheck,
  Truck,
  Check,
  Clock3,
  LockKeyhole,
  CalendarCheck2,
  CirclePause,
} from "lucide-react";
import { Hint } from "@/components/shared/hint";
import {
  names,
  instructions,
  groups,
  stageOf,
  type State,
} from "@/lib/production/board";
import { useTranslations } from "next-intl";
import "./workshop.css";

export const symbols = [
  ClipboardCheck,
  Droplets,
  LayoutGrid,
  PackageCheck,
  Truck,
];
export function useBoardClock(initial: number) {
  const [now, setNow] = useState(initial);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}
type RecordItem = {
  kind: string;
  status: string;
  start: string | null;
  finish: string | null;
};
export function StagePath({
  ka,
  current,
  held,
  records,
  compact = false,
}: {
  ka: boolean;
  current: number;
  held: boolean;
  records?: RecordItem[];
  compact?: boolean;
}) {
  const t = useTranslations();
  const [expanded, open] = useState<number | null>(null);
  const panel = useId();
  const labels = names(ka);
  const hints = instructions(ka);
  const selected =
    expanded === null
      ? []
      : records?.filter((r) => groups[expanded].includes(r.kind));
  const date = (value: string) =>
    new Date(value).toLocaleString(ka ? "ka-GE" : "en-GB", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Tbilisi",
    });
  const status = (i: number) =>
    current < 0
      ? ka
        ? "გაუქმებული"
        : "Cancelled"
      : i < current
        ? ka
          ? "გავლილია"
          : "Complete"
        : i === current
          ? held
            ? ka
              ? "შეჩერებულია"
              : "On hold"
            : ka
              ? "მიმდინარე"
              : "Current"
          : ka
            ? "წინ არის"
            : "Upcoming";
  return (
    <div className={"wp-path" + (compact ? " wp-small" : "")}>
      <ol aria-label={ka ? "წარმოების ეტაპები" : "Production stages"}>
        {symbols.map((Icon, i) => {
          const complete = i < current,
            active = i === current;
          const Mark = complete ? Check : active && held ? CirclePause : Icon;
          return (
            <li
              key={i}
              className={
                complete
                  ? "wp-done"
                  : active
                    ? held
                      ? "wp-held"
                      : "wp-now"
                    : ""
              }
              aria-current={active ? "step" : undefined}
            >
              <Hint text={labels[i] + " · " + status(i) + ". " + hints[i]}>
                <button
                  type="button"
                  aria-label={labels[i] + " · " + status(i)}
                  aria-expanded={expanded === i}
                  aria-controls={expanded === i ? panel : undefined}
                  onClick={() => open(expanded === i ? null : i)}
                >
                  <span className="wp-node">
                    <Mark size={compact ? 15 : 19} aria-hidden />
                  </span>
                  <span>{labels[i]}</span>
                </button>
              </Hint>
            </li>
          );
        })}
      </ol>
      {expanded !== null && (
        <div id={panel} className="wp-instruction" aria-live="polite">
          <strong>
            {labels[expanded]} · {status(expanded)}
          </strong>
          <p>{hints[expanded]}</p>
          {selected?.map((r) => (
            <div className="wp-event" key={r.kind}>
              <span>
                {r.status === "DONE" ? (
                  <CalendarCheck2 size={15} />
                ) : r.status === "IN_PROGRESS" ? (
                  <Clock3 size={15} />
                ) : (
                  <LockKeyhole size={15} />
                )}
                {t("projectStage." + r.kind)}
              </span>
              <span>{t("projectStageStatus." + r.status)}</span>
              {r.start && (
                <time>
                  {date(r.start)}
                  {r.finish ? " – " + date(r.finish) : ""}
                </time>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
export function ProjectStages({
  ka,
  state,
  initial,
  records,
}: {
  ka: boolean;
  state: State;
  initial: number;
  records: RecordItem[];
}) {
  const now = useBoardClock(initial);
  return (
    <div className="wp-progress">
      <StagePath
        ka={ka}
        current={stageOf(state, now)}
        held={!!state.hold}
        records={records}
      />
    </div>
  );
}
