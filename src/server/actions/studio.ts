"use server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/current-user";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { getCostingRates } from "@/server/services/settings.service";
import {
  recipeSchema,
  boardSchema,
  configSchema,
  reviewSchema,
  sourceSchema,
} from "@/lib/studio/model";
import { scanDesign } from "@/lib/studio/import";
import {
  createDesign,
  storeVariant,
  storeBoard,
  resolveBoard,
  studioQuote,
} from "@/server/services/studio.service";

const name = z.string().trim().min(1).max(160);
export async function inspectStudio(input: unknown) {
  await requirePermission("PATTERNS_MANAGE");
  const source = sourceSchema.parse(input);
  if (source.kind === "copy") throw Error("source");
  return scanDesign(source);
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
  present = false,
) {
  const user = await requirePermission("QUOTES_CREATE");
  const board = boardSchema.parse(value);
  if (present) await resolveBoard(board);
  return storeBoard(user.id, name.parse(title), board);
}
export async function quoteStudio(
  value: unknown,
  customer: string,
  locale: string,
  expected: number,
) {
  const user = await requirePermission("QUOTES_CREATE");
  const config = configSchema.parse(value);
  const [r] = await resolveBoard({ options: [config], base: 0, locked: false });
  if (r.price.order.sale !== expected) return null;
  const id = await studioQuote(
    user.id,
    z.enum(["en", "ka"]).parse(locale),
    customer ? name.parse(customer) : null,
    r.d,
    r.c,
    r.price,
    r.catalog,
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
