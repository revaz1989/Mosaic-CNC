import { Decimal, money, type DecimalInput } from "@/lib/decimal";

/**
 * Property tax (ქონების გადასახადი) for an enterprise — annual, local tax of up
 * to 1% of the average annual book residual value of fixed assets
 * (Tax Code Art. 201–202). The rate is set by the municipality within that cap.
 *
 * BASE SEMANTICS (Art. 202 §1): the taxable value is the *average annual
 * residual book value* — the mean of the asset's book value at the start and
 * end of the calendar year. The data model stores a single `bookValue` per
 * asset, which is therefore interpreted as that average (the asset form labels
 * it accordingly). `averageAnnualBookValue()` is provided for callers that have
 * both endpoints. NOTE: automatic year-over-year depreciation is not modelled —
 * the user enters the current average each year; that is a known follow-up.
 *
 * REAL-ESTATE UPLIFT (Art. 202 §1 ა–დ): for *real estate only*, the base is
 * multiplied by an acquisition-era factor (see realEstateMultiplier). The §2
 * revaluation/audited-financials and state-enterprise exemptions are not
 * modelled (rare for an SME workshop).
 */

/** Average of the asset book value at the start and end of the year. */
export function averageAnnualBookValue(
  startValue: DecimalInput,
  endValue: DecimalInput,
): string {
  return money(new Decimal(startValue).add(endValue).div(2)).toString();
}

/**
 * Art. 202 §1 acquisition-era uplift for REAL ESTATE only:
 *   ა) before 2000        → ×3
 *   ბ) 2000–2003          → ×2
 *   გ) 2004               → ×1.5
 *   დ) unknown year       → ×3 (same as „ა")
 * Assets acquired from 2005 on have no uplift (×1).
 */
export function realEstateMultiplier(
  acquiredYear: number | null | undefined,
): Decimal {
  if (acquiredYear == null || !Number.isFinite(acquiredYear)) {
    return new Decimal(3); // დ) no acquisition info
  }
  if (acquiredYear < 2000) return new Decimal(3); // ა)
  if (acquiredYear < 2004) return new Decimal(2); // ბ) 2000–2003
  if (acquiredYear === 2004) return new Decimal("1.5"); // გ)
  return new Decimal(1); // 2005+ → no uplift
}

export function computePropertyTax(input: {
  averageAnnualBookValue: DecimalInput;
  ratePercent: DecimalInput;
}): string {
  const base = new Decimal(input.averageAnnualBookValue);
  if (base.lessThanOrEqualTo(0)) return "0";
  return money(base.mul(new Decimal(input.ratePercent).div(100))).toString();
}
