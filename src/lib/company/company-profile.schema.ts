import { z } from "zod";

/**
 * Seller identity + payment details printed on invoices/quotes. Stored as one
 * AppSetting row ("companyProfile"). Defaults are intentionally blank so no real
 * tax-ID / bank details ever live in source control — the workshop enters them
 * once on Settings → Company.
 */
export const companyProfileSchema = z.object({
  legalName: z.string().max(200).default(""), // e.g. შპს პიეტრა დურა
  legalNameEn: z.string().max(200).default(""), // e.g. LTD PIETRA DURA
  taxId: z.string().max(50).default(""), // საიდენტიფიკაციო კოდი
  address: z.string().max(300).default(""),
  phone: z.string().max(50).default(""),
  email: z.string().max(120).default(""),
  website: z.string().max(120).default(""),
  bankName: z.string().max(200).default(""),
  iban: z.string().max(60).default(""),
  swift: z.string().max(20).default(""),
  vatPayer: z.boolean().default(false),
  vatRate: z.coerce.number().min(0).max(100).default(18),
});
export type CompanyProfile = z.infer<typeof companyProfileSchema>;
