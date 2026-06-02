import { describe, expect, it } from "vitest";
import {
  accountingPeriod,
  accountingPeriodRange,
  allocateChessStatement,
  hasExactlyOneSide,
  ledgerTotals,
  normalBalanceAmount,
  signedNormalBalanceAmount,
} from "@/lib/accounting/accounting-core";

describe("accountingPeriod", () => {
  it("formats UTC dates as YYYY-MM", () => {
    expect(accountingPeriod(new Date("2026-06-01T12:00:00.000Z"))).toBe("2026-06");
  });

  it("returns exact UTC month boundaries", () => {
    const range = accountingPeriodRange("2026-02");
    expect(range.startDate.toISOString()).toBe("2026-02-01T00:00:00.000Z");
    expect(range.endDate.toISOString()).toBe("2026-02-28T23:59:59.999Z");
  });
});

describe("ledgerTotals", () => {
  it("detects a balanced entry", () => {
    expect(
      ledgerTotals([
        { debit: "1180", credit: 0 },
        { debit: 0, credit: "1000" },
        { debit: 0, credit: "180" },
      ]),
    ).toEqual({ debit: "1180", credit: "1180", difference: "0", balanced: true });
  });

  it("detects an unbalanced entry", () => {
    expect(ledgerTotals([{ debit: 10 }, { credit: 9.99 }]).balanced).toBe(false);
  });
});

describe("hasExactlyOneSide", () => {
  it("allows exactly one positive side", () => {
    expect(hasExactlyOneSide({ debit: 1, credit: 0 })).toBe(true);
    expect(hasExactlyOneSide({ debit: 0, credit: 1 })).toBe(true);
    expect(hasExactlyOneSide({ debit: 1, credit: 1 })).toBe(false);
    expect(hasExactlyOneSide({ debit: 0, credit: 0 })).toBe(false);
  });
});

describe("normalBalanceAmount", () => {
  it("returns debit or credit normal balances", () => {
    expect(normalBalanceAmount("DEBIT", 120, 20)).toBe("100");
    expect(normalBalanceAmount("CREDIT", 120, 20)).toBe("-100");
    expect(normalBalanceAmount("CREDIT", 20, 120)).toBe("100");
  });

  it("returns signed Decimal balances for running account cards", () => {
    expect(signedNormalBalanceAmount("DEBIT", 120, 20).toString()).toBe("100");
    expect(signedNormalBalanceAmount("CREDIT", 20, 120).toString()).toBe("100");
  });
});

describe("allocateChessStatement", () => {
  it("pairs one debit account with multiple credit accounts", () => {
    expect(
      allocateChessStatement([
        {
          lines: [
            { accountCode: "1100", debit: "100" },
            { accountCode: "4000", credit: "60" },
            { accountCode: "2100", credit: "40" },
          ],
        },
      ]),
    ).toEqual([
      { debitAccountCode: "1100", creditAccountCode: "4000", amount: "60" },
      { debitAccountCode: "1100", creditAccountCode: "2100", amount: "40" },
    ]);
  });

  it("allocates proportionally across many debit and credit lines", () => {
    expect(
      allocateChessStatement([
        {
          lines: [
            { accountCode: "5100", debit: "70" },
            { accountCode: "2110", debit: "30" },
            { accountCode: "2000", credit: "100" },
          ],
        },
      ]),
    ).toEqual([
      { debitAccountCode: "5100", creditAccountCode: "2000", amount: "70" },
      { debitAccountCode: "2110", creditAccountCode: "2000", amount: "30" },
    ]);
  });
});
