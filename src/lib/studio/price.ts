import { nest } from "./nesting";
import { replay, unitCopies } from "./placement";
import { Decimal as D, money } from "@/lib/decimal";
import { checkFeasibility, resolveCutRate } from "@/lib/costing/machine";
import {
  configSchema,
  thicknessOptions,
  type Design,
  type Catalog,
  type Config,
  type Stone,
} from "./model";

const sum = (values: D[]) => values.reduce((s, v) => s.add(v), new D(0));
const round = (v: D) => money(v).toNumber();
export function stoneInfo(
  stone: Stone | undefined,
  mm: number,
  remnant = true,
) {
  const stock =
    stone?.stock.filter(
      (s) => (s.mm === mm || s.mm === 0) && (remnant || !s.remnant),
    ) ?? [];
  const exact = stock.filter((s) => s.mm === mm && s.cost > 0);
  const priced = exact.length ? exact : stock.filter((s) => s.cost > 0);
  const cost = priced.length
    ? sum(priced.map((s) => new D(s.cost))).div(priced.length)
    : new D(
        stone?.profiles?.find((p) => p.mm === mm && p.kind === "standard")
          ?.price ?? 0,
      );
  return {
    cost,
    available: stock
      .filter((s) => !exact.length || s.mm === mm)
      .reduce((a, b) => a + b.area, 0),
    photo: stock.find((s) => s.photo)?.photo ?? stone?.photo ?? null,
  };
}
export function orderQuantity(o: Config, coverage: D) {
  const requested = o.asSample
    ? coverage
    : o.byArea
      ? new D(o.target)
      : coverage.mul(o.target);
  const qty = o.asSample
    ? new D(1)
    : o.byArea
      ? requested
          .mul(new D(100).add(o.allowance))
          .div(100)
          .div(coverage)
          .toSignificantDigits(15)
          .ceil()
          .add(o.extra)
      : new D(o.target);
  return { qty, requested };
}

function layoutCosts(d: Design, o: Config, cat: Catalog, qty: number) {
  const costs = new Map<string, { area: D; cost: D }>();
  const used = new Set<string>();
  for (const entry of o.nesting ?? []) {
    const stone = cat.stones.find((s) => s.id === entry.id);
    const parts = d.parts.filter((_, i) => o.items[i].id === entry.id);
    if (
      !stone ||
      costs.has(entry.id) ||
      !parts.length ||
      parts.some((p) => !p.count || p.paths.length !== p.count)
    )
      throw Error("layout");
    const allow = o.items.every((a) => a.id !== entry.id || a.remnant);
    let paths = parts.flatMap((p) => p.paths);
    if (entry.unit) paths = unitCopies(entry.unit, paths);
    let area = new D(0),
      cost = new D(0),
      copies = qty;
    for (const sheet of entry.sheets) {
      const { width, height, code, gap, rotate, credit, rate } = sheet;
      const holes = code
        ? stone.stock.find((s) => s.code === code)?.holes
        : undefined;
      if (!code && sheet.geometryId) throw Error("geometry");
      if (code) {
        const stock = stone.stock.find((s) => s.code === code);
        if (
          !stock ||
          used.has(code) ||
          (sheet.slabId && sheet.slabId !== stock.slabId) ||
          stock.geometryId !== sheet.geometryId ||
          (holes && (stock.width !== width || stock.height !== height)) ||
          stock.mm !== o.mm ||
          (!allow && stock.remnant) ||
          stock.area !== sheet.area ||
          stock.cost !== rate ||
          !stock.width ||
          !stock.height ||
          width > stock.width ||
          height > stock.height
        )
          throw Error("stock");
        used.add(code);
      } else if ((width * height) / 1e6 !== sheet.area) throw Error("area");
      if (!holes && (width * height) / 1e6 > sheet.area + 0.00005)
        throw Error("size");
      const plan = replay(
        nest(paths, copies, o.scale, width, height, gap, rotate, holes),
        sheet,
      );
      if (
        !plan.placed.length ||
        plan.net > sheet.area + 0.00005 ||
        credit > Math.max(0, sheet.area - plan.net) ||
        credit >= sheet.area
      )
        throw Error("credit");
      const charged = new D(sheet.area).minus(credit);
      area = area.add(charged);
      cost = cost.add(charged.mul(rate));
      paths = plan.remaining;
      copies = 1;
    }
    if (paths.length) throw Error("incomplete");
    costs.set(entry.id, { area, cost: money(cost) });
  }
  return costs;
}
export function calculate(d: Design, raw: Config, cat: Catalog) {
  const parsed = configSchema.safeParse(raw);
  if (
    !parsed.success ||
    raw.design !== d.id ||
    raw.version !== d.version ||
    raw.items.length !== d.parts.length ||
    !d.parts.length
  )
    return { valid: false as const, problems: ["input"] };
  const o = parsed.data;
  const problems = new Set<string>(),
    warnings = new Set<string>();
  const rates = cat.rates;
  const scale = new D(o.scale),
    coverage = scale.pow(2).mul(d.coverage);
  if (
    !coverage.isPositive() ||
    coverage.isZero() ||
    !thicknessOptions(d, o, cat).includes(o.mm)
  )
    return { valid: false as const, problems: ["dimensions"] };
  const { qty, requested } = orderQuantity(o, coverage);
  if (!qty.isInt() || qty.lt(1) || qty.gt(10000000)) problems.add("quantity");
  if (d.legacy && (!o.reviewed || !d.width || !d.height))
    problems.add("legacy");
  const feasibility = checkFeasibility(cat.machine, {
    widthMm: d.width * o.scale,
    heightMm: d.height * o.scale,
    thicknessMm: o.mm,
  });
  if (!feasibility.ok) problems.add("bed");
  if (feasibility.issues.length) warnings.add("machine");
  if (
    rates.laborRate <= 0 ||
    rates.assemblyMinPerPiece <= 0 ||
    rates.garnetPrice <= 0 ||
    rates.garnetRate <= 0 ||
    rates.machinePower <= 0 ||
    rates.elecPrice <= 0
  )
    problems.add("rates");
  let layouts: ReturnType<typeof layoutCosts>;
  try {
    layouts = layoutCosts(d, o, cat, qty.toNumber());
  } catch {
    return { valid: false as const, problems: ["layout"] };
  }
  const netArea = sum(d.parts.map((p) => new D(p.area))).mul(scale.pow(2));
  const parts = d.parts.map((p, i) => {
    const a = o.items[i],
      stone = cat.stones.find((s) => s.id === a.id);
    if (
      !stone?.stock.some((l) => l.mm === o.mm && l.cost > 0) &&
      stone?.stock.some((l) => l.mm === 0 && l.cost > 0)
    )
      warnings.add("thickness");
    const { cost, available, photo } = stoneInfo(stone, o.mm, a.remnant);
    if (!stone || (cost.lte(0) && !layouts.has(a.id))) problems.add("price");
    const cut = a.cut ?? p.cut * o.scale,
      pierces = a.pierces ?? p.pierces;
    if (
      !(
        p.area > 0 &&
        Number.isInteger(p.count) &&
        p.count > 0 &&
        cut > 0 &&
        pierces >= p.count
      )
    )
      problems.add("geometry");
    const rate = resolveCutRate(cat.machine, stone?.type ?? null, o.mm);
    const recipe = stone?.profiles?.find(
      (r) => r.mm === o.mm && r.kind === a.profile,
    );
    if (a.profile !== "standard" && !recipe && !a.speed) problems.add("rates");
    const speed = a.speed ?? recipe?.speed ?? rate.feedRateMmMin;
    const seconds = a.seconds ?? recipe?.seconds ?? rate.pierceSeconds;
    const abrasive = a.garnet ?? recipe?.garnet ?? rates.garnetRate;
    if (speed <= 0 || abrasive <= 0 || seconds < 0) problems.add("rates");
    if (rate.source === "fallback" && !a.speed && !recipe)
      warnings.add("fallback");
    const area = new D(p.area).mul(scale.pow(2));
    const gross = area.mul(100).div(a.yield);
    const minutes = new D(cut)
      .div(speed || 1)
      .plus(new D(pierces).mul(seconds).div(60));
    const machine = minutes.mul(
      new D(abrasive)
        .mul(rates.garnetPrice)
        .add(new D(rates.elecPrice).mul(rates.machinePower).div(60))
        .add(rates.waterCost)
        .add(rates.wearCost),
    );
    return {
      key: p.key,
      id: a.id,
      name: stone?.name ?? "",
      photo,
      color: stone?.color ?? "",
      speed,
      seconds,
      abrasive,
      cut,
      pierces,
      area: area.toNumber(),
      gross,
      minutes,
      machine,
      cost,
      available,
      count: p.count,
      minimum: a.minimum,
      remnant: a.remnant,
    };
  });
  if (problems.size) return { valid: false as const, problems: [...problems] };
  const groups = new Map<
    string,
    {
      id: string;
      name: string;
      gross: D;
      cost: D;
      minimum: number;
      available: number;
    }
  >();
  for (const p of parts) {
    const group = groups.get(p.id) ?? {
      id: p.id,
      name: p.name,
      gross: new D(0),
      cost: p.cost,
      minimum: 0,
      available: p.available,
    };
    group.minimum = Math.max(group.minimum, p.minimum);
    group.gross = group.gross.plus(p.gross);
    if (!p.remnant) {
      group.available = p.available;
      group.cost = p.cost;
    }
    groups.set(p.id, group);
  }
  const stones = [...groups.values()];
  const pieces = d.parts.reduce((s, p) => s + p.count, 0);
  const assembly = new D(pieces).mul(rates.assemblyMinPerPiece);
  const minutes = sum(parts.map((p) => p.minutes));
  const cutting = sum(parts.map((p) => p.machine));
  const setup = new D(o.setup).mul(rates.laborRate).div(60);
  const priceFactor =
    o.method === "markup"
      ? new D(1).add(new D(o.percent).div(100))
      : new D(100).div(new D(100).minus(o.percent));
  const extras = o.costs.map((e) => {
    const supply = cat.supplies.find((s) => s.id === e.supply);
    if (e.supply && (!supply || Number(supply.unitCost) <= 0))
      problems.add("supply");
    return {
      ...e,
      name: supply?.name ?? e.name,
      rate: Number(supply?.unitCost ?? e.rate),
    };
  });
  function batch(n: D, sample: boolean, order = false) {
    const material = sum(
      stones.map((g) => {
        const plan = layouts.get(g.id);
        return plan
          ? order
            ? plan.cost
            : plan.cost.div(qty)
          : D.max(g.gross.mul(n), g.minimum).mul(g.cost);
      }),
    );
    const overhead = n
      .mul(rates.overheadPerTile)
      .add(o.fixed)
      .add(sample ? o.sample : 0);
    const labour = assembly.mul(n).mul(rates.laborRate).div(60).add(setup);
    const machine = n.mul(cutting);
    const units = {
      order: new D(1),
      piece: n.mul(pieces),
      tile: n,
      area: coverage.mul(n),
      minute: minutes.mul(n),
      material: new D(stones.length),
    };
    const consumables = sum(
      extras.map((e) => units[e.unit].mul(e.rate).mul(e.quantity)),
    );
    const cost = material
      .add(overhead)
      .add(labour)
      .add(machine)
      .add(consumables);
    const list = D.max(cost.mul(priceFactor), o.minimum);
    const net = money(list.mul(new D(100).sub(o.discount)).div(100));
    const tax = money(net.mul(cat.vat).div(100));
    return {
      cost,
      net,
      tax,
      final: net.add(tax),
      list,
      material,
      overhead,
      labour,
      machine,
      consumables,
    };
  }
  const b = batch(qty, !!o.asSample, true),
    sample = batch(new D(1), true);
  const actual = coverage.mul(qty);
  if (
    b.cost.lte(0) ||
    b.net.lte(0) ||
    b.final.gte(1e10) ||
    b.cost.gte(1e10) ||
    !b.final.isFinite() ||
    b.net.div(b.cost).gte(11)
  )
    problems.add("range");
  if (b.net.lt(money(b.cost))) problems.add("loss");
  if (problems.size) return { valid: false as const, problems: [...problems] };
  const consumption = stones.map((g) => {
    const layout = layouts.get(g.id);
    const required = layout?.area ?? D.max(g.minimum, g.gross.mul(qty));
    if (required.gt(g.available)) warnings.add("stock");
    return {
      id: g.id,
      name: g.name,
      required: required.toNumber(),
      available: g.available,
      rate: layout ? layout.cost.div(required).toNumber() : g.cost.toNumber(),
      cost: layout ? layout.cost.toNumber() : round(required.mul(g.cost)),
    };
  });
  const profit = b.net.sub(money(b.cost));
  const pair = (cost: D, sale: D, by: D = new D(1)) => ({
    cost: round(cost.div(by)),
    sale: round(sale.div(by)),
  });
  return {
    valid: true as const,
    problems: [] as string[],
    warnings: [...warnings],
    quantity: qty.toNumber(),
    coverage: coverage.toNumber(),
    actual: actual.toNumber(),
    requested: requested.toNumber(),
    surplus: actual.sub(requested).toNumber(),
    netStone: netArea.mul(qty).toNumber(),
    pieces,
    consumption,
    extras,
    details: parts.map((p) => ({
      ...p,
      cost: p.cost.toNumber(),
      gross: p.gross.toNumber(),
      machine: round(p.machine),
      minutes: p.minutes.toNumber(),
    })),
    sample: pair(sample.cost, sample.final),
    tile: pair(b.cost, b.final, qty),
    square: pair(b.cost, b.final, actual),
    order: pair(b.cost, b.final),
    material: round(b.material),
    machine: round(b.machine),
    labour: round(b.labour),
    overhead: round(b.overhead),
    consumables: round(b.consumables),
    setup: round(setup),
    machineMinutes: minutes.mul(qty).toNumber(),
    assemblyMinutes: assembly.mul(qty).toNumber(),
    net: round(b.net),
    vat: round(b.tax),
    list: round(b.list),
    discount: round(b.list.minus(b.net)),
    profit: round(profit),
    markup: round(profit.mul(100).div(b.cost)),
    margin: round(profit.mul(100).div(b.net)),
    currency: rates.currency,
  };
}
export type Result = ReturnType<typeof calculate>;
export type Price = Extract<Result, { valid: true }>;
export function presentation(d: Design, c: Config, p: Price) {
  return {
    title: c.title,
    code: d.code,
    name: d.name,
    width: d.width * c.scale,
    height: d.height * c.scale,
    mm: c.mm,
    box: d.box,
    repeat: d.repeat,
    grout: d.grout,
    installed: c.installed,
    labels: c.labels,
    gap: c.gap,
    dimensions: c.dimensions,
    parts: d.parts.map((part, i) => ({
      key: part.key,
      paths: part.paths,
      center: part.center,
      name: p.details[i].name,
      color: p.details[i].color,
      photo: p.details[i].photo,
      rotation: c.items[i].rotation,
      zoom: c.items[i].zoom,
    })),
    quantity: p.quantity,
    requested: p.requested,
    actual: p.actual,
    tile: p.tile.sale,
    square: p.square.sale,
    total: p.order.sale,
    currency: p.currency,
  };
}
export type PublicOption = ReturnType<typeof presentation>;
// Acceptance must honour the price and inputs approved on the original quote.
// Compare against its server-calculated total, even after catalog rates change.
export function matchesStudioQuote(q: {
  calculationInput: unknown;
  calculationOutput: unknown;
  currency: string;
  quotedPrice: { toString(): string };
  productionCost: { toString(): string };
}) {
  const info = snapshotInfo(q.calculationInput);
  if (!info)
    return !(q.calculationInput as { studio?: unknown } | null)?.studio;
  const output = q.calculationOutput as Price | null;
  return (
    output?.valid === true &&
    !!output.order &&
    output.quantity === info.quantity &&
    output.currency === q.currency &&
    output.net === Number(q.quotedPrice) &&
    output.order.cost === Number(q.productionCost) &&
    new D(output.net).add(output.vat).eq(output.order.sale) &&
    money(new D(output.net).mul(info.vat).div(100)).eq(output.vat)
  );
}
export function snapshotInfo(value: unknown) {
  const v = value as {
    studio?: {
      quantity: number;
      vat: number;
      config: Config;
      patternId?: string;
      materials: string[];
      actual: number;
      version: number;
    };
  } | null;
  return v?.studio && v.studio.quantity > 0 ? v.studio : null;
}
