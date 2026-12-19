import { z } from "zod";
import { referenceDrawing, type ReferenceDrawing } from "./workflow";

export type HistorySide = "before" | "after";
export type DesignEvent = {
  action: string;
  metadata: unknown;
  before: unknown;
  after: unknown;
};
const origin = z.object({
  quoteId: z.string().nullable(),
  patternId: z.string().min(1),
  patternVersion: z.number().int().positive(),
});
const identity = z.object({
  id: z.string().min(1),
  version: z.number().int().positive(),
});
const shape = referenceDrawing.refine(
  (d) =>
    !!d.svg?.trim() ||
    (!!d.box &&
      d.parts.length > 0 &&
      d.parts.every((p) => p.paths.some((path) => path.trim()))),
);

// Only committed link changes can supply a drawing. A request never grants approval.
export function historyDrawing(
  event: DesignEvent,
  side: HistorySide,
  quoteId: string | null,
  catalog: ReferenceDrawing[] = [],
): ReferenceDrawing | null {
  const allowed =
    side === "before"
      ? ["replace", "unlink", "restore"]
      : ["approve", "replace", "restore"];
  if (!allowed.some((k) => event.action === "production.design." + k))
    return null;
  const meta = origin.safeParse(event.metadata);
  if (!meta.success || meta.data.quoteId !== quoteId) return null;
  const value = event[side];
  // Early approvals stored only the catalog ID and version. Never substitute a newer design.
  const ref = identity.safeParse(
    value ??
      (event.action === "production.design.approve" && side === "after"
        ? { id: meta.data.patternId, version: meta.data.patternVersion }
        : null),
  );
  if (!ref.success) return null;
  const { id, version } = ref.data;
  if (
    (side === "after" || event.action === "production.design.unlink") &&
    (id !== meta.data.patternId || version !== meta.data.patternVersion)
  )
    return null;
  const snapshot = shape.safeParse(value);
  if (snapshot.success) return snapshot.data;
  if (
    value &&
    typeof value === "object" &&
    ("parts" in value || "svg" in value)
  )
    return null;
  return catalog.find((d) => d.id === id && d.version === version) ?? null;
}
