import { notFound, redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import {
  getJob,
  findRemnantMatches,
} from "@/server/services/production.service";
import { materialOptions } from "@/server/services/catalog.service";
import {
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
import { formatDateTime, formatNumber } from "@/lib/format";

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

  const [t, job, materials] = await Promise.all([
    getTranslations(),
    getJob(id),
    materialOptions(),
  ]);
  if (!job) notFound();

  const canManage = hasPermission(user.role, "JOBS_MANAGE");
  const isTerminal = isTerminalJobStatus(job.status as JobStatus);
  const reqArea = typeof sp.reqArea === "string" ? sp.reqArea : undefined;
  const matId = typeof sp.matId === "string" ? sp.matId : undefined;
  const remnants =
    reqArea && Number(reqArea) > 0
      ? await findRemnantMatches({
          materialId: matId || null,
          requiredAreaM2: Number(reqArea),
        })
      : [];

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
            <CardTitle>{t("production.advanceStatus")}</CardTitle>
          </CardHeader>
          <CardContent>
            {canManage ? (
              <JobStatusControls
                id={job.id}
                version={job.version}
                locale={locale}
                allowed={JOB_TRANSITIONS[job.status as JobStatus]}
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
