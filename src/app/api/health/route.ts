import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  let database: "ok" | "error" = "ok";
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    database = "error";
  }

  const ok = database === "ok";
  return NextResponse.json(
    {
      ok,
      time: new Date().toISOString(),
      database,
      version: process.env.APP_VERSION ?? process.env.GIT_SHA ?? "dev",
    },
    { status: ok ? 200 : 503 },
  );
}
