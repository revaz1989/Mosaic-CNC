import { describe, it, expect } from "vitest";
import { costingRatesSchema } from "@/lib/costing/costing-input.schema";
import { DEFAULT_MACHINE_PROFILE } from "@/lib/costing/machine";
import {
  assemble,
  hasConflict,
  boardSchema,
  configSchema,
  reference,
  standard,
  groupNames,
  replaceStone,
  isChevron,
  type Config,
  type Catalog,
  type Design,
} from "./model";
import { scanDesign, finalize } from "./import";
import { calculate, presentation, snapshotInfo, type Price } from "./price";

const d = reference();
const catalog: Catalog = {
  vat: 0,
  machine: DEFAULT_MACHINE_PROFILE,
  rates: costingRatesSchema.parse({}),
  supplies: [],
  stones: ["Emperador", "Marquina", "Carrara"].map((name, i) => ({
    name,
    id: "s" + i,
    color: "",
    type: i === 1 ? "Granite" : "Marble",
    photo: null,
    stock: [
      { mm: 10, area: 4, cost: 100 + i * 15, photo: null, remnant: false },
    ],
  })),
};
const conf = standard(d, catalog);
it("prices two custom sheets once for the whole order without a catalog rate", () => {
  const cat = structuredClone(catalog);
  const stone = cat.stones.find((s) => s.id === conf.items[0].id)!;
  stone.stock = [];
  const sheet = {
    width: 302,
    height: 145,
    area: (302 * 145) / 1e6,
    rate: 100,
    credit: 0,
    gap: 1,
    rotate: true,
  };
  const c = {
    ...conf,
    byArea: false,
    target: 2,
    nesting: [{ id: stone.id, sheets: [sheet, sheet] }],
  };
  const p = valid(c, d, cat);
  expect(p.consumption.find((s) => s.id === stone.id)?.cost).toBe(8.76);
  expect(calculate(d, { ...c, target: 3 }, cat).valid).toBe(false);
});
it("recalculates official totals and validates applied layouts against inventory", () => {
  const cat = structuredClone(catalog);
  const stone = cat.stones.find((s) => s.id === conf.items[0].id)!;
  Object.assign(stone.stock[0], {
    width: 1000,
    height: 1000,
    code: "TEST",
    area: 1,
    cost: 100,
  });
  const sheet = {
    width: 1000,
    height: 1000,
    code: "TEST",
    area: 1,
    rate: 100,
    credit: 0.25,
    gap: 3,
    rotate: true,
  };
  const base = {
    ...conf,
    asSample: true,
    percent: 20,
    method: "markup" as const,
    minimum: 0,
    discount: 0,
  };
  const c = { ...base, nesting: [{ id: stone.id, sheets: [sheet] }] };
  const p = valid(c, d, cat),
    old = valid(base, d, cat);
  expect(p.consumption.find((s) => s.id === stone.id)?.cost).toBe(75);
  expect(p.material).toBeCloseTo(
    old.material - old.consumption.find((s) => s.id === stone.id)!.cost + 75,
    1,
  );
  expect(p.order.sale).toBeCloseTo(p.order.cost * 1.2, 1);
  expect(p.machine).toBe(old.machine);
  for (const patch of [
    { rate: 1 },
    { credit: 1 },
    { width: 1 },
    { area: 2 },
    { code: "missing" },
  ]) {
    expect(
      calculate(
        d,
        { ...c, nesting: [{ id: stone.id, sheets: [{ ...sheet, ...patch }] }] },
        cat,
      ).valid,
    ).toBe(false);
  }
});
function valid(
  c: Config = conf,
  design: Design = d,
  cat: Catalog = catalog,
): Price {
  const result = calculate(design, c, cat);
  if (!result.valid) throw Error(result.problems.join(","));
  return result;
}
function poly(name: string, coords: number[][]) {
  return [
    0,
    "LWPOLYLINE",
    8,
    name,
    90,
    coords.length,
    70,
    1,
    ...coords.flatMap(([x, y]) => [10, x, 20, y]),
  ];
}
function scan(rows: (number | string)[], header = true) {
  return scanDesign({
    kind: "dxf",
    filename: "test.dxf",
    unit: "auto",
    text: [
      ...(header
        ? [0, "SECTION", 2, "HEADER", 9, "$INSUNITS", 70, 4, 0, "ENDSEC"]
        : []),
      0,
      "SECTION",
      2,
      "ENTITIES",
      ...rows,
      0,
      "ENDSEC",
      0,
      "EOF",
    ].join("\n"),
  });
}
const square = (n: number, x = 0) =>
  poly("A", [
    [x, x],
    [x + n, x],
    [x + n, x + n],
    [x, x + n],
  ]);
const h = 300 / (4 * Math.sqrt(3));
const chevron = scan(
  ["A", "B", "C"].flatMap((l, i) => {
    const a = (i * 2 * Math.PI) / 3,
      s = Math.sin(a),
      c = Math.cos(a);
    return poly(
      "Stone_Cut::" + l,
      [
        [-150, 2 * h],
        [-75, 3 * h],
        [0, 2 * h],
        [75, 3 * h],
        [150, 2 * h],
        [0, 0],
      ].map(([x, y]) => [x * c - y * s, y * c + x * s]),
    );
  }),
);
const groups = groupNames(chevron),
  parts = assemble(chevron.pieces, groups);
describe("Design Studio", () => {
  it("01 three Chevron components on named Rhino layers", () => {
    expect(groups).toEqual(["A", "B", "C"]);
    expect(isChevron(parts)).toBe(true);
    expect(hasConflict(chevron, groups)).toBe(false);
    expect(chevron.unit).toBe("mm");
  });
  it("02 reference geometry, independent contours and repeat cell", () => {
    for (const p of parts) {
      expect(p.area * 1e6).toBeCloseTo(19485.57, 2);
      expect(p.cut).toBeCloseTo(692.82, 2);
      expect(p.area / d.coverage).toBeCloseTo(1 / 3, 8);
    }
    expect(d.coverage).toBeCloseTo(0.0584567, 7);
    expect(parts.reduce((n, p) => n + p.cut, 0)).toBeCloseTo(2078.46, 2);
    const [a, b, c, e] = d.repeat!;
    expect(Math.abs(a * e - b * c) / 1e6).toBeCloseTo(d.coverage, 10);
    expect(valid().quantity).toBe(18);
  });
  it("03 default catalog assignments", () =>
    expect(valid().details.map((p) => p.id)).toEqual(["s0", "s1", "s2"]));
  it("04 change C independently", () => {
    const next = replaceStone(conf, 2, "s1");
    expect(next.items.slice(0, 2)).toEqual(conf.items.slice(0, 2));
    expect(conf.items[2].id).toBe("s2");
    expect(valid(next).net).not.toBe(valid().net);
  });
  it("05 same stone pools purchases once", () => {
    const p = valid({
      ...conf,
      items: conf.items.map((a) => ({ ...a, id: "s0", minimum: 2 })),
    });
    expect(p.consumption).toHaveLength(1);
    expect(p.material).toBe(200);
  });
  it("06 three independent comparison options", () => {
    const b = boardSchema.parse({
      options: [conf, replaceStone(conf, 2, "s0"), replaceStone(conf, 2, "s1")],
      base: 0,
      locked: false,
    });
    expect(new Set(b.options.map((c) => valid(c).net)).size).toBe(3);
  });
  it("07 shared area respects each installed coverage and extra tiles", () => {
    const other = { ...d, id: "wide", coverage: 0.25 };
    expect(valid({ ...conf, design: other.id }, other).quantity).toBe(4);
    expect(
      valid({ ...conf, design: other.id, allowance: 10, extra: 2 }, other)
        .quantity,
    ).toBe(7);
  });
  it("08 independent yields, speed, pierce and abrasive", () => {
    const a = structuredClone(conf);
    Object.assign(a.items[1], {
      yield: 50,
      speed: 50,
      seconds: 0,
      garnet: 0.9,
    });
    const p = valid(a);
    expect(p.details[1].minutes).toBeCloseTo(parts[1].cut / 50);
    expect(p.details[1].gross).toBeCloseTo(2 * parts[1].area);
    expect(p.details[0].minutes).toBe(valid().details[0].minutes);
  });
  it("09 charges 50/30/20 areas without assuming equal quantities", () => {
    const design = {
      ...d,
      parts: d.parts.map((p, i) => ({ ...p, area: [0.5, 0.3, 0.2][i] })),
    };
    const p = valid(
      {
        ...conf,
        byArea: false,
        items: conf.items.map((a) => ({ ...a, yield: 100 })),
      },
      design,
    );
    expect(p.material).toBe(110.5);
  });
  it("10 one physical piece, two piercings", () => {
    const s = scan([...square(100), ...square(20, 40)]);
    expect(s.pieces).toHaveLength(1);
    expect(s.pieces[0].pierces).toBe(2);
  });
  it("11 hole subtracts area and adds cut length", () => {
    const s = scan([...square(100), ...square(20, 40)]);
    expect(s.pieces[0].area).toBeCloseTo(0.0096);
    expect(s.pieces[0].cut).toBe(480);
  });
  it("12 setup is charged only once per order, fixed expenses per scope", () => {
    const p = valid({
      ...conf,
      setup: 60,
      fixed: 30,
      costs: [
        { supply: "", name: "Mesh", rate: 1, unit: "piece", quantity: 1 },
      ],
    });
    expect(p.setup).toBe(catalog.rates.laborRate);
    expect(p.overhead).toBe(30 + 18 * catalog.rates.overheadPerTile);
    expect(p.consumables).toBe(54);
  });
  it("13 standalone sample and bulk differ", () => {
    const bulk = valid({ ...conf, sample: 30 });
    expect(bulk.sample.sale).toBeGreaterThan(bulk.tile.sale);
    expect(valid({ ...conf, sample: 30, asSample: true }).order).toEqual(
      bulk.sample,
    );
  });
  it("14 installed coverage has no impact on raw cost for equal quantities", () => {
    const a = valid({ ...conf, byArea: false }),
      b = valid({ ...conf, byArea: false }, { ...d, coverage: 0.07 });
    expect(a.material).toBe(b.material);
    expect(b.square.sale).toBeCloseTo(b.net / 0.07, 2);
  });
  it("15 snapshots remain unchanged after catalog changes", () => {
    const p = valid(),
      copy = structuredClone(catalog);
    copy.stones[0].stock[0].cost += 100;
    expect(valid(conf, d, copy).net).not.toEqual(p.net);
    expect(p.details[0].cost).toBe(100);
    expect(snapshotInfo({})).toBeNull();
  });
  it("16 markup, margin, discount, and tax at the commercial boundary", () => {
    const a = valid({ ...conf, method: "margin", percent: 20 });
    const b = valid({ ...conf, method: "markup", percent: 25 });
    expect(a.net).toEqual(b.net);
    expect(a.margin).toBeCloseTo(20, 1);
    const c = valid({ ...conf, discount: 10 }, d, { ...catalog, vat: 18 });
    expect(c.order.sale).toBeCloseTo(c.net * 1.18, 2);
    expect(
      configSchema.safeParse({ ...conf, method: "margin", percent: 100 })
        .success,
    ).toBe(false);
  });
  it("17 public projection uses an explicit allow list", () => {
    const str = JSON.stringify(presentation(d, conf, valid()));
    expect(str).not.toMatch(
      /"(?:cost|margin|yield|garnet|discount|speed|markup|stock|profit|setup|machine|items|userId|minimum|available|rate)"/i,
    );
  });
  it("18 legacy records require verification before using prices", () => {
    expect(
      calculate({ ...d, legacy: true }, { ...conf, reviewed: false }, catalog)
        .valid,
    ).toBe(false);
    expect(
      valid({ ...conf, reviewed: true }, { ...d, legacy: true }).valid,
    ).toBe(true);
  });
  it("19 no prices, units, zero yield and invalid shapes cannot confirm", () => {
    const bad = structuredClone(conf);
    bad.items[1].yield = 0;
    expect(calculate(d, bad, catalog).valid).toBe(false);
    expect(calculate(d, conf, { ...catalog, stones: [] }).valid).toBe(false);
    const s = scan(square(100), false);
    expect(s.issues).toContain("units");
    expect(() =>
      finalize(s, {
        groups: ["A"],
        name: "Test",
        category: "A",
        description: "",
        coverage: 0.01,
        grout: 0,
        thicknesses: [10],
        checked: true,
        corrections: [],
      }),
    ).toThrow();
    expect(
      scan(
        poly("A", [
          [0, 0],
          [10, 10],
          [0, 10],
          [10, 0],
        ]),
      ).issues,
    ).toContain("self");
  });
  it("blocks overlapping pieces unless one is excluded", () => {
    const s = scan([...square(10), ...square(10, 4)]);
    expect(hasConflict(s, ["A", "B"])).toBe(true);
    expect(hasConflict(s, ["A", ""])).toBe(false);
  });
  it("prefers the confirmed thickness over unknown stock", () => {
    const cat = structuredClone(catalog);
    cat.stones[0].stock.push({ ...cat.stones[0].stock[0], mm: 0, cost: 1000 });
    expect(valid(conf, d, cat).order).toEqual(valid().order);
  });
  it("21 variant is an independent configuration without paths", () => {
    const copy = configSchema.parse(conf);
    copy.items[0].id = "s2";
    expect(conf.items[0].id).toBe("s0");
    expect(JSON.stringify(copy)).not.toContain("paths");
  });
  it("22 material-only changes preserve geometry and avoid parsing", () => {
    const before = d.parts;
    const timings: number[] = [];
    for (let i = 0; i < 100; i++) {
      const start = performance.now();
      valid(replaceStone(conf, 1, "s" + (i % 3)));
      timings.push(performance.now() - start);
    }
    expect(d.parts).toBe(before);
    console.info("Studio pricing p95 ms", timings.sort((a, b) => a - b)[94]);
  });
  it("joins unordered LINEs and excludes duplicate/reference contours", () => {
    const s = scan(
      [
        [0, 0, 100, 0],
        [100, 100, 0, 100],
        [100, 0, 100, 100],
        [0, 0, 0, 100],
      ].flatMap(([x, y, a, b]) => [
        0,
        "LINE",
        8,
        "A",
        10,
        x,
        20,
        y,
        11,
        a,
        21,
        b,
      ]),
    );
    expect(s.pieces).toHaveLength(1);
    expect(s.pieces[0].area).toBeCloseTo(0.01);
    const dup = scan([
      ...square(100),
      ...square(100),
      ...poly("JIG", [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ]),
    ]);
    expect(groupNames(dup).filter(Boolean)).toHaveLength(1);
  });
});

it("prices a non-default thickness only if available for selected stones", () => {
  const cat = structuredClone(catalog);
  const c = { ...conf, mm: 5 };
  expect(calculate(d, c, cat).valid).toBe(false);
  for (const stone of cat.stones)
    stone.stock.push({ ...stone.stock[0], mm: 5, cost: 75 });
  const p = valid(c, d, cat);
  expect(p.consumption.every((x) => x.rate === 75)).toBe(true);
});
