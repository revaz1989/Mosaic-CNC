import { NextResponse } from "next/server";
import { getProtectedUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { getSlabImage } from "@/server/services/inventory.service";

export const dynamic = "force-dynamic";

// Serves a slab's uploaded photo. Auth-gated, so it's fetched as a same-origin
// <img> (the session cookie rides along); next/image can't be used because the
// optimizer would fetch without the cookie and get a 401.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getProtectedUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  if (!hasPermission(user.role, "SLABS_VIEW")) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  const { id } = await params;
  const image = await getSlabImage(id);
  if (!image) return new NextResponse("Not found", { status: 404 });

  return new NextResponse(new Uint8Array(image.data), {
    headers: {
      "Content-Type": image.mimeType,
      "Cache-Control": "private, max-age=3600",
    },
  });
}
