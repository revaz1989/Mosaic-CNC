import { NextResponse, type NextRequest } from "next/server";
import { getProtectedUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import {
  exchangeRateTemplateCsv,
  exchangeRatesToCsv,
} from "@/lib/csv/exchange-rates";
import { listExchangeRatesForExport } from "@/server/services/accounting.service";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getProtectedUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  if (!hasPermission(user.role, "ACCOUNTING_VIEW")) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  const date = new Date().toISOString().slice(0, 10);
  const template = request.nextUrl.searchParams.get("template") === "1";
  const csv = template
    ? exchangeRateTemplateCsv()
    : exchangeRatesToCsv(
        (await listExchangeRatesForExport()).map((rate) => ({
          currencyCode: rate.currencyCode,
          validOn: rate.validOn.toISOString().slice(0, 10),
          rateToGel: rate.rateToGel.toString(),
          source: rate.source ?? "",
        })),
      );
  const filename = template
    ? "exchange-rates-template.csv"
    : `exchange-rates-${date}.csv`;

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
