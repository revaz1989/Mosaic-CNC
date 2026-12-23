import { latestAreaChange, remnant } from "./remnant";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import { linkRevision } from "./revisions";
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
  matchesDesign,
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
import {
  calculate,
  presentation,
  type Price,
  type PublicOption,
} from "@/lib/studio/price";
import { scanDesign, finalize } from "@/lib/studio/import";
import type { Prisma } from "@/generated/prisma";

function json(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value));
}
export async function studioCatalog(ownJobId?: string): Promise<Catalog> {
  const available: Prisma.SlabWhereInput = {
    reservedJobId: null,
    status: { in: ["IN_STOCK", "PARTLY_USED"] },
  };
  const stock: Prisma.SlabWhereInput = ownJobId
    ? { OR: [available, { status: "RESERVED", reservedJobId: ownJobId }] }
    : available;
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
            ...stock,
            remainingUsableAreaM2: { gt: 0 },
          },
          select: {
            id: true,
            movements: latestAreaChange,
            slabCode: true,
            widthMm: true,
            heightMm: true,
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
        ...remnant(l),
        slabId: l.id,
        code: l.slabCode,
        width: Number(l.widthMm),
        height: Number(l.heightMm),
        partial:
          l.status === "PARTLY_USED" ||
          Number(l.remainingUsableAreaM2) + 0.00005 <
            (Number(l.widthMm) * Number(l.heightMm)) / 1e6,
        mm: Number(l.thicknessMm ?? 0),
        area: Number(l.remainingUsableAreaM2),
        cost: l.currency === rates.currency ? Number(l.costPerM2) : 0,
        remnant:
          !!l.parentSlabId ||
          l.status === "PARTLY_USED" ||
          Number(l.remainingUsableAreaM2) + 0.00005 <
            (Number(l.widthMm) * Number(l.heightMm)) / 1e6,
        photo: l.image?.slabId ?? null,
      })),
    })),
  };
}

type Old = {
  source?: Source;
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
export async function designs(
  ids?: string[],
  db: Pick<Prisma.TransactionClient, "pattern"> = prisma,
): Promise<Design[]> {
  const rows = await db.pattern.findMany({
    where: {
      id: ids ? { in: ids } : undefined,
      OR: [{ isActive: true }, { id: builtInId }],
    },
    include: { parts: { orderBy: { sortOrder: "asc" } } },
    orderBy: { createdAt: "desc" },
  });
  const list: Design[] =
    (ids && !ids.includes(builtInId)) ||
    rows.some((p) => p.id === builtInId && !p.isActive)
      ? []
      : [reference()];
  for (const p of rows) {
    if (p.id === builtInId) continue;
    const meta = { id: p.id, name: p.name, code: p.code, version: p.version };
    const geo = (p.geometry ?? {}) as Old;
    if (geo.studio?.parts?.length) {
      list.push({
        ...geo.studio,
        ...meta,
        filename: geo.source?.kind === "dxf" ? geo.source.filename : undefined,
      });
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
    if (matchesDesign(config, d, catalog))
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
    where: { ownerId, id: { not: previewSlot(ownerId) } },
    orderBy: { createdAt: "desc" },
  });
  return rows.flatMap((row) => {
    const b = boardSchema.safeParse(row.options);
    return b.success ? [{ id: row.id, name: row.name, board: b.data }] : [];
  });
}
export async function ensureReferencePattern(tx: Prisma.TransactionClient) {
  await tx.pattern.upsert({
    where: { id: builtInId },
    update: {},
    create: { ...patternData(reference(), "STUDIO-300"), id: builtInId },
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
  } else shape = finalize(scanDesign(source), review);
  if (review.defaults) {
    const byGroup = new Map(review.defaults.map((v) => [v.key, v.id]));
    const ids = [...new Set(byGroup.values())];
    if (
      review.defaults.length !== byGroup.size ||
      review.defaults.some((v) => !shape.parts.some((p) => p.key === v.key)) ||
      (ids.length &&
        (await prisma.material.count({ where: { id: { in: ids } } })) !==
          ids.length)
    )
      throw Error("Invalid stone selection");
    shape.parts = shape.parts.map((p) => ({
      ...p,
      material: byGroup.get(p.key),
    }));
  }
  const saved = await prisma.$transaction(async (tx) =>
    tx.pattern.create({
      data: patternData(shape, await nextPatternCode(tx), source),
    }),
  );
  return {
    ...shape,
    id: saved.id,
    code: saved.code,
    version: saved.version,
    filename: source.kind === "dxf" ? source.filename : undefined,
  };
}
export async function storeVariant(name: string, config: Config) {
  const d = (await designs([config.design]))[0];
  if (!d || !matchesDesign(config, d, await studioCatalog()))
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
export async function resolveBoard(board: Board, ownJobId?: string) {
  const [ds, catalog] = await Promise.all([
    designs(board.options.map((c) => c.design)),
    studioCatalog(ownJobId),
  ]);
  return board.options.map((c) => {
    const d = ds.find((d) => d.id === c.design);
    if (!d) throw Error("missing");
    const price = calculate(d, c, catalog);
    if (!price.valid) throw Error("invalid");
    return { d, c, price, catalog };
  });
}
export async function storeBoard(
  ownerId: string,
  name: string,
  board: Board,
  updateId?: string,
) {
  if (updateId === previewSlot(ownerId)) throw Error("invalid");
  const data = { name, options: json(board) };
  const row = updateId
    ? await prisma.studioBoard.update({
        where: { id: updateId, ownerId },
        data,
      })
    : await prisma.studioBoard.create({ data: { ownerId, ...data } });
  return { id: row.id, name, board };
}
// One temporary slot per owner. A fresh token prevents an old presentation URL
// from showing a different client's options after the next preview.
const previewSlot = (ownerId: string) => "preview:" + ownerId;
type Preview = {
  token: string;
  draft: Board;
  presentation: { base: number; options: PublicOption[] };
};
export async function storePreview(
  ownerId: string,
  draft: Board,
  expected: number[],
  ownJobId?: string,
) {
  const rows = await resolveBoard(draft, ownJobId);
  if (
    expected.length !== rows.length ||
    rows.some((r, i) => r.price.order.sale !== expected[i])
  )
    return null;
  const id = previewSlot(ownerId);
  const token = "preview-" + randomUUID();
  const data: Preview = {
    token,
    draft,
    presentation: {
      base: draft.base,
      options: rows.map((r) => presentation(r.d, r.c, r.price)),
    },
  };
  const options = json(data);
  await prisma.studioBoard.upsert({
    where: { id, ownerId },
    create: { id, ownerId, name: "Preview", options },
    update: { options },
  });
  return token;
}
async function readPreview(ownerId: string, token: string) {
  const row = await prisma.studioBoard.findFirst({
    where: { ownerId, id: previewSlot(ownerId) },
    select: { options: true },
  });
  const saved = row?.options as Preview | undefined;
  return saved?.token === token ? saved : null;
}
export async function previewDraft(ownerId: string, token: string) {
  const saved = await readPreview(ownerId, token);
  const parsed = boardSchema.safeParse(saved?.draft);
  return parsed.success ? parsed.data : null;
}
export async function clientBoard(ownerId: string, id: string) {
  if (id.startsWith("preview-")) {
    const saved = await readPreview(ownerId, id);
    if (!saved) return null;
    const { base, options } = saved.presentation;
    return { base, options };
  }
  if (id === previewSlot(ownerId)) return null;
  const row = await prisma.studioBoard.findFirst({ where: { ownerId, id } });
  if (!row) return null;
  const board = boardSchema.parse(row.options);
  const rows = await resolveBoard(board);
  return {
    base: board.base,
    options: rows.map((r) => presentation(r.d, r.c, r.price)),
  };
}
export function canReviseStudioQuote(quote: {
  status: string;
  nextQuote: unknown;
  amendmentOrderId: string | null;
  orderStatus?: string;
}) {
  return (
    !quote.nextQuote &&
    !["COMPLETED", "CANCELLED"].includes(quote.orderStatus ?? "") &&
    (["DRAFT", "SENT", "ACCEPTED"].includes(quote.status) ||
      (!!quote.amendmentOrderId &&
        ["REJECTED", "CANCELLED", "EXPIRED"].includes(quote.status)))
  );
}
export async function studioQuote(
  userId: string,
  locale: string,
  customerId: string | null,
  d: Design,
  c: Config,
  p: Price,
  catalog: Catalog,
  previousQuoteId?: string,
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
    if (previousQuoteId) await linkRevision(tx, previousQuoteId, row.id);
    return row.id;
  });
}
