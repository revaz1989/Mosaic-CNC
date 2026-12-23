import { remnant } from "./remnant";
import { gzipSync } from "node:zlib";
import type { CncFile } from "@/lib/production/workflow";
import { drawing, nest } from "@/lib/studio/nesting";
import { replay, unitCopies } from "@/lib/studio/placement";
import type { Config, Design } from "@/lib/studio/model";
import { ConflictError } from "@/lib/errors";

export function approvedFiles(
  quoteId: string,
  design: Design,
  c: Config,
  quantity: number,
  materials: string[],
  stock: (Parameters<typeof remnant>[0] & { slabCode: string })[] = [],
) {
  const files: CncFile[] = [];
  for (const entry of c.nesting ?? []) {
    const parts = design.parts.filter((_, i) => c.items[i]?.id === entry.id);
    let paths = parts.flatMap((p) => p.paths);
    if (entry.unit) paths = unitCopies(entry.unit, paths);
    let copies = quantity;
    for (const s of entry.sheets) {
      const slab = stock.find((row) => row.slabCode === s.code);
      const shape = slab && remnant(slab);
      if (shape?.geometryId !== s.geometryId) throw new ConflictError();
      const plan = replay(
        nest(
          paths,
          copies,
          c.scale,
          s.width,
          s.height,
          s.gap,
          s.rotate,
          shape?.holes,
        ),
        s,
      );
      if (!plan.placed.length) throw new ConflictError();
      files.push({
        quoteId,
        materialId: entry.id,
        name:
          materials[c.items.findIndex((a) => a.id === entry.id)] ?? entry.id,
        ...(s.slabId ? { slabId: s.slabId } : {}),
        legacy: !s.moves,
        code: s.code ?? null,
        width: s.width,
        height: s.height,
        mm: c.mm,
        pieces: plan.placed.length,
        area: s.area,
        gzip: gzipSync(drawing(plan)).toString("base64"),
      });
      paths = plan.remaining;
      copies = 1;
    }
    if (paths.length) throw new ConflictError();
  }
  return files;
}

export function canDownload(
  role: string,
  quoteId: string | null,
  pending: string | null,
  status: string,
  archived: boolean,
  files: CncFile[],
) {
  return (
    (role === "ADMIN" || role === "OPERATOR") &&
    !!quoteId &&
    !pending &&
    !archived &&
    status !== "CANCELLED" &&
    !!files.length &&
    files.every((f) => !!f.code && f.quoteId === quoteId)
  );
}
