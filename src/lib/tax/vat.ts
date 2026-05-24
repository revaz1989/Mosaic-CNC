import { Decimal, money, type DecimalInput } from "@/lib/decimal";

/**
 * VAT (დღგ) — rate 18% (Tax Code Art. 166), monthly period (Art. 167),
 * declared + paid by the 15th of the next month (Art. 168). Pure functions;
 * decimal.js throughout. Safe on client and server.
 */

/** VAT charged on a net (VAT-exclusive) amount. */
export function vatOnNet(net: DecimalInput, ratePercent: DecimalInput): string {
  const value = new Decimal(net).mul(new Decimal(ratePercent).div(100));
  return money(value).toString();
}

/** Split a VAT-inclusive (gross) amount into net + VAT components. */
export function extractVatFromGross(
  gross: DecimalInput,
  ratePercent: DecimalInput,
): { net: string; vat: string } {
  const rate = new Decimal(ratePercent).div(100);
  const grossDec = new Decimal(gross);
  const net = grossDec.div(new Decimal(1).add(rate));
  const vat = grossDec.minus(net);
  return { net: money(net).toString(), vat: money(vat).toString() };
}

export interface VatReturnResult {
  outputVat: string; // VAT collected on sales (incl. reverse-charge self-assessment)
  deductibleInputVat: string; // creditable VAT on purchases
  vatDue: string; // output − deductible; negative = credit carried forward
  refundable: boolean; // true when input VAT exceeds output VAT
}

/** Monthly VAT position: what you owe (or carry forward) for the period. */
export function computeVatReturn(input: {
  outputVat: DecimalInput;
  deductibleInputVat: DecimalInput;
}): VatReturnResult {
  const output = new Decimal(input.outputVat);
  const deductible = new Decimal(input.deductibleInputVat);
  const due = output.minus(deductible);
  return {
    outputVat: money(output).toString(),
    deductibleInputVat: money(deductible).toString(),
    vatDue: money(due).toString(),
    refundable: due.lessThan(0),
  };
}
