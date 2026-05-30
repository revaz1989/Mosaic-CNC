import { Decimal, money, type DecimalInput } from "@/lib/decimal";

/**
 * Property tax (ქონების გადასახადი) for an enterprise — annual, local tax of up
 * to 1% of the average annual book residual value of fixed assets
 * (Tax Code Art. 201–202). The rate is set by the municipality within that cap.
 *
 * BASE SEMANTICS (Art. 202 §1): the taxable value is the *average annual
 * residual book value* — the mean of the asset's book value at the start and
 * end of the calendar year.
 *
 * DEPRECIATION: when an asset has a declining-balance depreciation rate, the
 * residual value for a given year is derived from its cost and acquisition year
 * (see residualBookValue / averageResidualForYear), so multi-year property tax
 * tapers automatically. When the rate is 0 the asset keeps its manually entered
 * `bookValue`, which is then interpreted as the year's average (legacy mode).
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
 * Declining-balance residual value after `yearsElapsed` full years:
 *   residual = cost × (1 − rate/100) ^ yearsElapsed, clamped to ≥ 0.
 * yearsElapsed < 0 (asset not yet acquired) → 0.
 */
export function residualBookValue(
  cost: DecimalInput,
  ratePercent: DecimalInput,
  yearsElapsed: number,
): Decimal {
  if (yearsElapsed < 0) return new Decimal(0);
  const retained = new Decimal(1).minus(new Decimal(ratePercent).div(100));
  const factor = retained.lessThan(0)
    ? new Decimal(0)
    : retained.pow(yearsElapsed);
  const residual = new Decimal(cost).mul(factor);
  return residual.lessThan(0) ? new Decimal(0) : residual;
}

/**
 * Average residual book value across a calendar year for a depreciating asset
 * (Art. 202 §1 start/end-of-year average). The acquisition year is treated as
 * fully held (start = cost, end = one year's depreciation) — conservative, and
 * it avoids needing the exact acquisition month.
 */
export function averageResidualForYear(input: {
  cost: DecimalInput;
  ratePercent: DecimalInput;
  acquiredYear: number;
  year: number;
}): Decimal {
  const elapsed = input.year - input.acquiredYear;
  if (elapsed < 0) return new Decimal(0); // not yet owned this year
  const start = residualBookValue(input.cost, input.ratePercent, elapsed);
  const end = residualBookValue(input.cost, input.ratePercent, elapsed + 1);
  return start.add(end).div(2);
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
