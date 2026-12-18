import { notFound, redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, Clock, PackageCheck, ShieldAlert } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getProtectedUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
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
import {
  ProjectStages,
  WorkshopActions,
} from "@/components/production/project-stages";
import { PrintSheet } from "@/components/production/project-controls";
import { Mosaic } from "@/components/studio/preview";
import "@/components/studio/studio.css";
import { Card } from "@/components/ui/card";
import { formatCurrency, formatNumber } from "@/lib/format";

export default async function JobDetailPage({
  params,
}: {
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
  const canManage = hasPermission(user.role, "JOBS_MANAGE");
  const canQuote = hasPermission(user.role, "QUOTES_VIEW");
  const flow = readWorkflow(job.workflow);
  const step = nextStep(job.status, flow);
  const active = phase(step);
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
  const pending = !!job.pendingQuoteId;
  const materialUsage = job.consumptions.filter(
    (c) => !job.approvedAt || c.createdAt >= job.approvedAt,
  );
  const ready = !!flow.packedAt && !closed;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <header className="flex flex-wrap items-center gap-3">
        <Link
          className="no-print rounded-lg border p-2"
          aria-label={t("common.back")}
          href="/production/jobs"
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
        <div className="ml-auto">
          <PrintSheet label={l("Print job sheet", "სამუშაო ფურცლის ბეჭდვა")} />
        </div>
      </header>
      {pending && (
        <div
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
      {!closed && <ProjectStages step={step} ka={ka} />}
      {job.notes && <p className="text-sm">{job.notes}</p>}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-4">
          <Card className="grid min-w-0 gap-3 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-mono text-xs text-muted-foreground">
                  {snapshot?.design.code ?? job.pattern?.code}
                </p>
                <h2 className="text-lg font-semibold">
                  {option?.name ?? job.pattern?.name ?? t("project.noDesign")}
                </h2>
              </div>
              <p className="text-lg font-semibold">
                {count ?? "—"} {l("tiles", "ფილა")}
              </p>
            </div>
            {option && snapshot ? (
              <>
                <p className="text-sm">
                  {num(option.width)} × {num(option.height)} × {num(option.mm)}{" "}
                  mm · {num(option.actual)} m² ·{" "}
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
                    {Math.ceil(snapshot.price.machineMinutes)} {l("min", "წთ")}
                  </span>
                  <span>
                    {l("Assembly", "აწყობა")} ·{" "}
                    {Math.ceil(snapshot.price.assemblyMinutes)} {l("min", "წთ")}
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
              {snapshot.price.consumption.map((s) => {
                const held = job.reserved.filter((r) => r.materialId === s.id);
                const used = materialUsage
                  .filter((c) => c.slab.materialId === s.id)
                  .reduce((a, c) => a + Number(c.areaUsedM2), 0);
                const shortage =
                  s.required -
                  used -
                  held.reduce((a, r) => a + Number(r.remainingUsableAreaM2), 0);
                return (
                  <div key={s.id} className="grid gap-1 border-t pt-2">
                    <p className="font-medium">
                      {s.name} · {num(s.required)} m²
                    </p>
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
            <Card className="no-print grid gap-4 p-4">
              <h2 className="font-semibold">
                {active === 4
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
          <Card className="grid gap-3 p-4 text-sm">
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
            {flow.cam && <p className="break-words">DXF / CAM · {flow.cam}</p>}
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
                <h3 className="font-medium">{t("production.consumptions")}</h3>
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
    </div>
  );
}
