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
  const jobs = await listJobs();
  return (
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
  );
}
