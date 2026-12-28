import { z } from "zod";

export const SLAB_STATUSES = [
  "IN_STOCK",
  "PARTLY_USED",
  "CONSUMED",
  "RESERVED",
  "ARCHIVED",
] as const;

export const createSlabSchema = z.object({
  materialId: z.string().min(1),
  supplierId: z.string().min(1).nullish(),
  groupId: z.string().min(1).nullish(),
  widthMm: z.coerce.number().positive(),
  heightMm: z.coerce.number().positive(),
  thicknessMm: z.coerce.number().positive().nullish(),
  costAmount: z.coerce.number().nonnegative(),
  currency: z.string().min(1).max(8).default("GEL"),
  location: z.string().max(200).nullish(),
  batchCode: z.string().max(100).nullish(),
  veiningNotes: z.string().max(2000).nullish(),
  notes: z.string().max(2000).nullish(),
});
export type CreateSlabInput = z.infer<typeof createSlabSchema>;

// Optional slab photo (validated in the action — it's a File, not a zod field).
export const SLAB_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
export const SLAB_IMAGE_MAX_BYTES = 5 * 1024 * 1024; // 5 MB

// Dimensions and cost are fixed at creation (they define the area/cost basis).
// Area changes only via consume / split-offcut / admin adjustment.
export const updateSlabSchema = z.object({
  version: z.coerce.number().int().nonnegative(),
  materialId: z.string().min(1),
  supplierId: z.string().min(1).nullish(),
  groupId: z.string().min(1).nullish(),
  location: z.string().max(200).nullish(),
  batchCode: z.string().max(100).nullish(),
  veiningNotes: z.string().max(2000).nullish(),
  notes: z.string().max(2000).nullish(),
});
export type UpdateSlabInput = z.infer<typeof updateSlabSchema>;

export const consumeSlabSchema = z.object({
  version: z.coerce.number().int().nonnegative(),
  areaUsedM2: z.coerce.number().positive(),
  reason: z.string().max(500).nullish(),
});
export type ConsumeSlabInput = z.infer<typeof consumeSlabSchema>;

export const splitOffcutSchema = z.object({
  version: z.coerce.number().int().nonnegative(),
  widthMm: z.coerce.number().positive(),
  heightMm: z.coerce.number().positive(),
  notes: z.string().max(2000).nullish(),
});
export type SplitOffcutInput = z.infer<typeof splitOffcutSchema>;

export const SLAB_KINDS = ["all", "purchased", "remnant", "reuse"] as const;

export const slabFilterSchema = z.object({
  q: z.string().trim().max(200).optional(),
  materialId: z.string().optional(),
  supplierId: z.string().optional(),
  groupId: z.string().optional(),
  status: z.enum(SLAB_STATUSES).optional(),
  kind: z.enum(SLAB_KINDS).optional(),
  batch: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});
export type SlabFilterInput = z.infer<typeof slabFilterSchema>;
