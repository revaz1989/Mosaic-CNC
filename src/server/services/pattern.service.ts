import { prisma } from "@/lib/db";
import { nextPatternCode } from "@/lib/codes";
import type { Prisma } from "@/generated/prisma";

export interface CreatePatternArgs {
  name: string;
  description?: string | null;
  figureAreaM2: number;
  cutLengthMm: number;
  pieceCount: number;
  defaultYieldPercent?: number | null;
  geometry?: Prisma.InputJsonValue;
}

export async function createPattern(args: CreatePatternArgs) {
  return prisma.$transaction(async (tx) => {
    const code = await nextPatternCode(tx);
    return tx.pattern.create({
      data: {
        code,
        name: args.name,
        description: args.description ?? null,
        figureAreaM2: args.figureAreaM2.toString(),
        cutLengthMm: args.cutLengthMm.toString(),
        pieceCount: args.pieceCount,
        defaultYieldPercent:
          args.defaultYieldPercent != null
            ? args.defaultYieldPercent.toString()
            : null,
        geometry: args.geometry,
        isActive: true,
      },
    });
  });
}

export async function listPatterns() {
  return prisma.pattern.findMany({
    where: { isActive: true },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
}

export async function patternOptions() {
  const patterns = await prisma.pattern.findMany({
    where: { isActive: true },
    select: {
      id: true,
      code: true,
      name: true,
      figureAreaM2: true,
      cutLengthMm: true,
      pieceCount: true,
      defaultYieldPercent: true,
      geometry: true,
    },
    orderBy: { createdAt: "desc" },
  });
  return patterns.map((p) => ({
    id: p.id,
    code: p.code,
    name: p.name,
    figureAreaM2: Number(p.figureAreaM2?.toString() ?? "0"),
    cutLengthMm: Number(p.cutLengthMm?.toString() ?? "0"),
    pieceCount: p.pieceCount,
    defaultYieldPercent: Number(p.defaultYieldPercent?.toString() ?? "0"),
    geometry: p.geometry,
  }));
}
