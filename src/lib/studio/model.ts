import { z } from "zod";
import type { CostingRates } from "@/lib/costing/costing-input.schema";
import type { MachineProfile } from "@/lib/costing/machine";

export type Point = [number, number];
export type Piece = {
  layer: string;
  d: string;
  area: number;
  cut: number;
  pierces: number;
  box: [number, number, number, number];
  issues: string[];
  excluded: boolean;
};
export type Scan = {
  pieces: Piece[];
  issues: string[];
  unit: string;
  conflicts?: [number, number][];
};
export function hasConflict(scan: Scan, groups: string[]) {
  return (
    scan.conflicts?.some(([a, b]) => groups[a]?.trim() && groups[b]?.trim()) ??
    false
  );
}
export type Component = {
  key: string;
  layer: string;
  count: number;
  area: number;
  cut: number;
  pierces: number;
  paths: string[];
  center: Point;
  box: [number, number, number, number];
  material?: string;
};
export type Shape = {
  name: string;
  category: string;
  description: string;
  width: number;
  height: number;
  coverage: number;
  grout: number;
  thicknesses: number[];
  repeat?: [number, number, number, number];
  parts: Component[];
  box: [number, number, number, number];
  legacy?: boolean;
  legacyImage?: string;
  defaultYield?: number;
};
export type Design = Shape & {
  id: string;
  code: string;
  version: number;
  filename?: string;
};
export type Stone = {
  id: string;
  name: string;
  type: string;
  color: string;
  photo: string | null;
  profiles?: Recipe[];
  stock: {
    geometryId?: string;
    holes?: Point[][];
    slabId?: string;
    code?: string;
    width?: number;
    height?: number;
    partial?: boolean;
    mm: number;
    area: number;
    cost: number;
    remnant: boolean;
    photo: string | null;
  }[];
};
export type Catalog = {
  stones: Stone[];
  rates: CostingRates;
  machine: MachineProfile;
  vat: number;
  supplies: { id: string; name: string; unit: string; unitCost: string }[];
};
const positive = z.number().positive().max(1e7);
const amount = z.number().nonnegative().max(1e8);
const label = z.string().trim().min(1).max(160);
export const recipeSchema = z.object({
  id: label,
  mm: positive,
  kind: z.enum(["standard", "fine", "fast"]),
  currency: label,
  price: positive.optional(),
  speed: positive,
  seconds: amount,
  garnet: positive,
  yield: positive.max(100),
});
export type Recipe = z.infer<typeof recipeSchema>;
export function setStone(
  a: Assignment,
  stone: Stone | undefined,
  mm: number,
  defaultYield: number,
): Assignment {
  const profile = stone?.profiles?.find(
    (p) => p.mm === mm && p.kind === "standard",
  );
  return {
    ...a,
    id: stone?.id ?? "",
    yield: profile?.yield ?? defaultYield,
    profile: "standard",
    speed: undefined,
    seconds: undefined,
    garnet: undefined,
  };
}
const assignment = z.object({
  id: z.string().max(150),
  yield: z.number().positive().max(100),
  speed: positive.optional(),
  seconds: amount.optional(),
  garnet: amount.optional(),
  cut: amount.optional(),
  pierces: amount.int().optional(),
  rotation: z.number().min(-360).max(360),
  zoom: z.number().min(0.1).max(10),
  minimum: amount,
  remnant: z.boolean(),
  profile: z.enum(["standard", "fine", "fast", "manual"]),
});
export type Assignment = z.infer<typeof assignment>;

const layoutPrice = z.object({
  id: label,
  unit: z.string().min(1).max(80000).optional(),
  sheets: z
    .array(
      z.object({
        geometryId: label.optional(),
        slabId: label.optional(),
        code: label.optional(),
        moves: z
          .array(
            z.tuple([
              z.number().int().nonnegative(),
              z.number(),
              z.number(),
              z.boolean(),
            ]),
          )
          .max(1000)
          .optional(),
        width: positive,
        height: positive,
        gap: amount,
        rotate: z.boolean(),
        credit: amount,
        rate: positive,
        area: positive,
      }),
    )
    .min(1)
    .max(60),
});
export type LayoutPrice = z.infer<typeof layoutPrice>;
export const configSchema = z
  .object({
    nesting: z.array(layoutPrice).max(32).optional(),
    design: label,
    version: positive.int(),
    title: label,
    items: z.array(assignment).min(1),
    mm: positive,
    scale: z.number().positive().max(50),
    byArea: z.boolean(),
    target: positive,
    allowance: z.number().min(0).max(100),
    extra: amount.int(),
    method: z.enum(["markup", "margin"]),
    percent: amount,
    discount: z.number().min(0).lt(100),
    setup: amount,
    fixed: amount,
    minimum: amount,
    sample: amount,
    asSample: z.boolean().optional(),
    costs: z.array(
      z.object({
        name: label,
        unit: z.enum(["piece", "tile", "area", "minute", "material", "order"]),
        rate: amount,
        quantity: amount,
        supply: z.string(),
      }),
    ),
    installed: z.boolean(),
    labels: z.boolean(),
    gap: z.boolean(),
    dimensions: z.boolean(),
    reviewed: z.boolean(),
  })
  .refine((c) => c.method !== "margin" || c.percent < 100);
export type Config = z.infer<typeof configSchema>;

export function thicknessOptions(design: Design, config: Config, cat: Catalog) {
  const values = new Set(design.thicknesses);
  for (const item of config.items) {
    const stone = cat.stones.find((s) => s.id === item.id);
    for (const slab of stone?.stock ?? [])
      if (slab.mm > 0 && slab.area > 0 && (item.remnant || !slab.remnant))
        values.add(slab.mm);
  }
  return [...values].sort((a, b) => a - b);
}
export function matchesDesign(config: Config, design: Design, cat: Catalog) {
  return (
    config.design === design.id &&
    config.version === design.version &&
    config.items.length === design.parts.length &&
    thicknessOptions(design, config, cat).includes(config.mm)
  );
}
export const boardSchema = z
  .object({
    options: z.array(configSchema).min(1),
    base: amount.int(),
    locked: z.boolean(),
  })
  .refine((b) => b.base < b.options.length);
export type Board = z.infer<typeof boardSchema>;
export type Saved = { id: string; name: string; board: Board };
export type Variant = { id: string; name: string; config: Config };
export const reviewSchema = z.object({
  defaults: z.array(z.object({ key: label, id: label })).optional(),
  name: label,
  description: z.string().max(2000),
  category: label,
  coverage: positive,
  thicknesses: z.array(positive).min(1),
  grout: amount,
  repeat: z
    .tuple([z.number(), z.number(), z.number(), z.number()])
    .refine(([a, b, c, d]) => Math.abs(a * d - b * c) >= 0.001)
    .optional(),
  width: positive.optional(),
  height: positive.optional(),
  groups: z.array(z.string().trim().max(100)),
  corrections: z.array(
    z.object({
      key: label,
      area: positive,
      cut: positive,
      count: positive.int(),
      pierces: positive.int(),
    }),
  ),
  checked: z.literal(true),
});
export type Review = z.infer<typeof reviewSchema>;
export const sourceSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("dxf"),
    text: z.string().min(1).max(5000000),
    unit: z.enum(["auto", "mm", "cm", "m", "in", "ft", "dm"]),
    filename: label,
  }),
  z.object({ kind: z.literal("copy"), id: label }),
]);
export type Source = z.infer<typeof sourceSchema>;
export const builtInId = "studio-chevron-300";
export function standard(d: Design, c: Catalog): Config {
  const available = c.stones.filter(
    (s) => s.stock.some((l) => l.cost > 0) || s.profiles?.some((p) => p.price),
  );
  const support = (mm: number) =>
    available.filter(
      (s) =>
        s.stock.some((l) => l.cost > 0 && (l.mm === 0 || l.mm === mm)) ||
        s.profiles?.some((p) => p.mm === mm && p.price),
    );
  const mm =
    [...d.thicknesses].sort(
      (a, b) => support(b).length - support(a).length,
    )[0] ?? 10;
  const suitable = support(mm);
  return {
    design: d.id,
    version: d.version,
    title: d.name,
    mm,
    scale: 1,
    byArea: true,
    target: 1,
    allowance: 0,
    extra: 0,
    method: "markup",
    percent: c.rates.marginPercent,
    discount: 0,
    fixed: 0,
    minimum: 0,
    sample: 0,
    setup: c.machine.setupMinutes,
    costs: [],
    installed: false,
    labels:
      d.parts.length > 1 &&
      d.parts.length <= 16 &&
      d.parts.every((p) => p.key.length <= 6),
    gap: true,
    dimensions: true,
    reviewed: !d.legacy,
    items: d.parts.map((p, i) => {
      const match =
        d.id === builtInId
          ? suitable.find((s) =>
              s.name
                .toLowerCase()
                .includes(["emperador", "marquina", "carrara"][i]),
            )
          : undefined;
      const stone = p.material
        ? c.stones.find((s) => s.id === p.material)
        : (match ??
          suitable[i % suitable.length] ??
          available[i % available.length]);
      const profile = stone?.profiles?.find(
        (p) => p.mm === mm && p.kind === "standard",
      );
      return {
        id: stone?.id ?? "",
        yield: profile?.yield ?? d.defaultYield ?? c.rates.defaultYieldPercent,
        rotation: 0,
        zoom: 1,
        minimum: 0,
        remnant: true,
        profile: "standard",
      };
    }),
  };
}
export function replaceStone(o: Config, index: number, id: string): Config {
  return {
    ...o,
    items: o.items.map((a, i) => (i === index ? { ...a, id } : a)),
  };
}
export function boxOf(
  parts: { box: [number, number, number, number] }[],
): [number, number, number, number] {
  let x = Infinity,
    y = Infinity,
    r = -Infinity,
    b = -Infinity;
  for (const {
    box: [a, t, w, h],
  } of parts) {
    x = Math.min(x, a);
    y = Math.min(y, t);
    r = Math.max(r, a + w);
    b = Math.max(b, t + h);
  }
  return [x, y, r - x, b - y];
}
export function assemble(pieces: Piece[], groups: string[]): Component[] {
  const set = new Map<string, Piece[]>();
  pieces.forEach((p, i) => {
    const key = groups[i]?.trim();
    if (!key) return;
    if (!set.has(key)) set.set(key, []);
    set.get(key)!.push(p);
  });
  return [...set].map(([key, ps]) => {
    const box = boxOf(ps),
      [x, y, w, h] = ps[0].box;
    const points = ps[0].d
      .split("Z")[0]
      .slice(1)
      .split("L")
      .map((p) => p.split(",").map(Number));
    const center: Point =
      points.length > 3
        ? ([0, 1].map(
            (axis) =>
              points.slice(0, -1).reduce((sum, p) => sum + p[axis], 0) /
              (points.length - 1),
          ) as Point)
        : [x + w / 2, y + h / 2];
    return {
      key,
      layer: [...new Set(ps.map((p) => p.layer))].join(", "),
      count: ps.length,
      area: ps.reduce((s, p) => s + p.area, 0),
      cut: ps.reduce((s, p) => s + p.cut, 0),
      pierces: ps.reduce((s, p) => s + p.pierces, 0),
      paths: ps.map((p) => p.d).filter(Boolean),
      box,
      center,
    };
  });
}
export function reference(): Design {
  const h = 300 / (4 * Math.sqrt(3)),
    area = (450 * h) / 1e6;
  const points = [
    [-150, 2 * h],
    [-75, 3 * h],
    [0, 2 * h],
    [75, 3 * h],
    [150, 2 * h],
    [0, 0],
  ];
  const pieces: Piece[] = ["A", "B", "C"].map((layer, i) => {
    const a = (i * 2 * Math.PI) / 3;
    const vs = points.map(([x, y]) => [
      x * Math.cos(a) - y * Math.sin(a),
      -x * Math.sin(a) - y * Math.cos(a),
    ]);
    const box = boxOf(vs.map(([x, y]) => ({ box: [x, y, 0, 0] })));
    return {
      layer,
      d: "M" + vs.map((p) => p.join(",")).join("L") + "Z",
      area,
      box,
      cut: 16 * h,
      pierces: 1,
      issues: [],
      excluded: false,
    };
  });
  const parts = assemble(pieces, ["A", "B", "C"]);
  parts.forEach((p, i) => {
    const a = (i * 2 * Math.PI) / 3;
    p.center = [-1.5 * h * Math.sin(a), -1.5 * h * Math.cos(a)];
  });
  return {
    id: builtInId,
    code: "PD · 300",
    name: "Triple Chevron",
    category: "Chevron",
    description: "",
    version: 1,
    box: boxOf(parts),
    width: 300,
    height: 7 * h,
    coverage: 3 * area,
    thicknesses: [10, 12, 15, 20, 30],
    grout: 0,
    repeat: [225, 3 * h, 0, 6 * h],
    parts,
  };
}

export function groupNames(scan: Scan) {
  return scan.pieces.map((p) =>
    p.excluded ? "" : p.layer.split("::").at(-1)?.trim() || p.layer,
  );
}
export function isChevron(parts: ReturnType<typeof assemble>) {
  const ref = reference();
  return (
    parts.length === 3 &&
    parts.every(
      (p) =>
        p.count === 1 &&
        Math.abs(p.area - ref.parts[0].area) < 1e-7 &&
        Math.abs(p.cut - ref.parts[0].cut) < 0.01,
    ) &&
    Math.abs(boxOf(parts)[2] - ref.width) < 0.01 &&
    Math.abs(boxOf(parts)[3] - ref.height) < 0.01
  );
}
