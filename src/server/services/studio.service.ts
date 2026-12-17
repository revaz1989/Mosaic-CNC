import { prisma } from "@/lib/db";
import {
  getCompanyProfile,
  getCostingRates,
  getMachineProfile,
} from "./settings.service";
import { consumableOptions } from "./catalog.service";
import { nextPatternCode, nextQuoteNumber } from "@/lib/codes";
import {
  recipeSchema,
  boardSchema,
  builtInId,
  configSchema,
  reference,
  standard,
  type Shape,
  type Catalog,
  type Design,
  type Config,
  type Variant,
  type Board,
  type Source,
  type Review,
} from "@/lib/studio/model";
import { calculate, presentation, type Price } from "@/lib/studio/price";
import { scanDesign, finalize } from "@/lib/studio/import";
import type { Prisma } from "@/generated/prisma";

function json(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value));
}
export async function studioCatalog(): Promise<Catalog> {
  const [rates, machine, company, supplies, stones] = await Promise.all([
    getCostingRates(),
    getMachineProfile(),
    getCompanyProfile(),
    consumableOptions(),
    prisma.material.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        type: true,
        color: true,
        slabs: {
          where: {
            status: { in: ["IN_STOCK", "PARTLY_USED"] },
            remainingUsableAreaM2: { gt: 0 },
          },
          select: {
            thicknessMm: true,
            remainingUsableAreaM2: true,
            costPerM2: true,
            currency: true,
            parentSlabId: true,
            status: true,
            image: { select: { slabId: true } },
          },
        },
      },
    }),
  ]);
  const profiles = (
    await prisma.appSetting.findMany({
      where: { key: { startsWith: "studio.recipe." } },
    })
  ).flatMap((row) => {
    const r = recipeSchema.safeParse(row.value);
    return r.success && r.data.currency === rates.currency ? [r.data] : [];
  });
  return {
    rates,
    machine,
    vat: company.vatPayer ? company.vatRate : 0,
    supplies,
    stones: stones.map((s) => ({
      profiles: profiles.filter((p) => p.id === s.id),
      id: s.id,
      name: s.name,
      type: s.type,
      color: s.color ?? "",
      photo: s.slabs.find((l) => l.image)?.image?.slabId ?? null,
      stock: s.slabs.map((l) => ({
        mm: Number(l.thicknessMm ?? 0),
        area: Number(l.remainingUsableAreaM2),
        cost: l.currency === rates.currency ? Number(l.costPerM2) : 0,
        remnant: !!l.parentSlabId || l.status === "PARTLY_USED",
        photo: l.image?.slabId ?? null,
      })),
    })),
  };
}

type Old = {
  studio?: Shape;
  svg?: string;
  drawing?: { viewBox: string; paths: { d: string; layer: string }[] };
  coverage?: string;
  pierces?: string;
  calculator?: {
    materials?: {
      sharePercent: number;
      dxfLayer?: string;
      materialId?: string;
    }[];
    machine?: { widthMm: number; heightMm: number; thicknessMm: number };
  };
};
export async function designs(ids?: string[]): Promise<Design[]> {
  const rows = await prisma.pattern.findMany({
    where: { isActive: true, id: ids ? { in: ids } : { not: builtInId } },
    include: { parts: { orderBy: { sortOrder: "asc" } } },
    orderBy: { createdAt: "desc" },
  });
  const list: Design[] = ids && !ids.includes(builtInId) ? [] : [reference()];
  for (const p of rows) {
    if (p.id === builtInId) continue;
    const meta = { id: p.id, name: p.name, code: p.code, version: p.version };
    const geo = (p.geometry ?? {}) as Old;
    if (geo.studio?.parts?.length) {
      list.push({ ...geo.studio, ...meta });
      continue;
    }
    const area = Number(p.figureAreaM2) || 0,
      m = geo.calculator?.machine;
    const saved = geo.calculator?.materials;
    const rows = saved?.length
      ? saved
      : p.parts.length
        ? p.parts.map((t) => ({
            sharePercent: Number(t.figureAreaM2),
            dxfLayer: t.name,
            materialId: undefined,
          }))
        : [{ sharePercent: 100, dxfLayer: "A", materialId: undefined }];
    const sum = rows.reduce((s, r) => s + Number(r.sharePercent), 0);
    const [x, y, w, h] = geo.drawing?.viewBox?.split(" ").map(Number) ?? [
      0, 0, 0, 0,
    ];
    const box: [number, number, number, number] = [
      x,
      y,
      w || Number(m?.widthMm) || 0,
      h || Number(m?.heightMm) || 0,
    ];
    list.push({
      ...meta,
      category: "Legacy",
      description: p.description ?? "",
      legacy: true,
      legacyImage: typeof geo.svg === "string" ? geo.svg : undefined,
      box,
      defaultYield: Number(p.defaultYieldPercent) || undefined,
      width: Number(m?.widthMm) || 0,
      height: Number(m?.heightMm) || 0,
      grout: 0,
      thicknesses: m?.thicknessMm ? [Number(m.thicknessMm)] : [10, 20, 30],
      coverage: Number(geo.coverage) || area,
      parts: rows.map((r, i) => {
        const key = r.dxfLayer || String(i + 1);
        const d = geo.drawing?.paths?.find((v) => v.layer === key)?.d;
        return {
          key,
          layer: key,
          material: r.materialId || undefined,
          count: rows.length === 1 ? p.pieceCount : 0,
          area: sum > 0 ? (area * Number(r.sharePercent)) / sum : 0,
          cut: rows.length === 1 ? Number(p.cutLengthMm) : 0,
          pierces: rows.length === 1 ? Number(geo.pierces) || p.pieceCount : 0,
          paths: d ? [d] : [],
          box,
          center: [x + box[2] / 2, y + box[3] / 2],
        };
      }),
    });
  }
  return list;
}
export async function variants(ds: Design[], catalog: Catalog) {
  const result: Variant[] = [];
  for (const v of await prisma.patternVariant.findMany({
    where: { isActive: true },
    include: {
      materials: true,
      pattern: { select: { parts: { orderBy: { sortOrder: "asc" } } } },
    },
  })) {
    const d = ds.find((d) => d.id === v.patternId);
    if (!d) continue;
    const parsed = configSchema.safeParse(v.configuration);
    if (v.configuration && !parsed.success) continue;
    const config = parsed.success ? parsed.data : standard(d, catalog);
    if (!parsed.success) {
      config.items.forEach((a, i) => {
        a.id =
          v.materials.find((m) => m.patternPartId === v.pattern.parts[i]?.id)
            ?.materialId ?? "";
      });
    }
    if (config.version === d.version && config.items.length === d.parts.length)
      result.push({
        id: v.id,
        name: v.name,
        config: { ...config, title: v.name },
      });
  }
  return result;
}
export async function boards(ownerId: string) {
  const rows = await prisma.studioBoard.findMany({
    where: { ownerId },
    orderBy: { createdAt: "desc" },
  });
  return rows.flatMap((row) => {
    const b = boardSchema.safeParse(row.options);
    return b.success ? [{ id: row.id, name: row.name, board: b.data }] : [];
  });
}
function patternData(shape: Shape, code: string, original?: Source) {
  return {
    code,
    name: shape.name,
    description: shape.description,
    figureAreaM2: shape.parts.reduce((n, p) => n + p.area, 0),
    cutLengthMm: shape.parts.reduce((n, p) => n + p.cut, 0),
    pieceCount: shape.parts.reduce((n, p) => n + p.count, 0),
    defaultYieldPercent: shape.defaultYield,
    geometry: json({
      kind: original?.kind ?? "studio",
      studio: shape,
      source: original,
    }),
    parts: {
      create: shape.parts.map((p, sortOrder) => ({
        name: p.key,
        sortOrder,
        figureAreaM2: p.area,
      })),
    },
  };
}
export async function createDesign(source: Source, review: Review) {
  let shape: Shape;
  if (source.kind === "copy") {
    const d = (await designs([source.id]))[0];
    if (!d) throw Error("missing");
    const parts = d.parts.map((p) => {
      const c = review.corrections.find((t) => t.key === p.key);
      return c ? { ...p, ...c } : p;
    });
    if (
      parts.some(
        (p) => p.area <= 0 || p.count <= 0 || p.cut <= 0 || p.pierces < p.count,
      )
    )
      throw Error("geometry");
    if ((!d.width && !review.width) || (!d.height && !review.height))
      throw Error("dimensions");
    shape = {
      ...d,
      width: review.width ?? d.width,
      height: review.height ?? d.height,
      name: review.name,
      description: review.description,
      category: review.category,
      coverage: review.coverage,
      thicknesses: review.thicknesses,
      grout: review.grout,
      repeat: review.repeat,
      parts,
      legacy: false,
    };
  } else
    shape = finalize(
      scanDesign(source),
      review,
      source.kind === "manual" ? source.count : undefined,
    );
  const saved = await prisma.$transaction(async (tx) =>
    tx.pattern.create({
      data: patternData(shape, await nextPatternCode(tx), source),
    }),
  );
  return { ...shape, id: saved.id, code: saved.code, version: saved.version };
}
export async function storeVariant(name: string, config: Config) {
  const d = (await designs([config.design]))[0];
  if (
    !d ||
    d.version !== config.version ||
    d.parts.length !== config.items.length ||
    !d.thicknesses.includes(config.mm)
  )
    throw Error("stale");
  return prisma.$transaction(async (tx) => {
    if (config.design === builtInId)
      await tx.pattern.upsert({
        where: { id: builtInId },
        update: {},
        create: { ...patternData(d, "STUDIO-300"), id: builtInId },
      });
    const parts = await tx.patternPart.findMany({
      where: { patternId: config.design },
      orderBy: { sortOrder: "asc" },
    });
    const variant = await tx.patternVariant.create({
      data: {
        name,
        patternId: config.design,
        wasteFactor: 0,
        configuration: json(config),
        materials: {
          create: config.items.flatMap((a, i) =>
            parts[i]
              ? [{ patternPartId: parts[i].id, materialId: a.id || null }]
              : [],
          ),
        },
      },
    });
    return { id: variant.id, name, config: { ...config, title: name } };
  });
}
export async function resolveBoard(board: Board) {
  const [ds, catalog] = await Promise.all([
    designs(board.options.map((c) => c.design)),
    studioCatalog(),
  ]);
  return board.options.map((c) => {
    const d = ds.find((d) => d.id === c.design);
    if (!d) throw Error("missing");
    const price = calculate(d, c, catalog);
    if (!price.valid) throw Error("invalid");
    return { d, c, price, catalog };
  });
}
export async function storeBoard(ownerId: string, name: string, board: Board) {
  const row = await prisma.studioBoard.create({
    data: { ownerId, name, options: json(board) },
  });
  return { id: row.id, name, board };
}
export async function clientBoard(ownerId: string, id: string) {
  const row = await prisma.studioBoard.findFirst({ where: { ownerId, id } });
  if (!row) return null;
  const board = boardSchema.parse(row.options);
  const rows = await resolveBoard(board);
  return {
    base: board.base,
    options: rows.map((r) => presentation(r.d, r.c, r.price)),
  };
}
export async function studioQuote(
  userId: string,
  locale: string,
  customerId: string | null,
  d: Design,
  c: Config,
  p: Price,
  catalog: Catalog,
) {
  return prisma.$transaction(async (tx) => {
    const quoteNumber = await nextQuoteNumber(tx);
    if (d.id === builtInId)
      await tx.pattern.upsert({
        where: { id: builtInId },
        update: {},
        create: { ...patternData(d, "STUDIO-300"), id: builtInId },
      });
    const studio = {
      quantity: p.quantity,
      actual: p.actual,
      vat: catalog.vat,
      config: c,
      version: d.version,
      patternId: d.id,
      materials: p.details.map((t) => t.name),
      code: d.code,
    };
    const row = await tx.quote.create({
      data: {
        quoteNumber,
        title: c.title,
        createdById: userId,
        customerId,
        locale,
        currency: p.currency,
        materialCost: p.material,
        machineCost: p.machine,
        labourCost: p.labour,
        overheadCost: p.overhead,
        consumablesCost: p.consumables,
        productionCost: p.order.cost,
        quotedPrice: p.net,
        markupPercent: p.markup,
        calculationInput: json({
          studio,
          design: d,
          rates: catalog.rates,
          machine: catalog.machine,
          materials: p.details,
        }),
        calculationOutput: json(p),
      },
    });
    return row.id;
  });
}
