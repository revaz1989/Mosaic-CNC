import { describe, expect, it, vi } from "vitest";
import { Decimal } from "@/lib/decimal";
import {
  buildJournalEntryWhere,
  buildManualJournalLineData,
  buildOpeningBalanceJournalInput,
  OPENING_BALANCE_SOURCE_TYPE,
  openingBalanceSourceId,
} from "@/server/services/accounting.service";

vi.mock("@/lib/db", () => ({ prisma: {} }));

describe("opening balance journal input", () => {
  it("uses a stable source id and default source number for the opening date", () => {
    const date = new Date("2026-01-01T00:00:00.000Z");
    expect(openingBalanceSourceId(date)).toBe("opening-2026-01-01");

    const input = buildOpeningBalanceJournalInput(
      {
        date,
        memo: undefined,
        sourceNumber: undefined,
        lines: [
          { accountId: "cash", debit: 1000, credit: 0 },
          { accountId: "equity", debit: 0, credit: 1000 },
        ],
      },
      new Map([
        ["cash", { code: "1000" }],
        ["equity", { code: "3000" }],
      ]),
    );

    expect(input.sourceType).toBe(OPENING_BALANCE_SOURCE_TYPE);
    expect(input.sourceId).toBe("opening-2026-01-01");
    expect(input.sourceNumber).toBe("OPENING-2026-01-01");
    expect(input.memo).toBe("Opening balances");
    expect(input.lines).toEqual([
      {
        accountCode: "1000",
        description: "Opening balance",
        debit: 1000,
        credit: 0,
        projectId: undefined,
      },
      {
        accountCode: "3000",
        description: "Opening balance",
        debit: 0,
        credit: 1000,
        projectId: undefined,
      },
    ]);
  });

  it("preserves explicit memo, source number, and line descriptions", () => {
    const input = buildOpeningBalanceJournalInput(
      {
        date: new Date("2026-05-15T00:00:00.000Z"),
        memo: "Owner-approved opening balances",
        sourceNumber: "OB-2026",
        lines: [
          { accountId: "inventory", description: "Stone stock", debit: 2500, credit: 0 },
          { accountId: "equity", description: "Opening equity", debit: 0, credit: 2500 },
        ],
      },
      new Map([
        ["inventory", { code: "1200" }],
        ["equity", { code: "3000" }],
      ]),
    );

    expect(input.sourceNumber).toBe("OB-2026");
    expect(input.memo).toBe("Owner-approved opening balances");
    expect(input.lines.map((line) => line.description)).toEqual([
      "Stone stock",
      "Opening equity",
    ]);
  });
});

describe("manual journal currency conversion", () => {
  it("keeps foreign amounts and converts ledger amounts to GEL", () => {
    expect(
      buildManualJournalLineData(
        {
          accountId: "cash",
          debit: 100,
          credit: 0,
        },
        "USD",
        new Decimal("2.7"),
        false,
      ),
    ).toEqual({
      accountId: "cash",
      projectId: null,
      description: null,
      debit: "270",
      credit: "0",
      currencyCode: "USD",
      foreignDebit: "100",
      foreignCredit: "0",
      exchangeRate: "2.7",
    });
  });

  it("does not duplicate foreign amounts for the base currency", () => {
    expect(
      buildManualJournalLineData(
        {
          accountId: "equity",
          description: "Owner capital",
          debit: 0,
          credit: 100,
        },
        "GEL",
        new Decimal(1),
        true,
      ),
    ).toEqual({
      accountId: "equity",
      projectId: null,
      description: "Owner capital",
      debit: "0",
      credit: "100",
      currencyCode: "GEL",
      foreignDebit: null,
      foreignCredit: null,
      exchangeRate: "1",
    });
  });
});

describe("journal entry filters", () => {
  it("filters by account, debit side, and amount range on the same line", () => {
    expect(
      buildJournalEntryWhere({
        accountId: "acct_1100_ar",
        side: "debit",
        amountMin: 100,
        amountMax: 200,
        page: 1,
        pageSize: 50,
      }),
    ).toEqual({
      AND: [
        {
          lines: {
            some: {
              AND: [
                { accountId: "acct_1100_ar" },
                { debit: { gte: "100", lte: "200" } },
              ],
            },
          },
        },
      ],
    });
  });

  it("filters by amount on either debit or credit when side is any", () => {
    expect(
      buildJournalEntryWhere({
        side: "any",
        amountMin: 50,
        page: 1,
        pageSize: 50,
      }),
    ).toEqual({
      AND: [
        {
          lines: {
            some: {
              AND: [{ OR: [{ debit: { gte: "50" } }, { credit: { gte: "50" } }] }],
            },
          },
        },
      ],
    });
  });

  it("combines date, source, status, currency, and text search filters", () => {
    const where = buildJournalEntryWhere({
      q: "invoice",
      from: "2026-01-01",
      to: "2026-01-31",
      sourceType: "REVENUE_ENTRY",
      sourceNumber: "INV-26",
      currencyCode: "gel",
      status: "POSTED",
      side: "any",
      page: 1,
      pageSize: 50,
    });

    expect(where.AND).toEqual(
      expect.arrayContaining([
        {
          date: {
            gte: new Date("2026-01-01T00:00:00.000Z"),
            lte: new Date("2026-01-31T23:59:59.999Z"),
          },
        },
        { status: "POSTED" },
        { sourceType: "REVENUE_ENTRY" },
        { sourceNumber: { contains: "INV-26", mode: "insensitive" } },
        { currencyCode: "GEL" },
      ]),
    );
    expect(JSON.stringify(where)).toContain("entryNumber");
    expect(JSON.stringify(where)).toContain("account");
  });
});
