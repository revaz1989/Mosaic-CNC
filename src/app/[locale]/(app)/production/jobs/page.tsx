import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Plus } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getProtectedUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { listJobs } from "@/server/services/production.service";
import {
  nextStep,
  phase,
  phaseTitles,
  readWorkflow,
} from "@/lib/production/workflow";
import { JobStatusBadge } from "@/components/production/job-status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatDate } from "@/lib/format";

export default async function JobsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await getProtectedUser();
  if (!user || !hasPermission(user.role, "JOBS_VIEW"))
    redirect("/" + locale + "/dashboard");
  const [t, jobs] = await Promise.all([getTranslations(), listJobs()]);
  const ka = locale === "ka";
  const titles = phaseTitles(ka);
  const rows = jobs
    .map((job) => {
      const step = nextStep(job.status, readWorkflow(job.workflow));
      const current = phase(step);
      const done = step === "completed" || step === "cancelled";
      return { job, step, current, done };
    })
    .sort((a, b) => Number(a.done) - Number(b.done));
  return (
    <div className="grid min-w-0 gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("nav.production")}</h1>
        {hasPermission(user.role, "JOBS_MANAGE") && (
          <Button asChild>
            <Link href="/production/jobs/new">
              <Plus />
              {ka ? "დამოუკიდებელი სამუშაო" : "Standalone job"}
            </Link>
          </Button>
        )}
      </header>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {titles.map((title, i) => (
          <Card
            key={i}
            className="flex items-center justify-between gap-2 p-4 text-sm"
          >
            <span>{title}</span>
            <strong className="text-xl">
              {
                rows.filter((r) => r.current === i && !r.job.pendingQuoteId)
                  .length
              }
            </strong>
          </Card>
        ))}
      </div>
      <Card className="overflow-x-auto p-3">
        {!rows.length ? (
          <p className="p-2 text-sm text-muted-foreground">
            {t("production.noJobs")}
          </p>
        ) : (
          <table className="w-full text-left text-sm [&_td]:px-3 [&_td]:py-3 [&_th]:px-3 [&_th]:py-3">
            <thead>
              <tr className="text-muted-foreground">
                <th>{t("production.jobNumber")}</th>
                <th>{t("project.design")}</th>
                <th>{t("project.tileQuantity")}</th>
                <th>{t("project.currentStage")}</th>
                <th>{t("common.status")}</th>
                <th>{t("common.createdAt")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ job, step, current, done }) => {
                const label =
                  step === "deliver"
                    ? t("projectStage.DELIVERY")
                    : step === "install"
                      ? t("projectStage.INSTALLATION")
                      : step === "handover"
                        ? ka
                          ? "ჩაბარება"
                          : "Handover"
                        : titles[current];
                return (
                  <tr key={job.id} className="border-t hover:bg-muted">
                    <td>
                      <Link
                        href={"/production/jobs/" + job.id}
                        className="block whitespace-nowrap font-mono font-medium text-primary underline"
                      >
                        {job.jobNumber}
                      </Link>
                      <small>{job.order?.orderNumber}</small>
                    </td>
                    <td>{job.pattern?.name ?? "—"}</td>
                    <td>{job.tileQuantity ?? "—"}</td>
                    <td>
                      {job.pendingQuoteId ? (
                        <span className="font-medium text-amber-800">
                          {ka ? "ელოდება დამტკიცებას" : "Approval pending"}
                        </span>
                      ) : done ? (
                        "—"
                      ) : (
                        label
                      )}
                    </td>
                    <td>
                      <JobStatusBadge
                        status={job.status}
                        label={
                          !done && current === 4
                            ? t("orderStatus.READY")
                            : t("jobStatus." + job.status)
                        }
                      />
                    </td>
                    <td>{formatDate(job.createdAt, locale)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
