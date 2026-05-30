import { z } from "zod";

/** One bank account printed in the invoice "Payment details" block. */
export const bankAccountSchema = z.object({
  label: z.string().max(60).default(""), // optional, e.g. "GEL" / "ლარის ანგარიში"
  bankName: z.string().max(200).default(""), // e.g. JSC TBC Bank
  swift: z.string().max(20).default(""), // bank code / SWIFT, e.g. TBCBGE22
  iban: z.string().max(60).default(""), // e.g. GE31TB...
});
export type BankAccount = z.infer<typeof bankAccountSchema>;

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
  // A company can publish several accounts (e.g. one per bank/currency).
  bankAccounts: z.array(bankAccountSchema).max(10).default([]),
  // Legacy single-account fields, kept so older stored profiles still parse and
  // migrate forward via resolveBankAccounts(). No longer edited directly.
  bankName: z.string().max(200).default(""),
  iban: z.string().max(60).default(""),
  swift: z.string().max(20).default(""),
  vatPayer: z.boolean().default(false),
  vatRate: z.coerce.number().min(0).max(100).default(18),
});
export type CompanyProfile = z.infer<typeof companyProfileSchema>;

/**
 * Accounts to show on an invoice. Prefers the bankAccounts list; if it is empty
 * but the legacy single-account fields are set, surfaces those as one account so
 * existing profiles keep working. Blank rows are dropped.
 */
export function resolveBankAccounts(profile: CompanyProfile): BankAccount[] {
  const list = profile.bankAccounts.filter(
    (a) => a.iban.trim() !== "" || a.bankName.trim() !== "",
  );
  if (list.length > 0) return list;
  if (profile.iban.trim() !== "" || profile.bankName.trim() !== "") {
    return [
      {
        label: "",
        bankName: profile.bankName,
        swift: profile.swift,
        iban: profile.iban,
      },
    ];
  }
  return [];
}
