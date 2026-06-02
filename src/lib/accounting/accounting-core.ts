import { Decimal, money } from "@/lib/decimal";

export const BASE_CURRENCY = "GEL";

export interface LedgerLineInput {
  debit?: Decimal.Value | null;
  credit?: Decimal.Value | null;
}

export interface LedgerTotals {
  debit: string;
  credit: string;
  difference: string;
  balanced: boolean;
}

export interface ChessPostingLine {
  accountCode: string;
  debit?: Decimal.Value | null;
  credit?: Decimal.Value | null;
}

export interface ChessPostingEntry {
  lines: ChessPostingLine[];
}

export interface ChessAllocation {
  debitAccountCode: string;
  creditAccountCode: string;
  amount: string;
}

export function accountingPeriod(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function accountingPeriodRange(period: string): {
  startDate: Date;
  endDate: Date;
} {
  const [year, month] = period.split("-").map(Number);
  const startDate = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
  const endDate = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
  return { startDate, endDate };
}

export function isAccountingPeriod(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function ledgerLineAmount(value: Decimal.Value | null | undefined): Decimal {
  return money(value ?? 0);
}

export function ledgerTotals(lines: LedgerLineInput[]): LedgerTotals {
  const debit = lines.reduce(
    (sum, line) => sum.add(ledgerLineAmount(line.debit)),
    new Decimal(0),
  );
  const credit = lines.reduce(
    (sum, line) => sum.add(ledgerLineAmount(line.credit)),
    new Decimal(0),
  );
  const roundedDebit = money(debit);
  const roundedCredit = money(credit);
  const difference = money(roundedDebit.minus(roundedCredit));
  return {
    debit: roundedDebit.toString(),
    credit: roundedCredit.toString(),
    difference: difference.toString(),
    balanced: difference.isZero(),
  };
}

export function hasExactlyOneSide(line: LedgerLineInput): boolean {
  const debit = ledgerLineAmount(line.debit);
  const credit = ledgerLineAmount(line.credit);
  return debit.greaterThan(0) !== credit.greaterThan(0);
}

export function normalBalanceAmount(
  normalBalance: "DEBIT" | "CREDIT",
  debit: Decimal.Value,
  credit: Decimal.Value,
): string {
  const debitAmount = money(debit);
  const creditAmount = money(credit);
  return (normalBalance === "DEBIT"
    ? debitAmount.minus(creditAmount)
    : creditAmount.minus(debitAmount)
  )
    .toDecimalPlaces(2)
    .toString();
}

export function signedNormalBalanceAmount(
  normalBalance: "DEBIT" | "CREDIT",
  debit: Decimal.Value,
  credit: Decimal.Value,
): Decimal {
  const debitAmount = money(debit);
  const creditAmount = money(credit);
  return normalBalance === "DEBIT"
    ? debitAmount.minus(creditAmount)
    : creditAmount.minus(debitAmount);
}

export function allocateChessStatement(
  entries: ChessPostingEntry[],
): ChessAllocation[] {
  const allocations: ChessAllocation[] = [];

  for (const entry of entries) {
    const debits = entry.lines
      .map((line) => ({ ...line, amount: ledgerLineAmount(line.debit) }))
      .filter((line) => line.amount.greaterThan(0));
    const credits = entry.lines
      .map((line) => ({ ...line, amount: ledgerLineAmount(line.credit) }))
      .filter((line) => line.amount.greaterThan(0));
    const totalDebit = debits.reduce((sum, line) => sum.add(line.amount), new Decimal(0));
    if (totalDebit.lessThanOrEqualTo(0) || credits.length === 0) continue;

    for (const debitLine of debits) {
      for (const creditLine of credits) {
        const amount = money(debitLine.amount.mul(creditLine.amount).div(totalDebit));
        if (amount.greaterThan(0)) {
          allocations.push({
            debitAccountCode: debitLine.accountCode,
            creditAccountCode: creditLine.accountCode,
            amount: amount.toString(),
          });
        }
      }
    }
  }

  return allocations;
}
