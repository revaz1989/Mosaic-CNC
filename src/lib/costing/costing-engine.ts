import { Decimal, money } from "@/lib/decimal";
import type { CostingInput } from "./costing-input.schema";

export interface CostingBreakdown {
  areaM2: string;
  cutMinutes: string;
  materialCost: string;
  garnetCost: string;
  electricityCost: string;
  waterCost: string;
  wearCost: string;
  cuttingCost: string;
  labourCost: string;
  consumablesCost: string;
  overheadCost: string;
  productionCost: string;
  marginPercent: string;
  marginAmount: string;
  quotedPrice: string;
  pricePerM2: string;
  currency: string;
  /** i18n warning keys (e.g. "costing.warnShareSum"). */
  warnings: string[];
}

/**
 * Cost-plus costing for a waterjet stone-mosaic tile.
 *
 *   material   = Σ (figureArea × share / yield) × pricePerM²        (charges slab consumed)
 *   cutting    = (cutTime + pierceTime) × (garnet + electricity + water + wear)
 *   labour     = pieces × assemblyMin / 60 × labourRate
 *   production = material + cutting + labour + overhead
 *   price      = production × (1 + margin%)
 *
 * All arithmetic uses decimal.js. Pure function — safe on client and server.
 */
export function computeCosting(input: CostingInput): CostingBreakdown {
  const { design, materials, rates } = input;
  const warnings: string[] = [];

  const areaM2 = new Decimal(design.figureAreaM2);
  const yieldPercent = new Decimal(design.yieldPercent);
  const yieldFraction = yieldPercent.lessThanOrEqualTo(0)
    ? new Decimal(1)
    : yieldPercent.div(100);

  // --- Material (charged on slab consumed = figureArea / yield) ---
  const shareTotal = materials.reduce(
    (sum, m) => sum.add(m.sharePercent),
    new Decimal(0),
  );
  let materialCost = new Decimal(0);
  if (materials.length > 0 && shareTotal.greaterThan(0)) {
    for (const m of materials) {
      const fraction = new Decimal(m.sharePercent).div(shareTotal);
      const materialArea = areaM2.mul(fraction);
      const consumed = materialArea.div(m.yieldPercent ? new Decimal(m.yieldPercent).div(100) : yieldFraction);
      materialCost = materialCost.add(consumed.mul(m.costPerM2));
    }
    if (shareTotal.minus(100).abs().greaterThan(new Decimal("0.5"))) {
      warnings.push("costing.warnShareSum");
    }
  } else if (areaM2.greaterThan(0)) {
    warnings.push("costing.warnNoMaterials");
  }

  // --- Cutting consumables (time-driven: cut + pierce) ---
  const cutSpeed = new Decimal(design.cutSpeed ?? rates.cutSpeed);
  const cutMinutes = cutSpeed.greaterThan(0)
    ? new Decimal(design.cutLengthMm).div(cutSpeed)
    : new Decimal(0);
  const pierceMinutes = new Decimal(design.pierceCount ?? design.pieceCount)
    .mul(design.pierceSeconds ?? rates.pierceSeconds)
    .div(60);
  const consumableMinutes = cutMinutes.add(pierceMinutes);

  const garnetCost = consumableMinutes.mul(rates.garnetRate).mul(rates.garnetPrice);
  const electricityCost = consumableMinutes
    .mul(new Decimal(rates.machinePower).div(60))
    .mul(rates.elecPrice);
  const waterCost = consumableMinutes.mul(rates.waterCost);
  const wearCost = consumableMinutes.mul(rates.wearCost);
  const cuttingCost = garnetCost.add(electricityCost).add(waterCost).add(wearCost);

  // --- Labour (assembly time by piece count) ---
  // NOTE: machine setup (design.setupMinutes) is a once-per-JOB cost (load sheet
  // + set origin), so it is deliberately NOT added here. This quotedPrice is a
  // PER-TILE price that callers multiply by tile quantity (e.g. the project
  // total = price × tileQuantity); folding a per-batch setup into it would bill
  // setup once per tile. setupMinutes is reserved for a future per-order line.
  const labourMinutes = new Decimal(design.pieceCount).mul(
    rates.assemblyMinPerPiece,
  );
  const labourCost = labourMinutes.div(60).mul(rates.laborRate);

  // --- Consumables (glue, mesh, abrasive, etc.: unit cost × quantity per tile) ---
  const consumables = input.consumables ?? [];
  let consumablesCost = new Decimal(0);
  for (const c of consumables) {
    consumablesCost = consumablesCost.add(new Decimal(c.unitCost).mul(c.quantity));
  }

  // --- Overhead + margin ---
  const overheadCost = new Decimal(rates.overheadPerTile);
  const productionCost = materialCost
    .add(cuttingCost)
    .add(labourCost)
    .add(consumablesCost)
    .add(overheadCost);
  const marginPercent = new Decimal(rates.marginPercent);
  const marginAmount = productionCost.mul(marginPercent.div(100));
  const quotedPrice = productionCost.add(marginAmount);
  const coverage = new Decimal(design.coverageM2 ?? areaM2);
  const pricePerM2 = coverage.greaterThan(0)
    ? quotedPrice.div(coverage)
    : new Decimal(0);

  if (areaM2.lessThanOrEqualTo(0)) warnings.push("costing.warnNoArea");
  if (new Decimal(design.pieceCount).lessThanOrEqualTo(0)) {
    warnings.push("costing.warnNoPieces");
  }

  return {
    areaM2: areaM2.toDecimalPlaces(4).toString(),
    cutMinutes: consumableMinutes.toDecimalPlaces(2).toString(),
    materialCost: money(materialCost).toString(),
    garnetCost: money(garnetCost).toString(),
    electricityCost: money(electricityCost).toString(),
    waterCost: money(waterCost).toString(),
    wearCost: money(wearCost).toString(),
    cuttingCost: money(cuttingCost).toString(),
    labourCost: money(labourCost).toString(),
    consumablesCost: money(consumablesCost).toString(),
    overheadCost: money(overheadCost).toString(),
    productionCost: money(productionCost).toString(),
    marginPercent: marginPercent.toString(),
    marginAmount: money(marginAmount).toString(),
    quotedPrice: money(quotedPrice).toString(),
    pricePerM2: money(pricePerM2).toString(),
    currency: rates.currency,
    warnings,
  };
}
