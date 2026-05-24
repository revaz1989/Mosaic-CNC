import { Decimal, money, type DecimalInput } from "@/lib/decimal";
import { computeProfitTax } from "./cit";

/**
 * Dividend distribution — combines the company-level profit tax (CIT, grossed
 * up, Art. 97/98) with the dividend withholding tax at source (Art. 130):
 *   - 5% withheld when paid to an individual or a non-resident.
 *   - 0% (and no CIT at distribution) when paid to a Georgian company
 *     (Art. 98¹ §2(c) + Art. 130 §2) — avoids cascade.
 *   - 0% withholding for the State (Art. 130 §6).
 * This powers the owner's "how much will I owe if I pay myself X?" planner.
 */
export type DividendRecipient =
  | "INDIVIDUAL_RESIDENT"
  | "NON_RESIDENT"
  | "GE_COMPANY"
  | "STATE";

export interface DividendResult {
  netDividend: string;
  withholdingTax: string; // withheld from the recipient
  profitTax: string; // company-level CIT (grossed up)
  recipientReceives: string; // net − withholding
  totalTaxCost: string; // withholding + profitTax
  totalCashOut: string; // netDividend + profitTax (cash leaving the company)
  warnings: string[]; // i18n keys
}

export function computeDividend(input: {
  netDividend: DecimalInput;
  recipientType: DividendRecipient;
  citRate: DecimalInput;
  grossUpDivisor: DecimalInput;
  dividendWhtRate: DecimalInput;
}): DividendResult {
  const net = new Decimal(input.netDividend);
  const warnings: string[] = [];

  const whtApplies =
    input.recipientType === "INDIVIDUAL_RESIDENT" ||
    input.recipientType === "NON_RESIDENT";
  const citExempt = input.recipientType === "GE_COMPANY";

  if (input.recipientType === "NON_RESIDENT") {
    warnings.push("tax.warnDividendTreaty");
  }

  const withholding =
    whtApplies && net.greaterThan(0)
      ? net.mul(new Decimal(input.dividendWhtRate).div(100))
      : new Decimal(0);

  const profitTax = citExempt
    ? new Decimal(0)
    : new Decimal(
        computeProfitTax({
          taxableAmount: net,
          citRate: input.citRate,
          grossUpDivisor: input.grossUpDivisor,
        }).tax,
      );

  const recipientReceives = net.minus(withholding);
  const totalTaxCost = withholding.add(profitTax);
  const totalCashOut = net.add(profitTax);

  return {
    netDividend: money(net).toString(),
    withholdingTax: money(withholding).toString(),
    profitTax: money(profitTax).toString(),
    recipientReceives: money(recipientReceives).toString(),
    totalTaxCost: money(totalTaxCost).toString(),
    totalCashOut: money(totalCashOut).toString(),
    warnings,
  };
}
