import { z } from "zod";

// Georgian tax parameters. Set once in Settings, used by the whole finance
// module. Every value is editable because rates change by law — nothing here is
// hard-coded in logic. Defaults cite the article they come from (see
// geotax/taxgeo.md). Re-verify with an accountant before filing.
export const taxSettingsSchema = z.object({
  currency: z.string().min(1).max(8).default("GEL"),
  vatRate: z.coerce.number().min(0).max(100).default(18), // Art. 166
  vatThreshold: z.coerce.number().nonnegative().default(100000), // Art. 165 (mandatory registration)
  citRate: z.coerce.number().min(0).max(100).default(15), // Art. 98
  citGrossUpDivisor: z.coerce.number().gt(0).lte(1).default(0.85), // Art. 97 §10 (base = amount / 0.85)
  dividendWhtRate: z.coerce.number().min(0).max(100).default(5), // Art. 130 (withheld at source)
  pitRate: z.coerce.number().min(0).max(100).default(20), // Art. 81 (salary)
  pensionEmployeeRate: z.coerce.number().min(0).max(100).default(2), // Law on Funded Pension
  pensionEmployerRate: z.coerce.number().min(0).max(100).default(2),
  propertyTaxRate: z.coerce.number().min(0).max(100).default(1), // Art. 202 (max for enterprises)
  representationCapPercent: z.coerce.number().min(0).max(100).default(1), // Art. 97 §1(d) — VERIFY
});
export type TaxSettings = z.infer<typeof taxSettingsSchema>;
