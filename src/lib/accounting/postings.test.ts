import { describe, expect, it } from "vitest";
import { ledgerTotals } from "@/lib/accounting/accounting-core";
import {
  buildExpensePostingLines,
  buildDividendPostingLines,
  buildFixedAssetDepreciationPostingLines,
  buildFixedAssetPostingLines,
  buildPayrollPostingLines,
  buildRevenuePostingLines,
  buildSalaryPaymentPostingLines,
  buildTaxPaymentPostingLines,
  expenseMainAccountCode,
} from "@/lib/accounting/postings";

describe("buildRevenuePostingLines", () => {
  it("posts taxable local revenue to receivables, sales, and VAT payable", () => {
    const lines = buildRevenuePostingLines({
      netAmount: "1000",
      vatAmount: "180",
      isExport: false,
      customerId: "cust_1",
    });

    expect(
      lines.map((line) => [line.accountCode, line.debit, line.credit]),
    ).toEqual([
      ["1100", "1180", "0"],
      ["4000", "0", "1000"],
      ["2100", "0", "180"],
    ]);
    expect(lines[0]).toMatchObject({
      partnerType: "Customer",
      partnerId: "cust_1",
    });
    expect(ledgerTotals(lines).balanced).toBe(true);
  });

  it("posts export revenue as zero-rated revenue with no VAT line", () => {
    const lines = buildRevenuePostingLines({
      netAmount: "500",
      vatAmount: "0",
      isExport: true,
    });

    expect(
      lines.map((line) => [line.accountCode, line.debit, line.credit]),
    ).toEqual([
      ["1100", "500", "0"],
      ["4100", "0", "500"],
    ]);
    expect(ledgerTotals(lines).balanced).toBe(true);
  });
});

describe("buildPayrollPostingLines", () => {
  it("posts gross salary plus employer pension to payroll liabilities", () => {
    const lines = buildPayrollPostingLines({
      totalGross: "1000",
      totalPit: "196",
      totalPensionEmp: "20",
      totalPensionEr: "20",
      totalNet: "784",
    });

    expect(
      lines.map((line) => [line.accountCode, line.debit, line.credit]),
    ).toEqual([
      ["5200", "1020", "0"],
      ["2200", "0", "784"],
      ["2210", "0", "196"],
      ["2220", "0", "40"],
    ]);
    expect(ledgerTotals(lines).balanced).toBe(true);
  });
});

describe("buildSalaryPaymentPostingLines", () => {
  it("clears net salary payable against cash and bank", () => {
    const lines = buildSalaryPaymentPostingLines({ totalNet: "784" });

    expect(
      lines.map((line) => [line.accountCode, line.debit, line.credit]),
    ).toEqual([
      ["2200", "784", "0"],
      ["1000", "0", "784"],
    ]);
    expect(ledgerTotals(lines).balanced).toBe(true);
  });
});

describe("buildDividendPostingLines", () => {
  it("posts dividend payable, withholding, and profit tax payable", () => {
    const lines = buildDividendPostingLines({
      netDividend: "1000",
      withholdingAmount: "50",
      citAmount: "176.47",
    });

    expect(
      lines.map((line) => [line.accountCode, line.debit, line.credit]),
    ).toEqual([
      ["3000", "1000", "0"],
      ["5700", "176.47", "0"],
      ["2400", "0", "950"],
      ["2210", "0", "50"],
      ["2300", "0", "176.47"],
    ]);
    expect(ledgerTotals(lines).balanced).toBe(true);
  });
});

describe("buildFixedAssetPostingLines", () => {
  it("posts fixed asset acquisition to assets and payables", () => {
    const lines = buildFixedAssetPostingLines({ cost: "2500" });

    expect(
      lines.map((line) => [line.accountCode, line.debit, line.credit]),
    ).toEqual([
      ["1500", "2500", "0"],
      ["2000", "0", "2500"],
    ]);
    expect(ledgerTotals(lines).balanced).toBe(true);
  });

  it("posts depreciation to depreciation expense and accumulated depreciation", () => {
    const lines = buildFixedAssetDepreciationPostingLines({ amount: "300" });

    expect(
      lines.map((line) => [line.accountCode, line.debit, line.credit]),
    ).toEqual([
      ["5300", "300", "0"],
      ["1510", "0", "300"],
    ]);
    expect(ledgerTotals(lines).balanced).toBe(true);
  });
});

describe("buildTaxPaymentPostingLines", () => {
  it("posts VAT payments against VAT payable and cash", () => {
    const lines = buildTaxPaymentPostingLines({
      type: "VAT",
      amountDue: "180",
    });

    expect(
      lines.map((line) => [line.accountCode, line.debit, line.credit]),
    ).toEqual([
      ["2100", "180", "0"],
      ["1000", "0", "180"],
    ]);
    expect(ledgerTotals(lines).balanced).toBe(true);
  });

  it("settles VAT returns by applying input VAT before cash payment", () => {
    const lines = buildTaxPaymentPostingLines({
      type: "VAT",
      amountDue: "162",
      computed: {
        outputVat: "198",
        deductibleInputVat: "36",
      },
    });

    expect(
      lines.map((line) => [line.accountCode, line.debit, line.credit]),
    ).toEqual([
      ["2100", "198", "0"],
      ["2110", "0", "36"],
      ["1000", "0", "162"],
    ]);
    expect(ledgerTotals(lines).balanced).toBe(true);
  });

  it("settles refundable VAT returns without cash and leaves the excess input VAT open", () => {
    const lines = buildTaxPaymentPostingLines({
      type: "VAT",
      amountDue: "0",
      computed: {
        outputVat: "100",
        deductibleInputVat: "180",
      },
    });

    expect(
      lines.map((line) => [line.accountCode, line.debit, line.credit]),
    ).toEqual([
      ["2100", "100", "0"],
      ["2110", "0", "100"],
    ]);
    expect(ledgerTotals(lines).balanced).toBe(true);
  });

  it("posts payroll tax payments to PIT and pension payables", () => {
    const lines = buildTaxPaymentPostingLines({
      type: "PAYROLL",
      amountDue: "236",
      computed: {
        totalPit: "196",
        totalPensionEmp: "20",
        totalPensionEr: "20",
      },
    });

    expect(
      lines.map((line) => [line.accountCode, line.debit, line.credit]),
    ).toEqual([
      ["2210", "196", "0"],
      ["2220", "40", "0"],
      ["1000", "0", "236"],
    ]);
    expect(ledgerTotals(lines).balanced).toBe(true);
  });

  it("does not post zero tax payments", () => {
    expect(
      buildTaxPaymentPostingLines({ type: "VAT", amountDue: "0" }),
    ).toEqual([]);
  });
});

describe("buildExpensePostingLines", () => {
  it("posts deductible supplier expenses to expense, input VAT, and payable", () => {
    const lines = buildExpensePostingLines({
      category: "SERVICES",
      netAmount: "100",
      vatRate: "18",
      inputVatAmount: "18",
      grossAmount: "118",
      vatDeductible: true,
      reverseCharge: false,
      supplierId: "sup_1",
    });

    expect(
      lines.map((line) => [line.accountCode, line.debit, line.credit]),
    ).toEqual([
      ["5600", "100", "0"],
      ["2110", "18", "0"],
      ["2000", "0", "118"],
    ]);
    expect(ledgerTotals(lines).balanced).toBe(true);
  });

  it("capitalizes slab purchases into stone inventory", () => {
    expect(
      expenseMainAccountCode({ category: "MATERIAL", slabId: "slab_1" }),
    ).toBe("1200");
    expect(expenseMainAccountCode({ category: "MATERIAL", slabId: null })).toBe(
      "5100",
    );
  });

  it("keeps non-deductible VAT in the main expense or asset debit", () => {
    const lines = buildExpensePostingLines({
      category: "REPRESENTATION",
      netAmount: "100",
      vatRate: "18",
      inputVatAmount: "0",
      grossAmount: "118",
      vatDeductible: false,
      reverseCharge: false,
    });

    expect(
      lines.map((line) => [line.accountCode, line.debit, line.credit]),
    ).toEqual([
      ["5800", "118", "0"],
      ["2000", "0", "118"],
    ]);
    expect(ledgerTotals(lines).balanced).toBe(true);
  });

  it("keeps partially deductible VAT balanced by expensing the non-deductible part", () => {
    const lines = buildExpensePostingLines({
      category: "SERVICES",
      netAmount: "100",
      vatRate: "18",
      inputVatAmount: "9",
      grossAmount: "118",
      vatDeductible: true,
      reverseCharge: false,
    });

    expect(
      lines.map((line) => [line.accountCode, line.debit, line.credit]),
    ).toEqual([
      ["5600", "109", "0"],
      ["2110", "9", "0"],
      ["2000", "0", "118"],
    ]);
    expect(ledgerTotals(lines).balanced).toBe(true);
  });

  it("posts deductible reverse-charge VAT on both sides", () => {
    const lines = buildExpensePostingLines({
      category: "SERVICES_NONRES",
      netAmount: "100",
      vatRate: "18",
      inputVatAmount: "18",
      grossAmount: "100",
      vatDeductible: true,
      reverseCharge: true,
      supplierId: "sup_1",
    });

    expect(
      lines.map((line) => [line.accountCode, line.debit, line.credit]),
    ).toEqual([
      ["5600", "100", "0"],
      ["2110", "18", "0"],
      ["2000", "0", "100"],
      ["2100", "0", "18"],
    ]);
    expect(ledgerTotals(lines).balanced).toBe(true);
  });

  it("expenses non-deductible reverse-charge VAT while still crediting VAT payable", () => {
    const lines = buildExpensePostingLines({
      category: "SERVICES_NONRES",
      netAmount: "100",
      vatRate: "18",
      inputVatAmount: "0",
      grossAmount: "100",
      vatDeductible: false,
      reverseCharge: true,
    });

    expect(
      lines.map((line) => [line.accountCode, line.debit, line.credit]),
    ).toEqual([
      ["5600", "118", "0"],
      ["2000", "0", "100"],
      ["2100", "0", "18"],
    ]);
    expect(ledgerTotals(lines).balanced).toBe(true);
  });

  it("keeps partially deductible reverse-charge VAT balanced", () => {
    const lines = buildExpensePostingLines({
      category: "SERVICES_NONRES",
      netAmount: "100",
      vatRate: "18",
      inputVatAmount: "9",
      grossAmount: "100",
      vatDeductible: true,
      reverseCharge: true,
    });

    expect(
      lines.map((line) => [line.accountCode, line.debit, line.credit]),
    ).toEqual([
      ["5600", "109", "0"],
      ["2110", "9", "0"],
      ["2000", "0", "100"],
      ["2100", "0", "18"],
    ]);
    expect(ledgerTotals(lines).balanced).toBe(true);
  });
});
