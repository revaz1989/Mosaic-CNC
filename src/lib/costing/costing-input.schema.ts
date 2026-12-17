import { z } from "zod";

// Workshop rates — set once in Settings, reused across quotes.
export const costingRatesSchema = z.object({
  garnetPrice: z.coerce.number().nonnegative().default(2.2), // currency/kg
  garnetRate: z.coerce.number().nonnegative().default(0.4), // kg/min
  elecPrice: z.coerce.number().nonnegative().default(0.45), // currency/kWh
  machinePower: z.coerce.number().nonnegative().default(22), // kW
  waterCost: z.coerce.number().nonnegative().default(0.05), // currency/min
  wearCost: z.coerce.number().nonnegative().default(0.6), // currency/min
  laborRate: z.coerce.number().nonnegative().default(14), // currency/hr
  overheadPerTile: z.coerce.number().nonnegative().default(6), // currency
  marginPercent: z.coerce.number().nonnegative().default(35), // % (never below 0 → never price under cost)
  cutSpeed: z.coerce.number().positive().default(180), // mm/min (default; per-design override allowed)
  assemblyMinPerPiece: z.coerce.number().nonnegative().default(4), // min/figure
  pierceSeconds: z.coerce.number().nonnegative().default(5), // s/figure
  defaultYieldPercent: z.coerce.number().min(1).max(100).default(70),
  currency: z.string().min(1).max(8).default("GEL"),
});
export type CostingRates = z.infer<typeof costingRatesSchema>;

export const costingMaterialSchema = z.object({
  materialId: z.string().optional().nullable(),
  name: z.string().default(""),
  costPerM2: z.coerce.number().nonnegative().default(0),
  yieldPercent: z.number().positive().max(100).optional(),
  sharePercent: z.coerce.number().min(0).max(100).default(0),
  isMetal: z.boolean().default(false),
});
export type CostingMaterial = z.infer<typeof costingMaterialSchema>;

export const costingDesignSchema = z.object({
  coverageM2: z.number().positive().optional(),
  pierceCount: z.number().int().nonnegative().optional(),
  figureAreaM2: z.coerce.number().nonnegative().default(0),
  cutLengthMm: z.coerce.number().nonnegative().default(0),
  pieceCount: z.coerce.number().int().nonnegative().default(0),
  yieldPercent: z.coerce.number().min(1).max(100).default(70),
  cutSpeed: z.coerce.number().positive().optional(),
  // Optional per-design overrides resolved from the machine profile
  // (material × thickness cut table). Absent => fall back to workshop rates.
  pierceSeconds: z.coerce.number().nonnegative().optional(),
  setupMinutes: z.coerce.number().nonnegative().optional(),
});
export type CostingDesign = z.infer<typeof costingDesignSchema>;

export const costingConsumableSchema = z.object({
  consumableId: z.string().optional().nullable(),
  name: z.string().default(""),
  unit: z.string().default("PIECE"),
  unitCost: z.coerce.number().nonnegative().default(0), // currency per unit
  quantity: z.coerce.number().nonnegative().default(0), // units used per tile
});
export type CostingConsumable = z.infer<typeof costingConsumableSchema>;

export const costingInputSchema = z.object({
  design: costingDesignSchema,
  materials: z.array(costingMaterialSchema).default([]),
  consumables: z.array(costingConsumableSchema).optional(),
  rates: costingRatesSchema,
});
export type CostingInput = z.infer<typeof costingInputSchema>;
