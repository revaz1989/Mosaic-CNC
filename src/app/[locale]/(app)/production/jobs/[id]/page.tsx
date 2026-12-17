import { notFound, redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, Shapes } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import {
  getJob,
  findRemnantMatches,
} from "@/server/services/production.service";
import { materialOptions } from "@/server/services/catalog.service";
import { patternOptions } from "@/server/services/pattern.service";
import {
  areProjectStagesResolved,
  JOB_TRANSITIONS,
  isTerminalJobStatus,
  type JobStatus,
} from "@/lib/validation/production";
import { JobStatusBadge } from "@/components/production/job-status-badge";
import {
  JobStatusControls,
  JobConsumeForm,
  RemnantFinder,
} from "@/components/production/production-forms";
import { ProjectStages } from "@/components/production/project-stages";
import {
  ProjectQuantityForm,
  ProjectDesignForm,
} from "@/components/production/project-controls";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/format";
import { Decimal } from "@/lib/decimal";
import {
  workingDays,
  currentStageKind,
} from "@/lib/production/schedule";

export default async function JobDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;

  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "JOBS_VIEW")) {
    redirect(`/${locale}/dashboard`);
  }

  const [t, job, materials, patterns] = await Promise.all([
    getTranslations(),
    getJob(id),
    materialOptions(),
    patternOptions(),
  ]);
  if (!job) notFound();

  const canManage = hasPermission(user.role, "JOBS_MANAGE");
  const isTerminal = isTerminalJobStatus(job.status as JobStatus);
  const stagesResolved = areProjectStagesResolved(job.stages);
  const allowedJobTransitions = JOB_TRANSITIONS[job.status as JobStatus].filter(
    (status) => status !== "COMPLETED" || stagesResolved,
  );
  const reqArea = typeof sp.reqArea === "string" ? sp.reqArea : undefined;
  const matId = typeof sp.matId === "string" ? sp.matId : undefined;
  const remnants =
    reqArea && Number(reqArea) > 0
      ? await findRemnantMatches({
          materialId: matId || null,
          requiredAreaM2: Number(reqArea),
        })
      : [];

  const tileQty = job.tileQuantity ?? 0;
  const perTilePrice = job.quote?.quotedPrice
    ? new Decimal(job.quote.quotedPrice.toString()).div(job.quote.studioQuantity??1).toString()
    : null;
  const currency = job.quote?.currency ?? "GEL";
  const totalPrice =
    job.quote?.studioQuantity ? job.quote.quotedPrice.toString() : perTilePrice && tileQty > 0
      ? new Decimal(perTilePrice).mul(tileQty).toString()
      : null;
  const patternGeo = (job.pattern?.geometry ?? {}) as unknown as { svg?: string;studio?:import("@/lib/studio/model").Shape };

  const currentStage = currentStageKind(job.stages);
  const plannedMinutes = job.plannedDurationMinutes ?? null;
  const plannedHours = plannedMinutes ? plannedMinutes / 60 : null;
  const plannedDays = plannedMinutes ? workingDays(plannedMinutes) : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/production/jobs">
            <ArrowLeft className="size-4" />
            {t("common.back")}
          </Link>
        </Button>
        <h1 className="font-mono text-2xl font-bold">{job.jobNumber}</h1>
        <JobStatusBadge status={job.status} label={t(`jobStatus.${job.status}`)} />
        {job.quote ? (
          <span className="text-sm text-[var(--color-muted-foreground)]">
            {t("production.fromQuote")}: {job.quote.quoteNumber}
          </span>
        ) : null}
      </div>

      {job.notes ? <p className="text-sm">{job.notes}</p> : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("project.design")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex items-start gap-4">
              <div className="flex size-28 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[var(--color-border)] bg-white p-2">
                {patternGeo.studio?.parts?.length ? (
                  <svg width="96" height="96" viewBox={patternGeo.studio.box.join(" ")}>
                    {patternGeo.studio.parts.map((p,i)=><path key={i} fillRule="evenodd" fill={["#80604e","#30333a","#e6dfcf"][i%3]} d={p.paths.join(" ")}/>)}
                  </svg>
                ) : patternGeo.svg ? (
                  <svg width="96" height="96"><image width="96" height="96" href={"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(patternGeo.svg)}/></svg>
                ) : (
                  <Shapes className="size-8 text-[var(--color-muted-foreground)]/40" />
                )}
              </div>
              {job.pattern ? (
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                  <dt className="text-[var(--color-muted-foreground)]">
                    {t("costing.patternCode")}
                  </dt>
                  <dd className="font-mono">{job.pattern.code}</dd>
                  <dt className="text-[var(--color-muted-foreground)]">
                    {t("costing.patternName")}
                  </dt>
                  <dd>{job.pattern.name}</dd>
                  <dt className="text-[var(--color-muted-foreground)]">
                    {t("costing.figureArea")}
                  </dt>
                  <dd>
                    {formatNumber(job.pattern.figureAreaM2?.toString() ?? "0", locale)} m²
                  </dd>
                  <dt className="text-[var(--color-muted-foreground)]">
                    {t("costing.pieces")}
                  </dt>
                  <dd>{job.pattern.pieceCount}</dd>
                </dl>
              ) : (
                <p className="text-sm text-[var(--color-muted-foreground)]">
                  {t("project.noDesign")}
                </p>
              )}
            </div>
            {canManage && !isTerminal ? (
              <ProjectDesignForm
                jobId={job.id}
                locale={locale}
                patternId={job.patternId}
                patterns={patterns.map((p) => ({
                  id: p.id,
                  code: p.code,
                  name: p.name,
                }))}
              />
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("project.pricing")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {canManage && !isTerminal ? (
              <ProjectQuantityForm
                jobId={job.id}
                locale={locale}
                quantity={job.tileQuantity}
                plannedDurationMinutes={job.plannedDurationMinutes}
              />
            ) : null}
            {perTilePrice ? (
              <dl className="grid grid-cols-2 gap-y-1 text-sm">
                <dt className="text-[var(--color-muted-foreground)]">
                  {t("project.perTile")}
                </dt>
                <dd className="text-right">
                  {formatCurrency(perTilePrice, currency, locale)}
                </dd>
                <dt className="text-[var(--color-muted-foreground)]">
                  {t("project.tileQuantity")}
                </dt>
                <dd className="text-right">{formatNumber(tileQty, locale, 0)}</dd>
                <dt className="mt-1 border-t border-[var(--color-border)] pt-1 font-medium">
                  {t("project.total")}
                </dt>
                <dd className="mt-1 border-t border-[var(--color-border)] pt-1 text-right font-medium">
                  {totalPrice ? formatCurrency(totalPrice, currency, locale) : "—"}
                </dd>
              </dl>
            ) : (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {t("project.noQuote")}
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("project.stages")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ProjectStages
            jobId={job.id}
            locale={locale}
            canManage={canManage && !isTerminal}
            stages={job.stages.map((s) => ({
              id: s.id,
              kind: s.kind,
              status: s.status,
              startedAt: s.startedAt ? s.startedAt.toISOString() : null,
              completedAt: s.completedAt ? s.completedAt.toISOString() : null,
              quantity: s.quantity,
              version: s.version,
            }))}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("project.schedule")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
            <div className="flex flex-col">
              <dt className="text-[var(--color-muted-foreground)]">
                {t("project.plannedTime")}
              </dt>
              <dd className="text-lg font-semibold">
                {plannedHours == null
                  ? t("project.notSet")
                  : `${formatNumber(plannedHours, locale, 1)} ${t("project.hoursUnit")}`}
              </dd>
              <dd className="text-xs text-[var(--color-muted-foreground)]">
                {t("project.userPlannedTime")}
              </dd>
            </div>
            <div className="flex flex-col">
              <dt className="text-[var(--color-muted-foreground)]">
                {t("project.plannedWorkingDays")}
              </dt>
              <dd className="text-lg font-semibold">
                {plannedDays == null
                  ? t("project.notSet")
                  : `${plannedDays} ${t("project.workingDays")}`}
              </dd>
              <dd className="text-xs text-[var(--color-muted-foreground)]">
                {t("project.plannedWorkingDaysHint")}
              </dd>
            </div>
            <div className="flex flex-col">
              <dt className="text-[var(--color-muted-foreground)]">
                {t("project.currentStage")}
              </dt>
              <dd className="text-lg font-semibold">
                {job.stages.length === 0
                  ? "—"
                  : currentStage
                    ? t(`projectStage.${currentStage}`)
                    : t("project.completed")}
              </dd>
            </div>
          </dl>
          <p className="text-xs text-[var(--color-muted-foreground)]">
            {t("project.scheduleNote")}
          </p>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("production.advanceStatus")}</CardTitle>
          </CardHeader>
          <CardContent>
            {canManage ? (
              <JobStatusControls
                id={job.id}
                version={job.version}
                locale={locale}
                allowed={allowedJobTransitions}
              />
            ) : (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {t("errors.forbidden")}
              </p>
            )}
          </CardContent>
        </Card>

        {canManage && !isTerminal ? (
          <Card>
            <CardHeader>
              <CardTitle>{t("production.recordConsumption")}</CardTitle>
            </CardHeader>
            <CardContent>
              <JobConsumeForm jobId={job.id} locale={locale} />
            </CardContent>
          </Card>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("production.remnantSuggestions")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <RemnantFinder
            materials={materials.map((m) => ({ id: m.id, name: m.name }))}
            current={{ matId, reqArea }}
          />
          {reqArea && Number(reqArea) > 0 ? (
            remnants.length === 0 ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {t("production.noMatches")}
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("inventory.slabCode")}</TableHead>
                    <TableHead>{t("inventory.material")}</TableHead>
                    <TableHead className="text-right">{t("inventory.remainingArea")}</TableHead>
                    <TableHead className="text-right">{t("production.leftover")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {remnants.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono">
                        <Link href={`/inventory/slabs/${r.id}`} className="text-[var(--color-primary)] hover:underline">
                          {r.slabCode}
                        </Link>
                      </TableCell>
                      <TableCell>{r.materialName}</TableCell>
                      <TableCell className="text-right">
                        {formatNumber(r.remainingUsableAreaM2, locale)} m²
                      </TableCell>
                      <TableCell className="text-right">
                        {formatNumber(r.leftoverM2, locale)} m²
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("production.consumptions")}</CardTitle>
        </CardHeader>
        <CardContent>
          {job.consumptions.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("production.noConsumptions")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("common.createdAt")}</TableHead>
                  <TableHead>{t("inventory.slabCode")}</TableHead>
                  <TableHead>{t("inventory.material")}</TableHead>
                  <TableHead className="text-right">{t("inventory.consumeArea")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {job.consumptions.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="whitespace-nowrap text-[var(--color-muted-foreground)]">
                      {formatDateTime(c.createdAt, locale)}
                    </TableCell>
                    <TableCell className="font-mono">
                      <Link href={`/inventory/slabs/${c.slabId}`} className="text-[var(--color-primary)] hover:underline">
                        {c.slab.slabCode}
                      </Link>
                    </TableCell>
                    <TableCell>{c.slab.material.name}</TableCell>
                    <TableCell className="text-right">
                      {formatNumber(c.areaUsedM2.toString(), locale)} m²
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
