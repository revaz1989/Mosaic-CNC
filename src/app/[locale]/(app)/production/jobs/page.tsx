import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Plus } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { listJobs } from "@/server/services/production.service";
import { JobStatusBadge } from "@/components/production/job-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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

      <Card>
        <CardContent className="pt-6">
          {jobs.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("production.noJobs")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("production.jobNumber")}</TableHead>
                  <TableHead>{t("common.status")}</TableHead>
                  <TableHead className="text-right">
                    {t("production.consumptions")}
                  </TableHead>
                  <TableHead>{t("common.createdAt")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {jobs.map((j) => (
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
