"use server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/current-user";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { getQuote } from "@/server/services/quote.service";
import { getCostingRates } from "@/server/services/settings.service";
import {
  builtInId,
  recipeSchema,
  boardSchema,
  configSchema,
  reviewSchema,
  sourceSchema,
} from "@/lib/studio/model";
import { scanDesign } from "@/lib/studio/import";
import {
  createDesign,
  ensureReferencePattern,
  storeVariant,
  storeBoard,
  storePreview,
  resolveBoard,
  studioQuote,
  canReviseStudioQuote,
} from "@/server/services/studio.service";

const name = z.string().trim().min(1).max(160);
export async function saveDesignColors(input: unknown) {
  await requirePermission("PATTERNS_MANAGE");
  const { id, version, groups } = z
    .object({
      id: name.refine((v) => v !== builtInId),
      version: z.number().int().positive(),
      groups: z
        .array(
          z.object({ key: name, previous: name.nullable(), material: name }),
        )
        .min(1),
    })
    .parse(input);
  const row = await prisma.pattern.findFirst({
    where: { id, version, isActive: true },
    select: { geometry: true, updatedAt: true },
  });
  const geo = z
    .looseObject({
      studio: z.looseObject({
        parts: z.array(z.looseObject({ key: name, material: name.optional() })),
      }),
    })
    .safeParse(row?.geometry);
  if (!row || !geo.success) return false;
  const parts = geo.data.studio.parts;
  if (
    parts.length !== groups.length ||
    parts.some(
      (p, i) =>
        p.key !== groups[i].key || (p.material ?? null) !== groups[i].previous,
    )
  )
    return false;
  const ids = [...new Set(groups.map((g) => g.material))];
  if (
    (await prisma.material.count({ where: { id: { in: ids } } })) !== ids.length
  )
    return false;
  parts.forEach((p, i) => {
    p.material = groups[i].material;
  });
  const result = await prisma.pattern.updateMany({
    where: { id, version, isActive: true, updatedAt: row.updatedAt },
    data: { geometry: JSON.parse(JSON.stringify(geo.data)) },
  });
  if (result.count !== 1) return false;
  revalidatePath("/[locale]/patterns", "page");
  revalidatePath("/[locale]/calculator", "page");
  return true;
}
export async function setDxfArchived(input: unknown) {
  await requirePermission("PATTERNS_MANAGE");
  const { id, version, archive } = z
    .object({
      id: name,
      version: z.number().int().positive(),
      archive: z.boolean(),
      confirmed: z.literal(true),
    })
    .parse(input);
  if (id === builtInId) {
    if (version !== 1) throw Error("stale");
    await prisma.$transaction(async (tx) => {
      if (archive) await ensureReferencePattern(tx);
      const changed = await tx.pattern.updateMany({
        where: { id, version, isActive: archive },
        data: { isActive: !archive },
      });
      if (changed.count !== 1) throw Error("stale");
    });
  } else {
    const { count } = await prisma.pattern.updateMany({
      where: {
        id,
        version,
        isActive: archive,
        geometry: { path: ["source", "kind"], equals: "dxf" },
      },
      data: { isActive: !archive },
    });
    if (count !== 1) throw Error("stale");
  }
  revalidatePath("/[locale]/patterns", "page");
  revalidatePath("/[locale]/calculator", "page");
}
export async function inspectStudio(input: unknown) {
  await requirePermission("PATTERNS_MANAGE");
  const source = sourceSchema.parse(input);
  if (source.kind === "copy") throw Error("source");
  return scanDesign(source);
}
export async function readStudioDxf(id: string) {
  await requirePermission("PATTERNS_MANAGE");
  const row = await prisma.pattern.findFirstOrThrow({
    where: { id: name.parse(id), isActive: true },
    select: { geometry: true },
  });
  const { source } = z.object({ source: sourceSchema }).parse(row.geometry);
  if (source.kind !== "dxf") throw Error("source");
  return source;
}
export async function importStudio(input: unknown, changes: unknown) {
  await requirePermission("PATTERNS_MANAGE");
  const design = await createDesign(
    sourceSchema.parse(input),
    reviewSchema.parse(changes),
  );
  revalidatePath("/[locale]/patterns", "page");
  return design;
}
export async function saveStudioVariant(title: string, value: unknown) {
  await requirePermission("PATTERNS_MANAGE");
  return storeVariant(name.parse(title), configSchema.parse(value));
}
export async function saveStudioBoard(
  title: string,
  value: unknown,
  updateId?: string,
) {
  const user = await requirePermission("QUOTES_CREATE");
  const board = boardSchema.parse(value);
  return storeBoard(
    user.id,
    name.parse(title),
    board,
    name.optional().parse(updateId),
  );
}

async function revisionJob(previousQuoteId?: string) {
  if (previousQuoteId === undefined) return undefined;
  const old = await getQuote(name.parse(previousQuoteId));
  if (!old || !canReviseStudioQuote(old)) throw Error("stale");
  return old.orderJobId;
}

export async function previewStudio(
  value: unknown,
  expected: number[],
  previousQuoteId?: string,
) {
  const user = await requirePermission("QUOTES_CREATE");
  return storePreview(
    user.id,
    boardSchema.parse(value),
    z.array(z.number().positive()).parse(expected),
    await revisionJob(previousQuoteId),
  );
}
export async function quoteStudio(
  value: unknown,
  customer: string,
  locale: string,
  expected: number,
  previousQuoteId?: string,
) {
  const user = await requirePermission("QUOTES_CREATE");
  const config = configSchema.parse(value);
  if (config.nesting?.length) await requirePermission("PATTERNS_MANAGE");
  const previous = name.optional().parse(previousQuoteId);
  const [r] = await resolveBoard(
    { options: [config], base: 0, locked: false },
    await revisionJob(previous),
  );
  if (r.price.order.sale !== expected) return null;
  const id = await studioQuote(
    user.id,
    z.enum(["en", "ka"]).parse(locale),
    customer ? name.parse(customer) : null,
    r.d,
    r.c,
    r.price,
    r.catalog,
    previous,
  );
  revalidatePath("/[locale]/quotes", "page");
  return id;
}

export async function storeRecipe(input: unknown) {
  await requirePermission("SETTINGS_MANAGE");
  const recipe = recipeSchema.parse(input);
  const rates = await getCostingRates();
  if (recipe.currency !== rates.currency) throw Error("currency");
  await prisma.material.findUniqueOrThrow({
    where: { id: recipe.id },
    select: { id: true },
  });
  const key = ["studio", "recipe", recipe.id, recipe.mm, recipe.kind].join(".");
  const value = JSON.parse(JSON.stringify(recipe));
  await prisma.appSetting.upsert({
    where: { key },
    create: { key, value },
    update: { value },
  });
  return recipe;
}
