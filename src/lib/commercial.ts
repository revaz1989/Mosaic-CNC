import { Decimal, money } from "@/lib/decimal";
import { snapshotInfo, type Price } from "@/lib/studio/price";
import type { Design } from "@/lib/studio/model";

type QuoteAmounts = {
  quotedPrice: { toString(): string };
  calculationOutput: unknown;
};
export function payable(q: QuoteAmounts) {
  const output = q.calculationOutput as Price | null;
  const net = Number(q.quotedPrice);
  const vat =
    output?.valid === true && Number.isFinite(output.vat) ? output.vat : 0;
  return { net, vat, total: money(new Decimal(net).add(vat)).toNumber() };
}

// This projection is shared with the customer portal. Never serialize raw quote JSON.
export function publicDesign(input: unknown, output: unknown) {
  const studio = snapshotInfo(input);
  const design = (input as { design?: Design } | null)?.design;
  const result = output as Price | null;
  if (!studio || !design || !result?.valid) return null;
  const c = studio.config;
  return {
    name: design.name,
    mm: c.mm,
    quantity: studio.quantity,
    width: design.width * c.scale,
    height: design.height * c.scale,
    actual: studio.actual,
    tile: result.tile.sale,
    square: result.square.sale,
    box: design.box,
    parts: design.parts.map((p, i) => ({
      key: p.key,
      paths: p.paths,
      name: studio.materials[i],
      color: result.details[i]?.color ?? "",
    })),
  };
}
