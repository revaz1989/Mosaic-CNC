import { describe, expect, it, vi } from "vitest";
import {
  buildAccountingExportFilename,
  createAccountingExportWorkbook,
  parseAccountingExportLocale,
  parseAccountingExportRange,
  type AccountingExportData,
} from "@/server/services/accounting-export.service";

vi.mock("@/lib/db", () => ({ prisma: {} }));

const entryDate = new Date("2026-01-10T00:00:00.000Z");
const receivableAccount = {
  id: "acct_1100",
  code: "1100",
  name: "Accounts receivable",
  nameI18n: { en: "Accounts receivable", ka: "დებიტორული დავალიანება" },
  normalBalance: "DEBIT",
};
const revenueAccount = {
  id: "acct_4000",
  code: "4000",
  name: "Sales revenue",
  nameI18n: { en: "Sales revenue", ka: "რეალიზაციის შემოსავალი" },
  normalBalance: "CREDIT",
};

describe("parseAccountingExportRange", () => {
  it("accepts an empty range as all periods", () => {
    const parsed = parseAccountingExportRange(new URLSearchParams());
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.range.label).toBe("all-periods");
      expect(parsed.range.from).toBeUndefined();
      expect(parsed.range.to).toBeUndefined();
    }
  });

  it("rejects invalid and reversed dates", () => {
    expect(parseAccountingExportRange(new URLSearchParams("from=2026-99-01")).ok).toBe(false);
    expect(
      parseAccountingExportRange(new URLSearchParams("from=2026-02-01&to=2026-01-01")).ok,
    ).toBe(false);
  });

  it("parses export locale and builds range-aware filenames", () => {
    expect(parseAccountingExportLocale(new URLSearchParams("locale=ka"))).toBe("ka");
    expect(parseAccountingExportLocale(new URLSearchParams("locale=de"))).toBe("en");
    const parsed = parseAccountingExportRange(
      new URLSearchParams("from=2026-01-01&to=2026-01-31"),
    );
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(
        buildAccountingExportFilename(
          parsed.range,
          new Date("2026-02-01T00:00:00.000Z"),
        ),
      ).toBe("accounting-reports-2026-01-01_to_2026-01-31-2026-02-01.xlsx");
    }
  });

  it("parses selected export sections", () => {
    const parsed = parseAccountingExportRange(
      new URLSearchParams("sections=trialBalance,chess,unknown"),
    );
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.range.sections).toEqual(["trialBalance", "chess"]);
    }
  });
});

describe("createAccountingExportWorkbook", () => {
  it("builds every accountant handoff sheet with report totals", () => {
    const data = {
      trialBalance: {
        rows: [
          {
            account: receivableAccount,
            debit: "1180",
            credit: "0",
            balance: "1180",
          },
          {
            account: revenueAccount,
            debit: "0",
            credit: "1180",
            balance: "1180",
          },
        ],
        totals: { debit: "1180", credit: "1180", difference: "0", balanced: true },
      },
      generalLedger: {
        rows: [
          {
            id: "line_debit",
            account: receivableAccount,
            entry: {
              date: entryDate,
              entryNumber: "JRN-26-000001",
              sourceType: "REVENUE",
              sourceNumber: "REV-1",
              memo: "Sale",
            },
            description: "Customer invoice",
            debit: "1180",
            credit: "0",
            currencyCode: "USD",
            foreignDebit: "400",
            foreignCredit: "0",
            exchangeRate: "2.95",
          },
          {
            id: "line_credit",
            account: revenueAccount,
            entry: {
              date: entryDate,
              entryNumber: "JRN-26-000001",
              sourceType: "REVENUE",
              sourceNumber: "REV-1",
              memo: "Sale",
            },
            description: "Customer invoice",
            debit: "0",
            credit: "1180",
            currencyCode: "USD",
            foreignDebit: "0",
            foreignCredit: "400",
            exchangeRate: "2.95",
          },
        ],
        totals: { debit: "1180", credit: "1180", difference: "0", balanced: true },
      },
      accountCards: [
        {
          account: receivableAccount,
          openingBalance: "0",
          rows: [
            {
              id: "line_debit",
              entry: {
                date: entryDate,
                entryNumber: "JRN-26-000001",
                sourceType: "REVENUE",
                sourceNumber: "REV-1",
                memo: "Sale",
              },
              description: "Customer invoice",
              debit: "1180",
              credit: "0",
              currencyCode: "USD",
              foreignDebit: "400",
              foreignCredit: "0",
              exchangeRate: "2.95",
              runningBalance: "1180",
            },
          ],
          totals: { debit: "1180", credit: "0", difference: "1180", balanced: false },
          closingBalance: "1180",
        },
      ],
      journalOrders: [
        { sourceType: "REVENUE", entryCount: 1, debit: "1180", credit: "1180" },
      ],
      chess: {
        creditAccounts: [revenueAccount],
        rows: [
          {
            debitAccount: receivableAccount,
            cells: [{ creditAccountCode: "4000", amount: "1180" }],
            total: "1180",
          },
        ],
      },
    } as unknown as AccountingExportData;

    const workbook = createAccountingExportWorkbook(
      data,
      {
        from: new Date("2026-01-01T00:00:00.000Z"),
        to: new Date("2026-01-31T23:59:59.999Z"),
        fromText: "2026-01-01",
        toText: "2026-01-31",
        label: "2026-01-01 - 2026-01-31",
      },
      new Date("2026-02-01T00:00:00.000Z"),
      "en",
    );

    expect(workbook.getWorksheet("Summary")).toBeDefined();
    expect(workbook.getWorksheet("Trial balance")).toBeDefined();
    expect(workbook.getWorksheet("General ledger")).toBeDefined();
    expect(workbook.getWorksheet("Account cards")).toBeDefined();
    expect(workbook.getWorksheet("Journal orders")).toBeDefined();
    expect(workbook.getWorksheet("Chess statement")).toBeDefined();
    expect(workbook.getWorksheet("Export info")).toBeDefined();

    const trial = workbook.getWorksheet("Trial balance");
    expect(trial?.getCell("A2").value).toBe("1100");
    expect(trial?.getCell("C4").value).toBe(1180);
    expect(trial?.getCell("D4").value).toBe(1180);
    expect(trial?.getCell("E4").value).toBe(0);

    const ledger = workbook.getWorksheet("General ledger");
    expect(ledger?.getCell("B2").value).toBe("JRN-26-000001");
    expect(ledger?.getCell("C2").value).toBe("Revenue");
    expect(ledger?.getCell("H2").value).toBe("USD");
    expect(ledger?.getCell("I2").value).toBe(2.95);
    expect(ledger?.getCell("J2").value).toBe(400);
    expect(ledger?.getCell("L2").value).toBe(1180);
    expect(ledger?.getCell("F4").value).toBe("Totals");
    expect(ledger?.getCell("L4").value).toBe(1180);

    const card = workbook.getWorksheet("Account cards");
    expect(card?.getCell("A2").value).toBe("Movement");
    expect(card?.getCell("B2").value).toBe("1100");
    expect(card?.getCell("I2").value).toBe("USD");
    expect(card?.getCell("K2").value).toBe(400);
    expect(card?.getCell("O2").value).toBe(1180);
    expect(card?.getCell("A3").value).toBe("Totals");
    expect(card?.getCell("Q3").value).toBe(1180);

    const info = workbook.getWorksheet("Export info");
    expect(info?.getCell("B2").value).toBe("2026-01-01 - 2026-01-31");

    const georgianWorkbook = createAccountingExportWorkbook(
      data,
      {
        from: new Date("2026-01-01T00:00:00.000Z"),
        to: new Date("2026-01-31T23:59:59.999Z"),
        fromText: "2026-01-01",
        toText: "2026-01-31",
        label: "2026-01-01 - 2026-01-31",
      },
      new Date("2026-02-01T00:00:00.000Z"),
      "ka",
    );
    expect(georgianWorkbook.getWorksheet("შეჯამება")).toBeDefined();
    const georgianTrial = georgianWorkbook.getWorksheet("ბრუნვითი ბალანსი");
    expect(georgianTrial?.getCell("A1").value).toBe("კოდი");
    expect(georgianTrial?.getCell("B2").value).toBe("დებიტორული დავალიანება");
  });
  it("omits report worksheets that are not selected", () => {
    const workbook = createAccountingExportWorkbook(
      {
        trialBalance: {
          rows: [],
          totals: { debit: "0", credit: "0", difference: "0", balanced: true },
        },
        generalLedger: {
          rows: [],
          totals: { debit: "0", credit: "0", difference: "0", balanced: true },
        },
        accountCards: [],
        journalOrders: [],
        chess: { creditAccounts: [], rows: [] },
      } as unknown as AccountingExportData,
      {
        label: "all-periods",
        sections: ["trialBalance", "generalLedger"],
      },
      new Date("2026-02-01T00:00:00.000Z"),
      "en",
    );

    expect(workbook.getWorksheet("Summary")).toBeDefined();
    expect(workbook.getWorksheet("Trial balance")).toBeDefined();
    expect(workbook.getWorksheet("General ledger")).toBeDefined();
    expect(workbook.getWorksheet("Account cards")).toBeUndefined();
    expect(workbook.getWorksheet("Journal orders")).toBeUndefined();
    expect(workbook.getWorksheet("Chess statement")).toBeUndefined();
    expect(workbook.getWorksheet("Export info")).toBeDefined();
  });
});
