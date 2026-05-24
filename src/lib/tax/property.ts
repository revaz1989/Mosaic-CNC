import { Decimal, money, type DecimalInput } from "@/lib/decimal";

/**
 * Property tax (ქონების გადასახადი) for an enterprise — annual, local tax of up
 * to 1% of the average annual book residual value of fixed assets
 * (Tax Code Art. 201–202). The rate is set by the municipality within that cap.
 */

/** Average of the asset book value at the start and end of the year. */
export function averageAnnualBookValue(
  startValue: DecimalInput,
  endValue: DecimalInput,
): string {
  return money(new Decimal(startValue).add(endValue).div(2)).toString();
}

export function computePropertyTax(input: {
  averageAnnualBookValue: DecimalInput;
  ratePercent: DecimalInput;
}): string {
  const base = new Decimal(input.averageAnnualBookValue);
  if (base.lessThanOrEqualTo(0)) return "0";
  return money(base.mul(new Decimal(input.ratePercent).div(100))).toString();
}
