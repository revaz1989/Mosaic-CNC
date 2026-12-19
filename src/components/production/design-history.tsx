import { History, ArrowRight } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth/current-user";
import { RestoreDesign } from "./restore-design";
import { historyDrawing } from "@/lib/production/restore-design";
import type { ReferenceDrawing } from "@/lib/production/workflow";
import { z } from "zod";
import { workshopDate } from "@/lib/production/board";

const label = z.object({
  name: z.string(),
  code: z.string(),
  version: z.number(),
});
const details = z.object({
  patternId: z.string(),
  patternVersion: z.number(),
  designName: z.string().nullish(),
  designCode: z.string().nullish(),
  reason: z.string().nullish(),
});
function describe(value: unknown) {
  const d = label.safeParse(value);
  return d.success
    ? [d.data.code, d.data.name, "v" + d.data.version].join(" · ")
    : null;
}

export async function DesignHistory({
  jobId,
  ka,
  number,
  version,
  quoteId,
  current,
  canRestore,
  options,
}: {
  jobId: string;
  ka: boolean;
  number: string;
  version: number;
  quoteId: string | null;
  current: Pick<ReferenceDrawing, "id" | "name" | "code" | "version"> | null;
  canRestore: boolean;
  options: ReferenceDrawing[];
}) {
  const user = await requirePermission("JOBS_MANAGE");
  if (user.role !== "ADMIN") return null;
  const names: Record<string, string> = ka
    ? {
        request: "მოთხოვნა",
        reject: "უარყოფა",
        approve: "მიბმა",
        replace: "შეცვლა",
        unlink: "მოხსნა",
        restore: "აღდგენა",
      }
    : {
        request: "Requested",
        reject: "Declined",
        approve: "Linked",
        replace: "Replaced",
        unlink: "Removed",
        restore: "Restored",
      };
  const entries = await prisma.auditLog.findMany({
    where: {
      entityType: "ProductionJob",
      entityId: jobId,
      action: { in: Object.keys(names).map((k) => "production.design." + k) },
    },
    select: {
      id: true,
      actorId: true,
      createdAt: true,
      action: true,
      before: true,
      after: true,
      metadata: true,
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  if (!entries.length) return null;
  const actors = await prisma.user.findMany({
    where: {
      id: {
        in: [
          ...new Set(entries.flatMap((e) => (e.actorId ? [e.actorId] : []))),
        ],
      },
    },
    select: { id: true, name: true },
  });
  const byId = new Map(actors.map((a) => [a.id, a.name]));
  return (
    <details
      className="no-print min-w-0 border-t pt-3 text-sm"
      id="design-history"
    >
      <summary className="cursor-pointer font-semibold">
        <History size={16} className="mx-1 inline-block" />{" "}
        {ka ? "დიზაინის ცვლილებების ისტორია" : "Design history"} ·{" "}
        {entries.length}
      </summary>
      <ol className="mt-3 grid max-h-96 gap-3 overflow-y-auto">
        {entries.map((entry) => {
          const saved = canRestore
            ? (["before", "after"] as const).flatMap((side) => {
                const design = historyDrawing(entry, side, quoteId, options);
                return design ? [{ side, design }] : [];
              })
            : [];
          const kind = entry.action.split(".").at(-1)!;
          const parsed = details.safeParse(entry.metadata);
          const meta = parsed.success ? parsed.data : null;
          const from = describe(entry.before),
            to = describe(entry.after);
          const fallback =
            describe(saved[0]?.design) ??
            (meta
              ? [
                  meta.designCode,
                  meta.designName || meta.patternId,
                  "v" + meta.patternVersion,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : "—");
          return (
            <li
              className="grid gap-1 border-l-2 border-primary/40 pl-3 [overflow-wrap:anywhere]"
              key={entry.id}
            >
              <div className="flex flex-wrap items-center justify-between gap-1">
                <strong>{names[kind]}</strong>
                <time
                  className="text-xs text-muted-foreground"
                  dateTime={entry.createdAt.toISOString()}
                >
                  {workshopDate(entry.createdAt.toISOString(), true)}
                </time>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {from && <span className="text-muted-foreground">{from}</span>}
                {from && to && (
                  <ArrowRight
                    size={15}
                    aria-label={ka ? "შეიცვალა" : "changed to"}
                  />
                )}
                {to || (!from && fallback)}
              </div>
              <span className="text-xs text-muted-foreground">
                {entry.actorId ? byId.get(entry.actorId) || entry.actorId : "—"}
              </span>
              {meta?.reason && (
                <p className="whitespace-pre-wrap rounded-md bg-muted/50 px-2 py-1">
                  {meta.reason}
                </p>
              )}
              {saved.map(({ side, design }) =>
                current?.id === design.id &&
                current.version === design.version ? (
                  <small key={side} className="text-muted-foreground">
                    {ka ? "მიმდინარე ვერსია" : "Current version"} ·{" "}
                    {design.code} · v{design.version}
                  </small>
                ) : (
                  <RestoreDesign
                    key={side + "-" + version}
                    sourceId={entry.id}
                    side={side}
                    jobId={jobId}
                    ka={ka}
                    number={number}
                    version={version}
                    current={describe(current)}
                    design={design}
                  />
                ),
              )}
              {canRestore &&
                !saved.length &&
                !["request", "reject"].includes(kind) && (
                  <small className="text-muted-foreground">
                    {ka
                      ? "ამ ჩანაწერში აღსადგენი ნახაზი არ მოიძებნა."
                      : "No recoverable drawing in this entry."}
                  </small>
                )}
            </li>
          );
        })}
      </ol>
    </details>
  );
}
