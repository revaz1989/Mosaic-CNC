import { NextResponse, type NextRequest } from "next/server";
import { getProtectedUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import {
  buildAccountingExportFilename,
  buildAccountingExportBuffer,
  parseAccountingExportLocale,
  parseAccountingExportRange,
} from "@/server/services/accounting-export.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getProtectedUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  if (!hasPermission(user.role, "ACCOUNTING_VIEW")) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  const parsed = parseAccountingExportRange(request.nextUrl.searchParams);
  if (!parsed.ok) {
    return new NextResponse(parsed.message, { status: 400 });
  }

  const generatedAt = new Date();
  const buffer = await buildAccountingExportBuffer(
    parsed.range,
    parseAccountingExportLocale(request.nextUrl.searchParams),
  );
  const filename = buildAccountingExportFilename(parsed.range, generatedAt);

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
