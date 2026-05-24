import { describe, it, expect } from "vitest";
import { vatOnNet, extractVatFromGross, computeVatReturn } from "./vat";
import { computePayslip } from "./payroll";
import { computeProfitTax } from "./cit";
import { computeDividend } from "./dividend";
import { averageAnnualBookValue, computePropertyTax } from "./property";
import { computeManagementProfit } from "./profit";
import { taxSettingsSchema } from "./tax-settings.schema";

// Georgian defaults used across the suite (Art. 166/98/97/130/81/202).
const S = taxSettingsSchema.parse({});

describe("VAT (Art. 166–168)", () => {
  it("charges 18% on a net amount", () => {
    expect(vatOnNet(1000, 18)).toBe("180");
    expect(vatOnNet(1234.56, 18)).toBe("222.22"); // 222.2208 → 222.22
  });

  it("extracts net + VAT from a gross (VAT-inclusive) amount", () => {
    expect(extractVatFromGross(1180, 18)).toEqual({ net: "1000", vat: "180" });
    expect(extractVatFromGross(118, 18)).toEqual({ net: "100", vat: "18" });
  });

  it("nets output against deductible input VAT", () => {
    expect(computeVatReturn({ outputVat: 180, deductibleInputVat: 100 })).toEqual({
      outputVat: "180",
      deductibleInputVat: "100",
      vatDue: "80",
      refundable: false,
    });
  });

  it("flags a refundable position when input exceeds output", () => {
    const r = computeVatReturn({ outputVat: 100, deductibleInputVat: 180 });
    expect(r.vatDue).toBe("-80");
    expect(r.refundable).toBe(true);
  });
});

describe("Payroll (Art. 81 + funded pension)", () => {
  it("computes PIT 20% + pension 2%/2% and net pay", () => {
    expect(
      computePayslip({
        grossSalary: 1000,
        pitRate: 20,
        pensionEmployeeRate: 2,
        pensionEmployerRate: 2,
      }),
    ).toEqual({
      grossSalary: "1000",
      pitAmount: "200",
      pensionEmp: "20",
      pensionEr: "20",
      netPay: "780",
      employerCost: "1020",
    });
  });

  it("skips pension when the employee is not a participant", () => {
    const p = computePayslip({
      grossSalary: 1000,
      pitRate: 20,
      pensionEmployeeRate: 2,
      pensionEmployerRate: 2,
      pensionOptIn: false,
    });
    expect(p.pensionEmp).toBe("0");
    expect(p.pensionEr).toBe("0");
    expect(p.netPay).toBe("800");
    expect(p.employerCost).toBe("1000");
  });

  it("rounds fractional salaries to the tetri", () => {
    const p = computePayslip({
      grossSalary: 1500.5,
      pitRate: 20,
      pensionEmployeeRate: 2,
      pensionEmployerRate: 2,
    });
    expect(p.pitAmount).toBe("300.1");
    expect(p.pensionEmp).toBe("30.01");
    expect(p.netPay).toBe("1170.39");
  });
});

describe("Profit tax — Estonian model gross-up (Art. 97 §10, Art. 98)", () => {
  it("grosses up the base by ÷0.85 and taxes at 15%", () => {
    expect(
      computeProfitTax({ taxableAmount: 10000, citRate: 15, grossUpDivisor: 0.85 }),
    ).toEqual({
      taxableAmount: "10000",
      grossedUpBase: "11764.71", // 10000 / 0.85
      tax: "1764.71", // 11764.7058… × 15%
    });
  });

  it("returns zero tax for non-positive amounts", () => {
    expect(computeProfitTax({ taxableAmount: 0, citRate: 15, grossUpDivisor: 0.85 }).tax).toBe("0");
    expect(computeProfitTax({ taxableAmount: -50, citRate: 15, grossUpDivisor: 0.85 }).tax).toBe("0");
  });
});

describe("Dividends (Art. 130 + CIT)", () => {
  it("individual resident: 5% withholding + grossed-up CIT", () => {
    expect(
      computeDividend({
        netDividend: 10000,
        recipientType: "INDIVIDUAL_RESIDENT",
        citRate: 15,
        grossUpDivisor: 0.85,
        dividendWhtRate: 5,
      }),
    ).toEqual({
      netDividend: "10000",
      withholdingTax: "500",
      profitTax: "1764.71",
      recipientReceives: "9500",
      totalTaxCost: "2264.71",
      totalCashOut: "11764.71",
      warnings: [],
    });
  });

  it("Georgian company: no withholding and no CIT (no cascade)", () => {
    const d = computeDividend({
      netDividend: 10000,
      recipientType: "GE_COMPANY",
      citRate: 15,
      grossUpDivisor: 0.85,
      dividendWhtRate: 5,
    });
    expect(d.withholdingTax).toBe("0");
    expect(d.profitTax).toBe("0");
    expect(d.totalTaxCost).toBe("0");
  });

  it("non-resident: 5% withholding plus a treaty warning", () => {
    const d = computeDividend({
      netDividend: 10000,
      recipientType: "NON_RESIDENT",
      citRate: 15,
      grossUpDivisor: 0.85,
      dividendWhtRate: 5,
    });
    expect(d.withholdingTax).toBe("500");
    expect(d.warnings).toContain("tax.warnDividendTreaty");
  });
});

describe("Property tax (Art. 201–202)", () => {
  it("averages start/end book value", () => {
    expect(averageAnnualBookValue(40000, 60000)).toBe("50000");
  });

  it("taxes up to 1% of the average book value", () => {
    expect(computePropertyTax({ averageAnnualBookValue: 50000, ratePercent: 1 })).toBe("500");
    expect(computePropertyTax({ averageAnnualBookValue: 100000, ratePercent: 0.6 })).toBe("600");
    expect(computePropertyTax({ averageAnnualBookValue: 0, ratePercent: 1 })).toBe("0");
  });
});

describe("Management profit (not a tax base)", () => {
  it("computes profit and margin", () => {
    expect(computeManagementProfit({ revenueNet: 10000, expenseNet: 6000 })).toEqual({
      revenueNet: "10000",
      expenseNet: "6000",
      grossProfit: "4000",
      marginPercent: "40",
    });
  });

  it("handles zero revenue without dividing by zero", () => {
    const p = computeManagementProfit({ revenueNet: 0, expenseNet: 500 });
    expect(p.grossProfit).toBe("-500");
    expect(p.marginPercent).toBe("0");
  });

  it("rounds margin to two places", () => {
    expect(computeManagementProfit({ revenueNet: 3000, expenseNet: 1000 }).marginPercent).toBe("66.67");
  });
});

describe("tax settings defaults match the Tax Code", () => {
  it("uses the statutory Georgian rates as defaults", () => {
    expect(S.vatRate).toBe(18);
    expect(S.vatThreshold).toBe(100000);
    expect(S.citRate).toBe(15);
    expect(S.citGrossUpDivisor).toBe(0.85);
    expect(S.dividendWhtRate).toBe(5);
    expect(S.pitRate).toBe(20);
    expect(S.currency).toBe("GEL");
  });
});
