"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import {
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Clock3,
  Factory,
  FilterX,
  Grid2X2,
  List,
  PackageCheck,
  Plus,
  RefreshCw,
  Search,
  X,
  CircleSlash,
  BookOpen,
  ChevronDown,
} from "lucide-react";
import type { listJobs } from "@/server/services/production.service";
import { Hint } from "@/components/shared/hint";
import {
  laneOf,
  lanes,
  stageOf,
  names,
  nextLabel,
  duration,
  matchesJob,
  workshopDate,
} from "@/lib/production/board";
import { symbols, StagePath, useBoardClock } from "./stage-path";
import { JobPreview, PreviewButton } from "./job-preview";
import {
  boardSuffix,
  searchLimit,
  type BoardFilter,
  type BoardView,
} from "@/lib/production/board-view";
import "./workshop.css";

type Project = Awaited<ReturnType<typeof listJobs>>[number];
const colors = {
  work: "#20756b",
  hold: "#b45420",
  ready: "#326aa5",
  completed: "#8a9c97",
  cancelled: "#a997aa",
};
const icons = {
  work: Factory,
  hold: CircleAlert,
  ready: PackageCheck,
  completed: CircleCheck,
  cancelled: CircleSlash,
};
function ProjectRow({
  job,
  ka,
  now,
  manage,
  compact,
  href,
  preview,
}: {
  href: string;
  preview: () => void;
  job: Project;
  ka: boolean;
  now: number;
  manage: boolean;
  compact: boolean;
}) {
  const t = useTranslations();
  const lane = laneOf(job),
    stage = stageOf(job, now),
    closed = stage < 0 || stage === 5;
  const Icon = icons[lane];
  const label = nextLabel(job, now, ka);
  const target = closed
    ? "record"
    : job.hold === "approval"
      ? "revision"
      : manage
        ? "action"
        : "drawing";
  const linkLabel = closed
    ? ka
      ? "ჩანაწერი"
      : "Record"
    : job.hold === "approval"
      ? ka
        ? "ვერსიის ნახვა"
        : "Review hold"
      : manage
        ? ka
          ? "შემდეგი ნაბიჯი"
          : "Next step"
        : ka
          ? "ნახვა"
          : "View";
  const stageTitle = closed ? label : names(ka)[stage];
  return (
    <article id={"job-" + job.id} className={"wp-job wp-" + lane}>
      <div className="wp-identity">
        <PreviewButton job={job} ka={ka} onOpen={preview} />
        <div className="wp-name">
          <Link
            title={ka ? "პროექტის ბარათის გახსნა" : "Open the job sheet"}
            href={href}
            className="wp-id"
          >
            {job.jobNumber}
            <ArrowUpRight size={14} />
          </Link>
          {manage && job.unassigned ? (
            <Link
              className="inline-flex items-center gap-1 text-sm font-semibold text-primary underline underline-offset-2"
              href={href + "#drawing"}
              title={
                ka
                  ? "ნახაზის არჩევა ან გადამოწმება"
                  : "Choose or review a drawing"
              }
            >
              {job.designRequested
                ? ka
                  ? "დასადასტურებელი დიზაინი"
                  : "Design pending review"
                : ka
                  ? "დიზაინის მიბმა"
                  : "Link design"}
            </Link>
          ) : (
            <h2>{job.design ?? t("project.noDesign")}</h2>
          )}
          <p>
            {[
              job.order,
              job.revision ? "V" + job.revision : null,
              job.tiles != null ? job.tiles + (ka ? " ფილა" : " tiles") : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </div>
      <div className="wp-time">
        <span>
          <CalendarDays size={14} />
          {workshopDate(job.created)}
        </span>
        {job.minutes != null && (
          <span>
            <Clock3 size={14} />
            {ka ? "გეგმა" : "Plan"} · {duration(job.minutes, ka)}
          </span>
        )}
      </div>
      {!compact && stage >= 0 && (
        <StagePath
          ka={ka}
          current={stage}
          held={lane === "hold"}
          records={job.records}
          compact
        />
      )}
      <div className="wp-bottom">
        <div className="wp-task">
          <Icon size={17} aria-hidden />
          <span>
            {compact && !closed ? stageTitle + " · " : ""}
            {label}
          </span>
        </div>
        <Hint
          text={
            closed
              ? ka
                ? "ნახეთ პროექტის ისტორია და ხარჯი."
                : "Review project history and usage."
              : manage
                ? ka
                  ? "გახსენით სამუშაო ბარათი და შეამოწმეთ მიმდინარე დავალება."
                  : "Open the job sheet to review the current task."
                : ka
                  ? "გახსენით სამუშაო ბარათი."
                  : "Open the job sheet."
          }
        >
          <Link className="wp-action" href={href + "#" + target}>
            {linkLabel}
            <ChevronRight size={15} />
          </Link>
        </Hint>
      </div>
    </article>
  );
}

export function WorkshopBoard({
  jobs,
  ka,
  initial,
  manage,
  initialView,
}: {
  initialView: BoardView;
  jobs: Project[];
  ka: boolean;
  initial: number;
  manage: boolean;
}) {
  const router = useRouter(),
    [refreshing, refresh] = useTransition();
  const t = useTranslations(),
    now = useBoardClock(initial);
  const l = (en: string, geo: string) => (ka ? geo : en);
  const [view, setView] = useState(initialView);
  const { compact, query, limit, filter } = view;
  const change = (patch: Partial<BoardView>) => {
    const next = { ...view, ...patch };
    setView(next);
    window.history.replaceState(
      null,
      "",
      window.location.pathname + boardSuffix(next),
    );
  };
  const [previewId, preview] = useState<string | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [help, showHelp] = useState(false);
  const jobHref = (id: string) => "/production/jobs/" + id + boardSuffix(view);
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden) router.refresh();
    }, 60000);
    return () => window.clearInterval(timer);
  }, [router]);
  const labels = {
    work: l("In progress", "მიმდინარე"),
    hold: l("On hold", "შეჩერებული"),
    ready: l("Ready", "მზადაა"),
    completed: l("Completed", "დასრულებული"),
    cancelled: l("Cancelled", "გაუქმებული"),
    open: l("Open", "ღია"),
    all: l("All", "ყველა"),
  };
  const title = names(ka);
  const entries = jobs
    .filter((j) => matchesJob(j, query))
    .map((job) => ({ job, lane: laneOf(job), stage: stageOf(job, now) }));
  const total = entries.length;
  const data = lanes.map((lane) => ({
    lane,
    count: entries.filter((j) => j.lane === lane).length,
  }));
  const open = entries.filter((e) => e.stage >= 0 && e.stage < 5);
  const priority = { hold: 0, ready: 1, work: 2, completed: 3, cancelled: 4 };
  const results = (
    filter === "open"
      ? open
      : filter === "all"
        ? entries
        : entries.filter((e) =>
            typeof filter === "number" ? e.stage === filter : e.lane === filter,
          )
  )
    .slice()
    .sort((a, b) => priority[a.lane] - priority[b.lane]);
  const current = results.findIndex((r) => r.job.id === previewId);
  const selected = results[current]?.job;
  const choose = (value: BoardFilter) =>
    change({
      filter: value === filter && value !== "all" ? "all" : value,
      limit: 24,
    });
  const clear = () => change({ filter: "all", query: "", limit: 24 });
  const filterTitle =
    typeof filter === "number" ? title[filter] : labels[filter];
  const helpText = l("How to use this board", "როგორ გამოვიყენო დაფა");
  return (
    <div className="wp-board">
      <header className="wp-toolbar">
        <h1>{t("nav.production")}</h1>
        <div className="wp-actions">
          <Hint text={helpText}>
            <button
              type="button"
              className="wp-tool"
              aria-label={helpText}
              aria-expanded={help}
              onClick={() => showHelp(!help)}
            >
              <BookOpen size={17} />
            </button>
          </Hint>
          <Hint
            text={l(
              "Refresh jobs now. The board also updates every minute.",
              "განაახლეთ სია. დაფა ყოველ წუთს ავტომატურადაც ახლდება.",
            )}
          >
            <button
              type="button"
              aria-label={l("Refresh", "განახლება")}
              className="wp-tool"
              disabled={refreshing}
              onClick={() => refresh(() => router.refresh())}
            >
              <RefreshCw
                size={17}
                className={refreshing ? "animate-spin" : ""}
              />
            </button>
          </Hint>
          {manage && (
            <Hint
              text={l(
                "Start a job without a customer order.",
                "შექმენით სამუშაო კლიენტის შეკვეთის გარეშე.",
              )}
            >
              <Link className="wp-create" href="/production/jobs/new">
                <Plus size={17} />
                {l("Standalone job", "დამოუკიდებელი სამუშაო")}
              </Link>
            </Hint>
          )}
        </div>
      </header>
      {help && (
        <p className="wp-instruction">
          {l(
            "Click a thumbnail for a quick preview. Use the arrows to browse the filtered jobs. Choose a status or stage to filter jobs. Select a symbol on a job to see the checks for that stage. Open Next step to record work. The board refreshes every minute.",
            "ესკიზზე დაჭერით ნახეთ დეტალები. ისრებით გადადით სხვა პროექტზე. სტატუსით ან ეტაპით გაფილტრეთ პროექტები. ბარათზე ხატულას დააჭირეთ ეტაპის ინსტრუქციის სანახავად. სამუშაოს ჩასაწერად გახსენით „შემდეგი ნაბიჯი“. დაფა ყოველ წუთს ახლდება.",
          )}
        </p>
      )}
      <div className="wp-overview">
        <section
          className="wp-breakdown"
          aria-label={l("Project status", "პროექტების სტატუსი")}
        >
          <div className="wp-ring">
            <Hint
              text={l(
                "Show all matching jobs, including the archive.",
                "აჩვენეთ ყველა ნაპოვნი პროექტი არქივის ჩათვლით.",
              )}
            >
              <button
                type="button"
                onClick={() => choose("all")}
                aria-label={l("Show all projects", "ყველა პროექტის ნახვა")}
              >
                <strong>{total}</strong>
                <span>{l("Projects", "პროექტი")}</span>
              </button>
            </Hint>
            <svg viewBox="0 0 114 114" aria-hidden>
              <circle
                cx="57"
                cy="57"
                r="49"
                stroke="#e6eae8"
                fill="none"
                strokeWidth="11"
              />
              {data.map(({ lane, count }, i) => {
                if (!count) return null;
                const slice = (2 * Math.PI * count) / total;
                const gap =
                  count === total ? 0.00001 : Math.min(0.042, slice / 5);
                const start =
                  (2 *
                    Math.PI *
                    data.slice(0, i).reduce((n, d) => n + d.count, 0)) /
                    total -
                  Math.PI / 2;
                const point = (a: number) =>
                  [57 + 49 * Math.cos(a), 57 + 49 * Math.sin(a)].join(" ");
                const arc =
                  "M" +
                  point(start) +
                  " A49 49 0 " +
                  (slice - gap > Math.PI ? 1 : 0) +
                  " 1 " +
                  point(start + slice - gap);
                return (
                  <path
                    key={lane}
                    d={arc}
                    onClick={() => choose(lane)}
                    stroke={colors[lane]}
                    fill="none"
                    strokeWidth={filter === lane ? 14 : 11}
                    opacity={
                      lanes.some((x) => x === filter) && lane !== filter
                        ? 0.32
                        : 1
                    }
                  >
                    <title>{labels[lane] + " · " + count}</title>
                  </path>
                );
              })}
            </svg>
          </div>
          <div className="wp-legend">
            {data.map(({ lane, count }) => (
              <Hint
                key={lane}
                text={
                  l("Filter by status", "გაფილტრეთ სტატუსით") +
                  " · " +
                  labels[lane]
                }
              >
                <button
                  type="button"
                  aria-pressed={filter === lane}
                  onClick={() => choose(lane)}
                >
                  <i style={{ backgroundColor: colors[lane] }} />
                  {labels[lane]}
                  <strong>{count}</strong>
                </button>
              </Hint>
            ))}
          </div>
        </section>
        <section className="wp-flow">
          <div className="wp-flow-heading">
            <h2>
              {l("Open projects by stage", "ღია პროექტები ეტაპების მიხედვით")}
            </h2>
            <Hint
              text={l(
                "Show all unfinished jobs, including holds.",
                "ნახეთ ყველა დაუსრულებელი პროექტი, შეჩერებულების ჩათვლით.",
              )}
            >
              <button
                type="button"
                aria-pressed={filter === "open"}
                onClick={() => choose("open")}
              >
                {labels.open} · {open.length}
              </button>
            </Hint>
          </div>
          <div className="wp-lanes">
            {symbols.map((Icon, i) => {
              const rows = open.filter((r) => r.stage === i),
                held = rows.filter((r) => r.lane === "hold").length;
              const n = rows.length;
              return (
                <Hint
                  key={i}
                  text={title[i] + " · " + n + " · " + labels.hold + " " + held}
                >
                  <button
                    type="button"
                    aria-pressed={filter === i}
                    onClick={() => choose(i)}
                  >
                    <span className="wp-circle">
                      <Icon aria-hidden size={20} />
                    </span>
                    <span>{title[i]}</span>
                    <strong>{n}</strong>
                    <span className="wp-bar">
                      <i
                        style={{
                          width: (100 * (n - held)) / (open.length || 1) + "%",
                        }}
                      />
                      <i
                        style={{
                          width: (100 * held) / (open.length || 1) + "%",
                        }}
                      />
                    </span>
                  </button>
                </Hint>
              );
            })}
          </div>
        </section>
      </div>
      <div className="wp-controls">
        <label className="wp-search">
          <Search size={17} />
          <input
            type="search"
            aria-label={l("Search projects", "პროექტების ძებნა")}
            placeholder={l(
              "Job, order or design",
              "პროექტი, შეკვეთა ან დიზაინი",
            )}
            value={query}
            maxLength={searchLimit}
            onChange={(e) => {
              change({ query: e.target.value, filter: "all", limit: 24 });
            }}
          />
        </label>
        <div className="wp-chips">
          {(["all", "open", "hold", "completed"] as const).map((value) => (
            <button
              key={value}
              title={
                l("Show projects", "პროექტების ნახვა") + " · " + labels[value]
              }
              type="button"
              aria-pressed={filter === value}
              onClick={() => choose(value)}
            >
              {labels[value]}
            </button>
          ))}
        </div>
        <div className="wp-view">
          {[Grid2X2, List].map((Icon, i) => {
            const label = i
              ? l("Compact list", "კომპაქტური სია")
              : l("Project cards", "პროექტების ბარათები");
            return (
              <Hint text={label} key={i}>
                <button
                  type="button"
                  aria-label={label}
                  aria-pressed={compact === !!i}
                  onClick={() => change({ compact: !!i })}
                >
                  <Icon size={17} />
                </button>
              </Hint>
            );
          })}
        </div>
      </div>
      <div className="wp-result">
        <span role="status">
          {filterTitle} · {results.length}
        </span>
        {(filter !== "all" || query) && (
          <button
            type="button"
            title={l(
              "Reset the search and status",
              "გაასუფთავეთ ძებნა და სტატუსი",
            )}
            onClick={clear}
          >
            <X size={13} />
            {l("Clear filters", "ფილტრების მოხსნა")}
          </button>
        )}
      </div>
      <div className={compact ? "wp-list" : "wp-cards"}>
        {results.slice(0, limit).map(({ job }) => (
          <ProjectRow
            job={job}
            href={jobHref(job.id)}
            preview={() => {
              opener.current = document.activeElement as HTMLElement;
              preview(job.id);
            }}
            ka={ka}
            now={now}
            manage={manage}
            compact={compact}
            key={job.id}
          />
        ))}
      </div>
      {selected && (
        <JobPreview
          job={selected}
          ka={ka}
          now={now}
          index={current}
          count={results.length}
          onMove={(i) => {
            preview(results[i].job.id);
            if (i >= limit) change({ limit: limit + 24 });
          }}
          close={() => preview(null)}
          href={jobHref(selected.id)}
          restore={() => opener.current?.focus({ preventScroll: true })}
        />
      )}
      {!results.length && (
        <div className="wp-empty">
          <FilterX size={22} />
          {jobs.length ? t("common.noResults") : t("production.noJobs")}
          {jobs.length > 0 && (
            <button type="button" onClick={clear}>
              {l("Show all projects", "ყველა პროექტის ნახვა")}
            </button>
          )}
        </div>
      )}
      {results.length > limit && (
        <button
          type="button"
          className="wp-more"
          onClick={() => change({ limit: limit + 24 })}
        >
          {l("Show more", "მეტის ნახვა")}
          <ChevronDown size={16} />
        </button>
      )}
    </div>
  );
}
