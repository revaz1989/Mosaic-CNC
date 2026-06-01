import { describe, expect, it, vi } from "vitest";
import { Decimal } from "@/lib/decimal";
import { taxSettingsSchema } from "@/lib/tax/tax-settings.schema";
import {
  createFinanceExportWorkbook,
  parseFinanceExportRange,
  type FinanceExportData,
} from "@/server/services/finance-export.service";

vi.mock("@/lib/db", () => ({ prisma: {} }));

describe("parseFinanceExportRange", () => {
  it("accepts an empty range as all periods", () => {
    const parsed = parseFinanceExportRange(new URLSearchParams());
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.range.label).toBe("ყველა პერიოდი");
      expect(parsed.range.from).toBeUndefined();
      expect(parsed.range.to).toBeUndefined();
    }
  });

  it("rejects invalid and reversed dates", () => {
    expect(parseFinanceExportRange(new URLSearchParams("from=2026-99-01")).ok).toBe(false);
    expect(
      parseFinanceExportRange(new URLSearchParams("from=2026-02-01&to=2026-01-01")).ok,
    ).toBe(false);
  });
});

describe("createFinanceExportWorkbook", () => {
  it("builds Georgian workbook sheets and VAT totals from confirmed rows", () => {
    const date = new Date("2026-01-10T00:00:00.000Z");
    const data = {
      settings: taxSettingsSchema.parse({}),
      revenues: [
        {
          date,
          docNumber: "REV-1",
          customer: null,
          order: null,
          description: "Sale",
          currency: "GEL",
          netAmount: new Decimal(1000),
          vatRate: new Decimal(18),
          vatAmount: new Decimal(180),
          grossAmount: new Decimal(1180),
          isVatExempt: false,
          isExport: false,
          receivedAt: null,
          status: "CONFIRMED",
        },
      ],
      expenses: [
        {
          date,
          docNumber: "EXP-1",
          supplier: null,
          slab: null,
          category: "MATERIAL",
          description: "Stone",
          currency: "GEL",
          netAmount: new Decimal(500),
          vatRate: new Decimal(18),
          inputVatAmount: new Decimal(90),
          grossAmount: new Decimal(590),
          vatDeductible: true,
          isBusinessRelated: true,
          reverseCharge: false,
          documentRef: null,
          status: "CONFIRMED",
        },
      ],
      payrollRuns: [],
      employees: [],
      dividends: [],
      fixedAssets: [],
      taxReturns: [],
    } as unknown as FinanceExportData;

    const workbook = createFinanceExportWorkbook(
      data,
      {
        from: new Date("2026-01-01T00:00:00.000Z"),
        to: new Date("2026-01-31T23:59:59.999Z"),
        fromText: "2026-01-01",
        toText: "2026-01-31",
        label: "2026-01-01 - 2026-01-31",
      },
      new Date("2026-02-01T00:00:00.000Z"),
    );

    expect(workbook.getWorksheet("შეჯამება")).toBeDefined();
    expect(workbook.getWorksheet("რეალიზაცია")).toBeDefined();
    const vat = workbook.getWorksheet("დღგ");
    expect(vat).toBeDefined();
    expect(vat?.getCell("A2").value).toBe("2026-01");
    expect(vat?.getCell("B2").value).toBe(1000);
    expect(vat?.getCell("E2").value).toBe(180);
    expect(vat?.getCell("G2").value).toBe(90);
    expect(vat?.getCell("H2").value).toBe(90);
  });
});
