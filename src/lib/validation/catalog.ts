import { z } from "zod";

export const createMaterialSchema = z.object({
  type: z.string().min(1).max(100),
  name: z.string().min(1).max(200),
  color: z.string().max(200).nullish(),
  finish: z.string().max(200).nullish(),
  isMetal: z.boolean().default(false),
  notes: z.string().max(2000).nullish(),
});
export type CreateMaterialInput = z.infer<typeof createMaterialSchema>;

export const createSupplierSchema = z.object({
  name: z.string().min(1).max(200),
  phone: z.string().max(50).nullish(),
  email: z.string().email().max(200).nullish(),
  address: z.string().max(500).nullish(),
  notes: z.string().max(2000).nullish(),
});
export type CreateSupplierInput = z.infer<typeof createSupplierSchema>;

export const updateSupplierSchema = createSupplierSchema.extend({
  editNote: z.string().trim().min(1).max(2000),
});
export type UpdateSupplierInput = z.infer<typeof updateSupplierSchema>;

export const createGroupSchema = z.object({
  name: z.string().max(200).nullish(),
  materialId: z.string().min(1).nullish(),
  supplierId: z.string().min(1).nullish(),
  batchCode: z.string().max(100).nullish(),
  notes: z.string().max(2000).nullish(),
});
export type CreateGroupInput = z.infer<typeof createGroupSchema>;

export const CONSUMABLE_UNITS = ["KG", "LITER", "METER", "M2", "PIECE"] as const;

export const createConsumableSchema = z.object({
  name: z.string().min(1).max(200),
  unit: z.enum(CONSUMABLE_UNITS).default("PIECE"),
  unitCost: z.coerce.number().nonnegative(),
  currency: z.string().min(1).max(8).default("GEL"),
  notes: z.string().max(2000).nullish(),
});
export type CreateConsumableInput = z.infer<typeof createConsumableSchema>;
