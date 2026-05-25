import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Plus } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { listJobs } from "@/server/services/production.service";
import { currentStageKind, stageProgress } from "@/lib/production/schedule";
import { PROJECT_STAGE_KINDS } from "@/lib/validation/production";
import { JobStatusBadge } from "@/components/production/job-status-badge";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate } from "@/lib/format";

export default async function JobsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "JOBS_VIEW")) {
    redirect(`/${locale}/dashboard`);
  }

  const [t, jobs] = await Promise.all([getTranslations(), listJobs()]);
  const canManage = hasPermission(user.role, "JOBS_MANAGE");

  const projects = jobs.map((j) => ({
    ...j,
    currentStage: currentStageKind(j.stages),
    progress: stageProgress(j.stages),
  }));

  // Pipeline overview: how many projects currently sit at each stage.
  const byStage = new Map<string, number>();
  let completedCount = 0;
  for (const p of projects) {
    if (p.currentStage) {
      byStage.set(p.currentStage, (byStage.get(p.currentStage) ?? 0) + 1);
    } else if (p.progress.total > 0) {
      completedCount += 1; // every stage resolved
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t("nav.production")}</h1>
        {canManage ? (
          <Button asChild>
            <Link href="/production/jobs/new">
              <Plus className="size-4" />
              {t("production.newJob")}
            </Link>
          </Button>
        ) : null}
      </div>

      {projects.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("project.byStage")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {PROJECT_STAGE_KINDS.map((kind) => {
                const count = byStage.get(kind) ?? 0;
                return (
                  <div
                    key={kind}
                    className={`flex items-center gap-2 rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm ${
                      count === 0 ? "opacity-45" : ""
                    }`}
                  >
                    <span>{t(`projectStage.${kind}`)}</span>
                    <span className="font-mono font-bold">{count}</span>
                  </div>
                );
              })}
              <div
                className={`flex items-center gap-2 rounded-md border border-[var(--color-primary)] px-3 py-1.5 text-sm ${
                  completedCount === 0 ? "opacity-45" : ""
                }`}
              >
                <span>{t("project.completed")}</span>
                <span className="font-mono font-bold">{completedCount}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="pt-6">
          {projects.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("production.noJobs")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("production.jobNumber")}</TableHead>
                  <TableHead>{t("common.status")}</TableHead>
                  <TableHead>{t("project.currentStage")}</TableHead>
                  <TableHead>{t("project.progress")}</TableHead>
                  <TableHead className="text-right">
                    {t("production.consumptions")}
                  </TableHead>
                  <TableHead>{t("common.createdAt")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {projects.map((j) => (
                  <TableRow key={j.id}>
                    <TableCell className="font-mono">
                      <Link
                        href={`/production/jobs/${j.id}`}
                        className="text-[var(--color-primary)] hover:underline"
                      >
                        {j.jobNumber}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <JobStatusBadge
                        status={j.status}
                        label={t(`jobStatus.${j.status}`)}
                      />
                    </TableCell>
                    <TableCell>
                      {j.progress.total === 0 ? (
                        <span className="text-[var(--color-muted-foreground)]">
                          —
                        </span>
                      ) : j.currentStage ? (
                        <Badge variant="secondary">
                          {t(`projectStage.${j.currentStage}`)}
                        </Badge>
                      ) : (
                        <Badge variant="success">{t("project.completed")}</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-[var(--color-muted-foreground)]">
                      {j.progress.total === 0
                        ? "—"
                        : `${j.progress.resolved}/${j.progress.total}`}
                    </TableCell>
                    <TableCell className="text-right">
                      {j._count.consumptions}
                    </TableCell>
                    <TableCell className="text-[var(--color-muted-foreground)]">
                      {formatDate(j.createdAt, locale)}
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
