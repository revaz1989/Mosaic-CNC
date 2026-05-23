import Decimal from "decimal.js";

export { Decimal };

export type DecimalInput = Decimal.Value;

/**
 * Convert square millimeters (width * height in mm) to square meters,
 * rounded to 4 decimal places. Stone slab dimensions are stored in mm,
 * areas in m².
 */
export function areaM2(widthMm: DecimalInput, heightMm: DecimalInput): Decimal {
  return new Decimal(widthMm).mul(heightMm).div(1_000_000).toDecimalPlaces(4);
}

/**
 * Cost per square meter = total cost / original area (m²).
 * Returns 0 when area is 0 to avoid division by zero.
 */
export function costPerM2(
  costAmount: DecimalInput,
  originalAreaM2Value: DecimalInput,
): Decimal {
  const area = new Decimal(originalAreaM2Value);
  if (area.isZero() || area.isNegative()) {
    return new Decimal(0);
  }
  return new Decimal(costAmount).div(area).toDecimalPlaces(2);
}

/** Round a value to a money scale (2 dp). */
export function money(value: DecimalInput): Decimal {
  return new Decimal(value).toDecimalPlaces(2);
}

/** Round a value to an area scale (4 dp). */
export function area(value: DecimalInput): Decimal {
  return new Decimal(value).toDecimalPlaces(4);
}

/** Serialize a Decimal-like value to a plain string for JSON/DTOs. */
export function toDecimalString(value: DecimalInput): string {
  return new Decimal(value).toString();
}
