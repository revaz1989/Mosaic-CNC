"use client";
import { useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Layers3,
  ZoomIn,
  ZoomOut,
  Maximize,
  X,
  CircleAlert,
  ScanEye,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import type { listJobs } from "@/server/services/production.service";
import {
  duration,
  nextLabel,
  stageOf,
  workshopDate,
} from "@/lib/production/board";
import { Hint } from "@/components/shared/hint";
import { StagePath } from "./stage-path";
import "./job-preview.css";

type Project = Awaited<ReturnType<typeof listJobs>>[number];

function Drawing({
  job,
  selected,
  select,
}: {
  job: Project;
  selected?: number | null;
  select?: (i: number) => void;
}) {
  if (job.drawing)
    return (
      <svg viewBox={job.drawing.box} aria-hidden="true">
        {job.drawing.paths.map((p, i) => (
          <path
            key={i}
            d={p.d}
            fill={p.fill}
            opacity={selected == null || selected === i ? 1 : 0.14}
            onClick={select ? () => select(i) : undefined}
            fillRule="evenodd"
            stroke={selected === i ? "#14675b" : "#fff"}
            strokeWidth={selected === i ? 2 : 0.7}
            vectorEffect="non-scaling-stroke"
          >
            {select && (
              <title>{[p.key, p.material].filter(Boolean).join(" · ")}</title>
            )}
          </path>
        ))}
      </svg>
    );
  if (job.legacy)
    return (
      <svg aria-hidden="true">
        <image
          width="100%"
          height="100%"
          href={
            "data:image/svg+xml;charset=utf-8," + encodeURIComponent(job.legacy)
          }
        />
      </svg>
    );
  return <Layers3 size={26} aria-hidden />;
}

export function PreviewButton({
  job,
  ka,
  onOpen,
}: {
  job: Project;
  ka: boolean;
  onOpen: () => void;
}) {
  const label = ka ? "პროექტის სწრაფი ნახვა" : "Quick project preview";
  return (
    <Hint
      text={
        ka
          ? "გახსენით ესკიზი, ნაწილები და ეტაპები დაფიდან გაუსვლელად."
          : "Inspect the design, parts and stages without leaving the board."
      }
    >
      <button
        className="wp-drawing"
        type="button"
        aria-haspopup="dialog"
        aria-label={label + " · " + job.jobNumber}
        onClick={onOpen}
      >
        <Drawing job={job} />
        <span>
          <ScanEye size={14} aria-hidden />
        </span>
      </button>
    </Hint>
  );
}

function DesignInspector({ job, ka }: { job: Project; ka: boolean }) {
  const [selected, choose] = useState<number | null>(null);
  const [zoom, scale] = useState(1);
  const select = (i: number) => choose(selected === i ? null : i);
  const { drawing } = job;
  const l = (en: string, geo: string) => (ka ? geo : en);
  if (!drawing && !job.legacy)
    return (
      <div className="wp-no-image">
        <Layers3 size={22} />
        {l(
          "No drawing available for this job.",
          "ამ პროექტისთვის ესკიზი არ მოიძებნა.",
        )}
      </div>
    );
  return (
    <div className="wp-inspector">
      <div className="wp-canvas">
        <div
          className="wp-pan"
          tabIndex={zoom > 1 ? 0 : -1}
          aria-label={l("Drawing", "ნახაზი")}
        >
          <div style={{ width: zoom * 100 + "%", height: zoom * 100 + "%" }}>
            <Drawing job={job} selected={selected} select={select} />
          </div>
        </div>
        <div className="wp-zoom">
          {(
            [
              [-1, ZoomOut, l("Zoom out", "დაპატარავება")],
              [0, Maximize, l("Fit drawing", "მთლიანი ნახაზი")],
              [1, ZoomIn, l("Zoom in", "გადიდება")],
            ] as const
          ).map(([change, Icon, text]) => (
            <Hint key={change} text={text}>
              <button
                type="button"
                aria-label={text}
                disabled={
                  (change === 1 && zoom >= 3) || (change === -1 && zoom === 1)
                }
                onClick={() => scale(change === 0 ? 1 : zoom + change * 0.5)}
              >
                <Icon size={16} />
              </button>
            </Hint>
          ))}
        </div>
      </div>
      {drawing && (
        <div className="wp-key">
          <strong>
            {l("Parts", "დეტალები")}
            {drawing.size
              ? " · " +
                drawing.size.map((n) => Number(n.toFixed(2))).join(" × ") +
                " mm"
              : ""}
          </strong>
          <p>
            {l(
              "Select a part on the drawing or in this list to isolate it. Select it again to see all parts.",
              "ნაწილის გამოსაყოფად დააჭირეთ ნახაზზე ან სიაში. მეორედ დაჭერით ყველა დეტალს დაინახავთ.",
            )}
          </p>
          <div className="wp-parts">
            {drawing.paths.map((p, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={selected === i}
                onClick={() => select(i)}
              >
                <span className="wp-swatch" style={{ background: p.fill }} />
                <span>
                  <b>
                    {p.key}
                    {p.material && " · " + p.material}
                  </b>
                  {p.count != null && (
                    <small>
                      {p.count}
                      {l(" per tile", " ერთ ფილაზე")}
                      {job.tiles != null
                        ? " · " + p.count * job.tiles + l(" total", " სულ")
                        : ""}
                    </small>
                  )}
                </span>
              </button>
            ))}
          </div>
          {!drawing.size && (
            <small>
              {l(
                "Reference colors only. Materials are not specified.",
                "ფერები პირობითია. მასალა მითითებული არ არის.",
              )}
            </small>
          )}
        </div>
      )}
    </div>
  );
}

export function JobPreview({
  job,
  index,
  count,
  ka,
  now,
  onMove,
  close,
  href,
  restore,
}: {
  job: Project;
  index: number;
  count: number;
  ka: boolean;
  now: number;
  onMove: (index: number) => void;
  close: () => void;
  href: string;
  restore: () => void;
}) {
  const l = (en: string, geo: string) => (ka ? geo : en);
  const stage = stageOf(job, now);
  const panel = useRef<HTMLDivElement>(null);
  const previous = l("Previous project", "წინა პროექტი"),
    next = l("Next project", "შემდეგი პროექტი");
  const closeLabel = l("Close preview", "დახურვა");
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="wp-shade" />
        <Dialog.Content
          className="wp-dialog"
          ref={panel}
          tabIndex={-1}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            panel.current?.focus();
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            restore();
          }}
          onKeyDown={(e) => {
            if (
              e.altKey ||
              e.ctrlKey ||
              e.metaKey ||
              e.shiftKey ||
              (e.target as HTMLElement).closest(".wp-pan")
            )
              return;
            if (e.key === "ArrowLeft" && index > 0) {
              e.preventDefault();
              onMove(index - 1);
            }
            if (e.key === "ArrowRight" && index < count - 1) {
              e.preventDefault();
              onMove(index + 1);
            }
          }}
        >
          <header>
            <div className="wp-pager">
              <Hint text={previous}>
                <button
                  type="button"
                  aria-label={previous}
                  disabled={index === 0}
                  onClick={() => onMove(index - 1)}
                >
                  <ChevronLeft size={17} />
                </button>
              </Hint>
              <span aria-live="polite">
                {index + 1} / {count}
              </span>
              <Hint text={next}>
                <button
                  type="button"
                  aria-label={next}
                  disabled={index === count - 1}
                  onClick={() => onMove(index + 1)}
                >
                  <ChevronRight size={17} />
                </button>
              </Hint>
            </div>
            <Dialog.Title aria-live="polite">{job.jobNumber}</Dialog.Title>
            <Hint text={closeLabel}>
              <button type="button" aria-label={closeLabel} onClick={close}>
                <X size={19} />
              </button>
            </Hint>
          </header>
          <div className="wp-preview-body" key={job.id}>
            <h2>{job.design || l("No design", "დიზაინის გარეშე")}</h2>
            <Dialog.Description>
              {[
                job.order,
                job.revision ? "V" + job.revision : null,
                job.tiles == null ? null : job.tiles + l(" tiles", " ფილა"),
                job.minutes
                  ? l("Plan ", "გეგმა ") + duration(job.minutes, ka)
                  : null,
                workshopDate(job.created),
              ]
                .filter(Boolean)
                .join(" · ")}
            </Dialog.Description>
            {job.hold && (
              <p className="wp-warning">
                <CircleAlert size={18} />
                {nextLabel(job, now, ka)}
                {job.hold === "approval" &&
                  l(
                    ". Previous approved drawing. Do not cut.",
                    ". ნაჩვენებია ძველი, დამტკიცებული ნახაზი. ჭრა შეჩერებულია.",
                  )}
              </p>
            )}
            {job.linkedVersion != null && (
              <p className="text-sm">
                {l("Manually linked design", "ხელით მიბმული დიზაინი")} · v
                {job.linkedVersion} ·{" "}
                {l(
                  "Reference only. Check CAM before cutting.",
                  "საორიენტაციო ნახაზი. ჭრამდე შეამოწმეთ CAM.",
                )}
              </p>
            )}
            <DesignInspector job={job} ka={ka} />
            {stage >= 0 && (
              <StagePath
                current={stage}
                ka={ka}
                held={!!job.hold}
                records={job.records}
              />
            )}
          </div>
          <footer>
            <strong>
              {job.hold ? l("On hold", "შეჩერებული") : nextLabel(job, now, ka)}
            </strong>
            <Link href={href} onClick={close}>
              {l("Open job sheet", "ბარათის გახსნა")}
              <ArrowUpRight size={16} aria-hidden />
            </Link>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
