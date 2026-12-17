import { notFound, redirect } from "next/navigation";
import { getProtectedUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { clientBoard } from "@/server/services/studio.service";
import { Presentation } from "@/components/studio/presentation";
export default async function PresentationPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const user = await getProtectedUser();
  if (!user) redirect("/" + locale + "/login");
  if (!hasPermission(user.role, "QUOTES_CREATE")) notFound();
  const board = await clientBoard(user.id, id).catch(() => null);
  if (!board) notFound();
  return <Presentation {...board} ka={locale === "ka"} />;
}
