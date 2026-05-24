import { Decimal, money, type DecimalInput } from "@/lib/decimal";

/**
 * Management profit (P&L) — revenue minus expenses. This answers "how much did
 * the business actually make?" It is NOT a tax base: under the Estonian model
 * profit tax is only triggered on distribution (see cit.ts). Use this for the
 * owner's reporting, not for computing CIT.
 */
export interface ManagementProfitResult {
  revenueNet: string;
  expenseNet: string;
  grossProfit: string;
  marginPercent: string;
}

export function computeManagementProfit(input: {
  revenueNet: DecimalInput;
  expenseNet: DecimalInput;
}): ManagementProfitResult {
  const revenue = new Decimal(input.revenueNet);
  const expense = new Decimal(input.expenseNet);
  const profit = revenue.minus(expense);
  const margin = revenue.greaterThan(0)
    ? profit.div(revenue).mul(100)
    : new Decimal(0);

  return {
    revenueNet: money(revenue).toString(),
    expenseNet: money(expense).toString(),
    grossProfit: money(profit).toString(),
    marginPercent: margin.toDecimalPlaces(2).toString(),
  };
}
