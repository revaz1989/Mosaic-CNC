import { NextResponse, type NextRequest } from "next/server";
import { getProtectedUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import {
  buildFinanceExportBuffer,
  parseFinanceExportRange,
} from "@/server/services/finance-export.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getProtectedUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  if (
    !hasPermission(user.role, "FINANCE_VIEW") ||
    !hasPermission(user.role, "TAX_VIEW")
  ) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  const parsed = parseFinanceExportRange(request.nextUrl.searchParams);
  if (!parsed.ok) {
    return new NextResponse(parsed.message, { status: 400 });
  }

  const buffer = await buildFinanceExportBuffer(parsed.range);
  const date = new Date().toISOString().slice(0, 10);

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="finance-rs-export-${date}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
