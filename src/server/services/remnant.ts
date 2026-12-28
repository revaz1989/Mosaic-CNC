import { gunzipSync } from "node:zlib";
import { z } from "zod";
import type { CncFile } from "@/lib/production/workflow";
import { areaOf } from "@/lib/studio/lattice";
import type { Point } from "@/lib/studio/model";
import { ConflictError } from "@/lib/errors";
export const latestAreaChange = {
  where: {
    OR: [
      { areaChangeM2: { not: 0 } },
      { metadata: { path: ["outlineConfirmed"], equals: true } },
    ],
  },
  orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
  take: 1,
  select: { id: true, metadata: true },
};
const geometry = z.object({
  width: z.number(),
  height: z.number(),
  area: z.number(),
  holes: z.array(z.array(z.tuple([z.number(), z.number()])).min(3)),
});
type Physical = {
  widthMm: unknown;
  heightMm: unknown;
  remainingUsableAreaM2: unknown;
  movements?: { id: string; metadata: unknown }[];
};
export function remnant(s: Physical) {
  const last = s.movements?.[0];
  const parsed = geometry.safeParse(
    (last?.metadata as { remnant?: unknown } | null)?.remnant,
  );
  if (!last || !parsed.success) return;
  const { width, height, holes, area } = parsed.data;
  if (
    width !== Number(s.widthMm) ||
    height !== Number(s.heightMm) ||
    area !== Number(s.remainingUsableAreaM2)
  )
    return;
  return { geometryId: last.id, holes };
}
// Read only the closed polylines emitted by our own server-side DXF writer.
export function confirmedRemnant(s: Physical, file: CncFile, left: number) {
  const width = Number(s.widthMm),
    height = Number(s.heightMm);
  const before = remnant(s);
  if (
    !before &&
    Number(s.remainingUsableAreaM2) + 0.00005 < (width * height) / 1e6
  )
    throw new ConflictError();
  const text = gunzipSync(Buffer.from(file.gzip, "base64")).toString("utf8");
  const cuts = text
    .split("LWPOLYLINE\r\n")
    .slice(1)
    .map((chunk) => {
      const tokens = chunk.trim().split("\r\n");
      const points: Point[] = [];
      for (let i = 0; i < tokens.length; i += 2)
        if (tokens[i] === "10" && tokens[i + 2] === "20")
          points.push([Number(tokens[i + 1]), height - Number(tokens[i + 3])]);
      if (
        points.length < 3 ||
        points.some(
          ([x, y]) =>
            !Number.isFinite(x + y) ||
            x < -0.00001 ||
            y < -0.00001 ||
            x > width + 0.00001 ||
            y > height + 0.00001,
        )
      )
        throw new ConflictError();
      return points;
    });
  if (
    cuts.length !== file.pieces ||
    width !== file.width ||
    height !== file.height
  )
    throw new ConflictError();
  const holes = [...(before?.holes ?? []), ...cuts];
  const removed = holes.reduce((a, p) => a + areaOf(p), 0) / 1e6;
  if (left > (width * height) / 1e6 - removed + 0.00005)
    throw new ConflictError();
  return { width, height, area: left, holes };
}
