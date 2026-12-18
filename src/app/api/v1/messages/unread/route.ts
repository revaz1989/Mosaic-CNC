import { NextResponse } from "next/server";
import { hasPermission } from "@/lib/permissions";
import { getProtectedUser } from "@/lib/auth/current-user";
import { getUnreadCount } from "@/server/services/message.service";

export const dynamic = "force-dynamic";

// Total unread message count for the signed-in user — polled by the nav badge.
export async function GET() {
  const user = await getProtectedUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  if (!hasPermission(user.role, "STAFF_MESSAGES"))
    return new NextResponse("Forbidden", { status: 403 });
  const count = await getUnreadCount(user.id);
  return NextResponse.json(
    { count },
    { headers: { "Cache-Control": "no-store" } },
  );
}
