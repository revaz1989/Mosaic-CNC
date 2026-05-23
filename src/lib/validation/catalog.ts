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

export const createGroupSchema = z.object({
  name: z.string().max(200).nullish(),
  materialId: z.string().min(1).nullish(),
  supplierId: z.string().min(1).nullish(),
  batchCode: z.string().max(100).nullish(),
  notes: z.string().max(2000).nullish(),
});
export type CreateGroupInput = z.infer<typeof createGroupSchema>;
