import { NextResponse } from "next/server";
import { hasPermission } from "@/lib/permissions";
import { getProtectedUser } from "@/lib/auth/current-user";
import { getThreadMessages } from "@/server/services/message.service";
import { isAppError } from "@/lib/errors";

export const dynamic = "force-dynamic";

// Messages for an open thread — polled by the thread view (also keeps it read).
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getProtectedUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  if (!hasPermission(user.role, "STAFF_MESSAGES"))
    return new NextResponse("Forbidden", { status: 403 });

  const { id } = await params;
  try {
    const messages = await getThreadMessages(id, user.id);
    return NextResponse.json(
      { messages },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const status = isAppError(error) ? error.status : 500;
    return new NextResponse(status === 404 ? "Not found" : "Error", { status });
  }
}
