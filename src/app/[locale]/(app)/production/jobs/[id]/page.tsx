import { CncFiles } from "@/components/production/cnc-files";
import { boardReturn, type BoardParams } from "@/lib/production/board-view";
import { notFound, redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, Clock, PackageCheck, ShieldAlert } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getProtectedUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import {
  DesignLink,
  ReferenceImage,
} from "@/components/production/design-link";
import { drawingOptions } from "@/server/services/design-link.service";
import {
  TileQuantityProvider,
  TileShortcut,
} from "@/components/production/tile-quantity";
import { DesignHistory } from "@/components/production/design-history";
import { allowsReferenceDesign, linkable } from "@/lib/production/workflow";
import { getJob } from "@/server/services/production.service";
import {
  nextStep,
  phase,
  phaseTitles,
  readWorkflow,
} from "@/lib/production/workflow";
import { isTerminalJobStatus } from "@/lib/validation/production";
import { presentation } from "@/lib/studio/price";
import type { Shape } from "@/lib/studio/model";
import { JobStatusBadge } from "@/components/production/job-status-badge";
import { ProjectStages } from "@/components/production/stage-path";
import { WorkshopActions } from "@/components/production/project-stages";
import { ProjectArchive } from "@/components/production/project-archive";
import { PrintSheet } from "@/components/production/project-controls";
import { Mosaic } from "@/components/studio/preview";
import "@/components/studio/studio.css";
import { Card } from "@/components/ui/card";
import { formatCurrency, formatNumber } from "@/lib/format";

export default async function JobDetailPage({
  params,
  searchParams,
}: {
  searchParams: Promise<BoardParams>;
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await getProtectedUser();
  if (!user || !hasPermission(user.role, "JOBS_VIEW"))
    redirect("/" + locale + "/dashboard");
  const [t, job] = await Promise.all([getTranslations(), getJob(id)]);
  if (!job) notFound();
  const ka = locale === "ka";
  const l = (en: string, geo: string) => (ka ? geo : en);
  const num = (value: number) => formatNumber(value, locale);
  const date = (value: Date | string) =>
    new Date(value).toLocaleString(ka ? "ka-GE" : "en-GB", {
      timeZone: "Asia/Tbilisi",
      dateStyle: "medium",
      timeStyle: "short",
    });
  const closed = isTerminalJobStatus(job.status);
  const admin = hasPermission(user.role, "JOBS_MANAGE");
  const canQuote = hasPermission(user.role, "QUOTES_VIEW");
  const flow = readWorkflow(job.workflow);
  const canManage = admin && !flow.archivedAt;
  const step = nextStep(job.status, flow);
  const active = step === "cut" ? 1 : phase(step);
  const snapshot = job.snapshot;
  const option = snapshot
    ? presentation(snapshot.design, snapshot.studio.config, snapshot.price)
    : null;
  const geo = job.pattern?.geometry as unknown as {
    studio?: Shape;
    svg?: string;
  } | null;
  const count = job.tileQuantity;
  const quote = job.quote;
  const linked =
    flow.linkedDesign?.id === job.patternId && !snapshot
      ? flow.linkedDesign
      : undefined;
  const request = flow.designRequest;
  const allowLink = canManage && !flow.linkedDesign && linkable(job, quote);
  const current = linked ?? job.pattern;
  const allowEdit =
    canManage &&
    !!current &&
    current.id === job.patternId &&
    !request &&
    !snapshot &&
    allowsReferenceDesign(job, quote);
  const options =
    allowLink || allowEdit
      ? await drawingOptions(request ? [request.id] : undefined)
      : [];
  const pending = !!job.pendingQuoteId;
  const materialUsage = job.consumptions.filter(
    (c) => !job.approvedAt || c.createdAt >= job.approvedAt,
  );
  const enterTiles =
    canManage &&
    !closed &&
    !pending &&
    step === "prepare" &&
    job.approved &&
    job.stockReady &&
    !!job.patternId &&
    (!count || (!job.quoteId && !job.orderId));
  const ready = !!flow.packedAt && !closed;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <header className="flex flex-wrap items-center gap-3">
        <Link
          className="no-print rounded-lg border p-2"
          aria-label={t("common.back")}
          title={l("Return to projects", "პროექტების დაფაზე დაბრუნება")}
          href={boardReturn(await searchParams, job.id)}
        >
          <ArrowLeft className="size-4" />
        </Link>
        <h1 className="font-mono text-2xl font-bold">{job.jobNumber}</h1>
        <JobStatusBadge
          status={job.status}
          label={ready ? t("orderStatus.READY") : t("jobStatus." + job.status)}
        />
        {job.order &&
          (canQuote ? (
            <Link
              className="text-sm text-primary underline"
              href={"/orders/" + job.orderId}
            >
              {job.order.orderNumber}
            </Link>
          ) : (
            <span className="text-sm">{job.order.orderNumber}</span>
          ))}
        {quote && (
          <span className="text-sm text-muted-foreground">
            {quote.quoteNumber} · v{quote.revision}
          </span>
        )}
        {flow.archivedAt && <strong>{l("Archived", "არქივშია")}</strong>}
        {admin && (
          <ProjectArchive
            id={job.id}
            version={job.version}
            archived={!!flow.archivedAt}
            ka={ka}
          />
        )}
        <div className="ml-auto">
          <PrintSheet label={l("Print job sheet", "სამუშაო ფურცლის ბეჭდვა")} />
        </div>
      </header>
      <CncFiles
        job={job}
        files={flow.cnc ?? []}
        role={user.role}
        ka={ka}
        archived={!!flow.archivedAt}
      />
      {pending && (
        <div
          id="revision"
          style={{ scrollMarginTop: 80 }}
          role="alert"
          className="flex gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950"
        >
          <ShieldAlert className="size-5 shrink-0" />
          <p>
            {l(
              "On hold for approval. Do not cut or use stock. The last approved design is shown below.",
              "პროექტი შეჩერებულია ცვლილების დამტკიცებამდე. არ გაჭრათ და არ გამოიყენოთ მარაგი. ქვემოთ ნაჩვენებია ბოლო დამტკიცებული დიზაინი.",
            )}
            {canQuote && (
              <Link
                className="ml-2 underline"
                href={"/quotes/" + job.pendingQuoteId}
              >
                {l("Review revision", "ცვლილების ნახვა")}
              </Link>
            )}
          </p>
        </div>
      )}
      {step !== "cancelled" && (
        <ProjectStages
          key={job.version}
          ka={ka}
          initial={new Date().getTime()}
          state={{
            step,
            until: flow.cureUntil ?? null,
            needsUsage: false,
            hold: pending
              ? "approval"
              : !job.approved
                ? "mismatch"
                : !job.patternId && (step === "cut" || step === "resume")
                  ? "design"
                  : !job.stockReady &&
                      ["prepare", "cut", "resume"].includes(step)
                    ? "stock"
                    : step === "resume"
                      ? "paused"
                      : null,
          }}
          records={job.stages.map((s) => ({
            kind: s.kind,
            status: s.status,
            start: s.startedAt?.toISOString() ?? null,
            finish: s.completedAt?.toISOString() ?? null,
          }))}
        />
      )}

      {job.notes && <p className="text-sm">{job.notes}</p>}
      <TileQuantityProvider key={job.id + "-" + job.version} saved={count}>
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="grid min-w-0 gap-4">
            <Card id="drawing" className="grid min-w-0 gap-3 p-4 scroll-mt-20">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-xs text-muted-foreground">
                    {snapshot?.design.code ?? linked?.code ?? job.pattern?.code}
                  </p>
                  <h2 className="text-lg font-semibold">
                    {option?.name ??
                      linked?.name ??
                      job.pattern?.name ??
                      t("project.noDesign")}
                  </h2>
                </div>
                {enterTiles ? (
                  <TileShortcut ka={ka} />
                ) : (
                  <p className="text-lg font-semibold">
                    {count ?? "—"} {l("tiles", "ფილა")}
                  </p>
                )}
              </div>
              {allowLink && (
                <DesignLink
                  key={job.version}
                  ka={ka}
                  jobId={job.id}
                  version={job.version}
                  number={job.jobNumber}
                  admin={user.role === "ADMIN"}
                  request={
                    request
                      ? {
                          id: request.id,
                          name: request.name,
                          version: request.version,
                          code: request.code,
                        }
                      : null
                  }
                  options={options}
                />
              )}
              {option && snapshot ? (
                <>
                  <p className="text-sm">
                    {num(option.width)} × {num(option.height)} ×{" "}
                    {num(option.mm)} mm · {num(option.actual)} m² ·{" "}
                    {num(snapshot.price.pieces * option.quantity)}{" "}
                    {l("pieces", "დეტალი")}
                  </p>
                  {/* Only the assembly drawing crosses the client boundary, never the quote or rates. */}
                  <div className="ds">
                    <Mosaic
                      ka={ka}
                      view={{
                        box: option.box,
                        repeat: option.repeat,
                        grout: option.grout,
                        width: option.width,
                        height: option.height,
                        installed: false,
                        dimensions: true,
                        labels: true,
                        gap: option.gap,
                        parts: option.parts,
                        legacyImage: snapshot.design.legacyImage,
                      }}
                    />
                  </div>
                  <div className="flex flex-wrap gap-4 text-sm">
                    <span>
                      {l("Waterjet", "წყლის ჭავლით ჭრა")} ·{" "}
                      {Math.ceil(snapshot.price.machineMinutes)}{" "}
                      {l("min", "წთ")}
                    </span>
                    <span>
                      {l("Assembly", "აწყობა")} ·{" "}
                      {Math.ceil(snapshot.price.assemblyMinutes)}{" "}
                      {l("min", "წთ")}
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm [&_td]:py-2 [&_th]:py-2 [&_tr]:border-t">
                      <thead>
                        <tr>
                          <th>{l("Part", "დეტალი")}</th>
                          <th>{t("inventory.material")}</th>
                          <th>{l("Per tile", "ფილაზე")}</th>
                          <th>{l("Batch", "პარტია")}</th>
                          <th>{l("Cut, m", "ჭრა, მ")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {snapshot.price.details.map((p, i) => (
                          <tr key={i}>
                            <td className="font-mono">{p.key}</td>
                            <td>{p.name}</td>
                            <td>{num(p.count)}</td>
                            <td>{num(p.count * option.quantity)}</td>
                            <td>{num((p.cut * option.quantity) / 1000)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : linked ? (
                <>
                  <p className="text-sm">
                    {l(
                      "Linked by administrator",
                      "მიბმულია ადმინისტრატორის მიერ",
                    )}{" "}
                    · v{linked.version} · {date(linked.at)}
                  </p>
                  <ReferenceImage
                    drawing={{
                      id: linked.id,
                      code: linked.code,
                      name: linked.name,
                      version: linked.version,
                      parts: linked.parts,
                      box: linked.box,
                      svg: linked.svg,
                    }}
                  />
                  <small>
                    {l(
                      "Reference colors only. Verify CAM before cutting.",
                      "ფერები პირობითია. ჭრამდე გადაამოწმეთ CAM.",
                    )}
                  </small>
                </>
              ) : geo?.studio?.parts?.length ? (
                <svg
                  className="mx-auto max-h-60 w-full"
                  viewBox={geo.studio.box.join(" ")}
                  aria-label={t("project.design")}
                >
                  {geo.studio.parts.map((part, i) => (
                    <path
                      key={i}
                      d={part.paths.join(" ")}
                      fillRule="evenodd"
                      fill="#e0ddd7"
                      stroke="#514e46"
                      strokeWidth={0.5}
                    />
                  ))}
                </svg>
              ) : geo?.svg ? (
                <svg className="h-56 w-full">
                  <image
                    width="100%"
                    height="100%"
                    href={
                      "data:image/svg+xml;charset=utf-8," +
                      encodeURIComponent(geo.svg)
                    }
                  />
                </svg>
              ) : null}
              {allowEdit && current && (
                <DesignLink
                  key={job.version}
                  jobId={job.id}
                  version={job.version}
                  number={job.jobNumber}
                  admin
                  ka={ka}
                  options={options}
                  request={null}
                  current={{
                    id: current.id,
                    name: current.name,
                    code: current.code,
                    version: current.version,
                  }}
                />
              )}
              {user.role === "ADMIN" && (
                <DesignHistory
                  jobId={job.id}
                  number={job.jobNumber}
                  version={job.version}
                  quoteId={job.quoteId}
                  current={current}
                  canRestore={!request && (allowLink || allowEdit)}
                  options={options}
                  ka={ka}
                />
              )}
              {canQuote && quote && (
                <Link
                  className="no-print text-sm text-primary underline"
                  href={"/quotes/" + quote.id}
                >
                  {l("Offer", "შეთავაზება")} · {quote.quoteNumber} ·{" "}
                  {formatCurrency(
                    option?.total ?? quote.quotedPrice.toString(),
                    quote.currency,
                    locale,
                  )}
                </Link>
              )}
            </Card>
            {snapshot && (
              <Card className="grid gap-3 p-4 text-sm">
                <h2 className="font-semibold">
                  {l("Stone requirements", "საჭირო ქვა")} · {option?.mm} mm
                </h2>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                  <span>
                    <i className="mr-1 inline-block size-2 rounded-full bg-[#20756b]" />
                    {l("Used", "გამოყენებულია")}
                  </span>
                  <span>
                    <i className="mr-1 inline-block size-2 rounded-full bg-[#8aadc8]" />
                    {l("Reserved", "დაჯავშნილია")}
                  </span>
                  <span>
                    {l(
                      "Relative to required area",
                      "საჭირო ფართობთან შედარებით",
                    )}
                  </span>
                </div>
                {snapshot.price.consumption.map((s) => {
                  const held = job.reserved.filter(
                    (r) => r.materialId === s.id,
                  );
                  const used = materialUsage
                    .filter((c) => c.slab.materialId === s.id)
                    .reduce((a, c) => a + Number(c.areaUsedM2), 0);
                  const shortage =
                    s.required -
                    used -
                    held.reduce(
                      (a, r) => a + Number(r.remainingUsableAreaM2),
                      0,
                    );
                  return (
                    <div key={s.id} className="grid gap-1 border-t pt-2">
                      <p className="font-medium">
                        {s.name} · {num(s.required)} m²
                      </p>
                      {s.required > 0 && (
                        <div
                          className="my-1 flex h-2 overflow-hidden rounded-full bg-stone-100"
                          aria-hidden
                        >
                          <div
                            className="bg-[#20756b]"
                            style={{
                              width:
                                Math.min(100, (100 * used) / s.required) + "%",
                            }}
                          />
                          <div
                            className="bg-[#8aadc8]"
                            style={{
                              width:
                                Math.max(
                                  0,
                                  (100 *
                                    (s.required -
                                      used -
                                      Math.max(0, shortage))) /
                                    s.required,
                                ) + "%",
                            }}
                          />
                        </div>
                      )}
                      {!pending && !job.stockReady && shortage > 1e-8 && (
                        <p className="text-destructive">
                          {l("Short by", "დანაკლისი")}{" "}
                          {num(Math.ceil(shortage * 10000 - 1e-8) / 10000)} m²
                        </p>
                      )}
                      {held.map((r) => (
                        <p key={r.slabCode}>
                          <span className="font-mono">{r.slabCode}</span> ·{" "}
                          {num(Number(r.remainingUsableAreaM2))} m² ·{" "}
                          {l("Reserved", "დაჯავშნილია")}{" "}
                          {r.location && " · " + r.location}
                        </p>
                      ))}
                      {used > 0 && (
                        <p>
                          {l("Used", "გამოყენებულია")} · {num(used)} m²
                        </p>
                      )}
                    </div>
                  );
                })}
              </Card>
            )}
          </div>
          <div className="grid min-w-0 gap-4">
            {!closed && !pending && canManage && (
              <Card
                id="action"
                className="no-print grid gap-4 p-4 scroll-mt-20"
              >
                <h2 className="font-semibold">
                  {step === "pack"
                    ? l(
                        "Curing and final inspection",
                        "გაშრობა და საბოლოო შემოწმება",
                      )
                    : active === 4
                      ? l("Handover", "ჩაბარება")
                      : phaseTitles(ka)[active]}
                </h2>
                <WorkshopActions
                  job={job}
                  ka={ka}
                  admin={user.role === "ADMIN"}
                  canConsume={hasPermission(user.role, "SLABS_CONSUME")}
                />
              </Card>
            )}
            <Card id="record" className="grid gap-3 p-4 text-sm scroll-mt-20">
              <h2 className="flex items-center gap-2 font-semibold">
                <Clock className="size-4" />
                {l("Production record", "წარმოების ჩანაწერი")}
              </h2>
              {job.plannedDurationMinutes && (
                <p>
                  {t("project.plannedTime")} ·{" "}
                  {num(job.plannedDurationMinutes / 60)} {l("h", "სთ")}
                </p>
              )}
              {flow.cam && (
                <p className="break-words">DXF / CAM · {flow.cam}</p>
              )}
              {flow.preparedAt && (
                <p>
                  {t("projectStage.TEMPLATES")} · {flow.templates} ·{" "}
                  {date(flow.preparedAt)}
                </p>
              )}
              {flow.firstTileAt && (
                <p>
                  {l("First tile approved", "პირველი ფილა დამტკიცებულია")} ·{" "}
                  {date(flow.firstTileAt)}
                </p>
              )}
              {flow.cureUntil && (
                <p>
                  {l("Curing ends", "გაშრობის დასრულება")} ·{" "}
                  {date(flow.cureUntil)}
                </p>
              )}
              {flow.packedAt && (
                <p>
                  <PackageCheck className="mr-1 inline size-4" />
                  {flow.accepted} {l("packed", "შეფუთულია")} · {flow.recuts}{" "}
                  {l("recuts", "ხელახლა მოჭრილი")} · {date(flow.packedAt)}
                </p>
              )}
              {flow.cancellation && <p>{flow.cancellation}</p>}
              <details open={closed}>
                <summary className="cursor-pointer font-medium">
                  {t("project.stages")}
                </summary>
                {job.stages.map((s) => (
                  <div key={s.id} className="my-2 border-t pt-2">
                    <div className="flex flex-wrap justify-between gap-1">
                      <span>
                        {t("projectStage." + s.kind)} {s.quantity ?? ""}
                      </span>
                      <span>{t("projectStageStatus." + s.status)}</span>
                    </div>
                    {s.startedAt && (
                      <p className="text-xs text-muted-foreground">
                        {date(s.startedAt)}{" "}
                        {s.completedAt && "– " + date(s.completedAt)}
                      </p>
                    )}
                    {s.notes && <p>{s.notes}</p>}
                  </div>
                ))}
              </details>
              {job.consumptions.length > 0 && (
                <div className="grid gap-2">
                  <h3 className="font-medium">
                    {t("production.consumptions")}
                  </h3>
                  {job.consumptions.map((c) => (
                    <div key={c.id} className="border-t pt-2">
                      <p>
                        <span className="font-mono">{c.slab.slabCode}</span> ·{" "}
                        {c.slab.material.name} · {num(Number(c.areaUsedM2))} m²
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {date(c.createdAt)} {c.notes}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      </TileQuantityProvider>
    </div>
  );
}
