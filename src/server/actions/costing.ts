"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/current-user";
import { isAppError } from "@/lib/errors";
import { measureDxf, type DxfMeasurement } from "@/lib/dxf/measure";
import { getCostingRates } from "@/server/services/settings.service";
import { createQuoteDraft } from "@/server/services/quote.service";
import { createPattern } from "@/server/services/pattern.service";
import {
  costingDesignSchema,
  costingMaterialSchema,
  costingConsumableSchema,
} from "@/lib/costing/costing-input.schema";
import { assertCostingDesignSavable } from "@/lib/costing/save-validation";
import { routing, type AppLocale } from "@/i18n/routing";

function getLocale(formData: FormData): AppLocale {
  const value = String(formData.get("locale") ?? "");
  return (routing.locales as readonly string[]).includes(value)
    ? (value as AppLocale)
    : routing.defaultLocale;
}

// --- DXF parse (called from the calculator client) ---

export type DxfParseResult = DxfMeasurement | { error: string };

export async function parseDxfAction(text: string): Promise<DxfParseResult> {
  try {
    await requirePermission("QUOTES_CREATE");
    if (!text || text.length > 8_000_000) {
      return { error: "errors.validationError" };
    }
    try {
      return measureDxf(text);
    } catch {
      return { error: "errors.invalidDxf" };
    }
  } catch (error) {
    return { error: isAppError(error) ? error.messageKey : "errors.internalError" };
  }
}

// --- Save quote draft ---

const quotePayloadSchema = z.object({
  design: costingDesignSchema,
  materials: z.array(costingMaterialSchema).default([]),
  consumables: z.array(costingConsumableSchema).optional(),
});

export interface QuoteFormState {
  error?: string;
}

export async function saveQuoteAction(
  _prev: QuoteFormState,
  formData: FormData,
): Promise<QuoteFormState> {
  const locale = getLocale(formData);
  let quoteId: string;
  try {
    const user = await requirePermission("QUOTES_CREATE");
    const title = String(formData.get("title") ?? "").trim() || null;
    const customerId = String(formData.get("customerId") ?? "").trim() || null;
    const payload = JSON.parse(String(formData.get("payload") ?? "{}"));
    const parsed = quotePayloadSchema.safeParse(payload);
    if (!parsed.success) return { error: "errors.validationError" };
    assertCostingDesignSavable(parsed.data.design);

    const rates = await getCostingRates();
    const quote = await createQuoteDraft(
      { title, customerId, input: { ...parsed.data, rates } },
      user.id,
    );
    quoteId = quote.id;
  } catch (error) {
    return { error: isAppError(error) ? error.messageKey : "errors.internalError" };
  }
  revalidatePath(`/${locale}/quotes`);
  redirect(`/${locale}/quotes/${quoteId}`);
}

// --- Save pattern ---

const patternPayloadSchema = z.object({
  figureAreaM2: z.coerce.number().nonnegative(),
  cutLengthMm: z.coerce.number().nonnegative(),
  pieceCount: z.coerce.number().int().nonnegative(),
  defaultYieldPercent: z.coerce.number().min(1).max(100).optional(),
  geometry: z.unknown().optional(),
});

export interface PatternFormState {
  error?: string;
}

export async function savePatternAction(
  _prev: PatternFormState,
  formData: FormData,
): Promise<PatternFormState> {
  const locale = getLocale(formData);
  try {
    await requirePermission("PATTERNS_MANAGE");
    const name = String(formData.get("name") ?? "").trim();
    const description = String(formData.get("description") ?? "").trim() || null;
    if (!name) return { error: "errors.validationError" };
    const payload = JSON.parse(String(formData.get("payload") ?? "{}"));
    const parsed = patternPayloadSchema.safeParse(payload);
    if (!parsed.success) return { error: "errors.validationError" };
    assertCostingDesignSavable(parsed.data);

    await createPattern({
      name,
      description,
      figureAreaM2: parsed.data.figureAreaM2,
      cutLengthMm: parsed.data.cutLengthMm,
      pieceCount: parsed.data.pieceCount,
      defaultYieldPercent: parsed.data.defaultYieldPercent ?? null,
      geometry: (parsed.data.geometry ?? undefined) as never,
    });
  } catch (error) {
    return { error: isAppError(error) ? error.messageKey : "errors.internalError" };
  }
  revalidatePath(`/${locale}/patterns`);
  redirect(`/${locale}/patterns`);
}
