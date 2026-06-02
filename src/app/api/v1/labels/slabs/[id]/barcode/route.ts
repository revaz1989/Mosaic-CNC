import { NextResponse } from "next/server";
import { getProtectedUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/db";
import { generateCode128Svg } from "@/lib/barcode/code128";

export const dynamic = "force-dynamic";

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
  const slab = await prisma.slab.findUnique({
    where: { id },
    select: { barcodeValue: true },
  });
  if (!slab) return new NextResponse("Not found", { status: 404 });

  const svg = generateCode128Svg(slab.barcodeValue);
  return new NextResponse(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
