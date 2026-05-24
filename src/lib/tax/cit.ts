import { Decimal, money, type DecimalInput } from "@/lib/decimal";

/**
 * Corporate income / profit tax (მოგების გადასახადი) — the Estonian model.
 * Tax is due only on a taxable event: distributed profit (dividends), expenses
 * unrelated to economic activity, free supplies/gifts, or over-cap representation
 * (Tax Code Art. 97). Retained/reinvested profit is NOT taxed.
 *
 * The base is grossed up: taxable base = amount ÷ 0.85 (Art. 97 §10), taxed at
 * 15% (Art. 98). Effective rate on the net amount ≈ 17.647%.
 *   e.g. a 10,000 GEL distribution → 10,000 ÷ 0.85 × 15% = 1,764.71 GEL tax.
 */
export interface ProfitTaxResult {
  taxableAmount: string; // the net amount distributed / spent
  grossedUpBase: string; // amount ÷ grossUpDivisor
  tax: string; // base × citRate
}

export function computeProfitTax(input: {
  taxableAmount: DecimalInput;
  citRate: DecimalInput;
  grossUpDivisor: DecimalInput;
}): ProfitTaxResult {
  const amount = new Decimal(input.taxableAmount);
  const divisor = new Decimal(input.grossUpDivisor);

  if (amount.lessThanOrEqualTo(0) || divisor.lessThanOrEqualTo(0)) {
    return {
      taxableAmount: money(amount.greaterThan(0) ? amount : new Decimal(0)).toString(),
      grossedUpBase: "0",
      tax: "0",
    };
  }

  const base = amount.div(divisor);
  const tax = base.mul(new Decimal(input.citRate).div(100));
  return {
    taxableAmount: money(amount).toString(),
    grossedUpBase: money(base).toString(),
    tax: money(tax).toString(),
  };
}
