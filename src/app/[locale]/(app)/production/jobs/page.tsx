import { DeleteTest } from "@/components/production/delete-test";
import { ProjectMini } from "@/components/production/project-mini";
import { readBoardView, type BoardParams } from "@/lib/production/board-view";
import { laneOf } from "@/lib/production/board";
import { redirect } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { getProtectedUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { listJobs } from "@/server/services/production.service";
import { WorkshopBoard } from "@/components/production/workshop-board";

export default async function JobsPage({
  params,
  searchParams,
}: {
  searchParams: Promise<BoardParams>;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await getProtectedUser();
  if (!user || !hasPermission(user.role, "JOBS_VIEW"))
    redirect("/" + locale + "/dashboard");
  const all = await listJobs();
  const jobs = all.filter((j) => !j.archived);
  const archived = all.filter((j) => j.archived);
  return (
    <>
      {" "}
      <WorkshopBoard
        jobs={jobs}
        initialView={readBoardView(
          await searchParams,
          jobs.some((j) => ["work", "hold", "ready"].includes(laneOf(j)))
            ? "open"
            : "all",
        )}
        ka={locale === "ka"}
        initial={new Date().getTime()}
        manage={hasPermission(user.role, "JOBS_MANAGE")}
      />
      {hasPermission(user.role, "JOBS_MANAGE") && archived.length > 0 && (
        <details className="mt-5 rounded-lg border p-4">
          <summary className="cursor-pointer">
            {locale === "ka" ? "პროექტების არქივი" : "Archived projects"} ·{" "}
            {archived.length}
          </summary>
          {archived.map((j) => (
            <div
              key={j.id}
              className="flex flex-wrap items-center justify-between gap-2 border-b py-2"
            >
              <a
                className="flex items-center gap-3 py-2 underline"
                href={"/" + locale + "/production/jobs/" + j.id}
              >
                <ProjectMini art={j} />
                {j.jobNumber}
              </a>
              {user.role === "ADMIN" && (
                <DeleteTest
                  id={j.id}
                  version={j.version}
                  number={j.jobNumber}
                  ka={locale === "ka"}
                />
              )}
            </div>
          ))}
        </details>
      )}
    </>
  );
}
