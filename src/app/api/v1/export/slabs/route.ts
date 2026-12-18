import { NextResponse, type NextRequest } from "next/server";
import { getProtectedUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { slabFilterSchema } from "@/lib/validation/slab";
import { getSlabsForExport } from "@/server/services/inventory.service";
import { slabsToCsv } from "@/lib/csv/slabs";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getProtectedUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  if (
    !hasPermission(user.role, "SLABS_EXPORT") ||
    !hasPermission(user.role, "STOCK_COSTS_VIEW")
  ) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  const sp = request.nextUrl.searchParams;
  const parsed = slabFilterSchema.safeParse({
    q: sp.get("q") ?? undefined,
    materialId: sp.get("materialId") ?? undefined,
    supplierId: sp.get("supplierId") ?? undefined,
    groupId: sp.get("groupId") ?? undefined,
    status: sp.get("status") ?? undefined,
    batch: sp.get("batch") ?? undefined,
    kind: sp.get("kind") ?? undefined,
  });
  if (!parsed.success)
    return new NextResponse("Invalid filters", { status: 400 });
  const filter = parsed.data;

  const rows = await getSlabsForExport(filter);
  const csv = slabsToCsv(rows);
  const date = new Date().toISOString().slice(0, 10);

  return new NextResponse(csv, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="slabs-${date}.csv"`,
    },
  });
}
