import { describe, it, expect } from "vitest";
import { vatOnNet, extractVatFromGross, computeVatReturn } from "./vat";
import { computePayslip } from "./payroll";
import { computeProfitTax } from "./cit";
import { computeDividend } from "./dividend";
import {
  averageAnnualBookValue,
  computePropertyTax,
  realEstateMultiplier,
  residualBookValue,
  averageResidualForYear,
} from "./property";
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
  it("computes PIT 20% on the post-pension base + pension 2%/2% and net pay", () => {
    // Pension 2% (20) is exempt from PIT, so the PIT base is 1000 − 20 = 980 →
    // PIT 196; net = 1000 − 196 − 20 = 784.
    expect(
      computePayslip({
        grossSalary: 1000,
        pitRate: 20,
        pensionEmployeeRate: 2,
        pensionEmployerRate: 2,
      }),
    ).toEqual({
      grossSalary: "1000",
      pitAmount: "196",
      pensionEmp: "20",
      pensionEr: "20",
      netPay: "784",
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
    // Pension 2% = 30.01; PIT base = 1500.5 − 30.01 = 1470.49 → PIT 294.098 →
    // 294.1; net = 1500.5 − 294.1 − 30.01 = 1176.39.
    const p = computePayslip({
      grossSalary: 1500.5,
      pitRate: 20,
      pensionEmployeeRate: 2,
      pensionEmployerRate: 2,
    });
    expect(p.pitAmount).toBe("294.1");
    expect(p.pensionEmp).toBe("30.01");
    expect(p.netPay).toBe("1176.39");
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

  it("applies the Art. 202 §1 real-estate acquisition-era uplift", () => {
    expect(realEstateMultiplier(1999).toString()).toBe("3"); // ა) before 2000
    expect(realEstateMultiplier(2000).toString()).toBe("2"); // ბ) 2000–2003
    expect(realEstateMultiplier(2003).toString()).toBe("2");
    expect(realEstateMultiplier(2004).toString()).toBe("1.5"); // გ) 2004
    expect(realEstateMultiplier(2005).toString()).toBe("1"); // 2005+ no uplift
    expect(realEstateMultiplier(null).toString()).toBe("3"); // დ) unknown
    // e.g. a 2003 real-estate asset, avg book value 200,000 @ 1%:
    // base = 200000 × 2 = 400000 → tax 4000.
    const base = realEstateMultiplier(2003).mul(200000);
    expect(computePropertyTax({ averageAnnualBookValue: base, ratePercent: 1 })).toBe("4000");
  });

  it("declining-balance residual value tapers each year", () => {
    expect(residualBookValue(100000, 10, 0).toString()).toBe("100000"); // at acquisition
    expect(residualBookValue(100000, 10, 1).toString()).toBe("90000"); // after 1 yr
    expect(residualBookValue(100000, 10, 2).toString()).toBe("81000"); // after 2 yr
    expect(residualBookValue(100000, 0, 5).toString()).toBe("100000"); // 0% never depreciates
    expect(residualBookValue(100000, 10, -1).toString()).toBe("0"); // not yet owned
  });

  it("averages the year's start/end residual for a depreciating asset", () => {
    // cost 100000 @ 10%, acquired 2020: year 2022 → elapsed 2,
    // start 81000, end 72900 → avg 76950.
    expect(
      averageResidualForYear({ cost: 100000, ratePercent: 10, acquiredYear: 2020, year: 2022 }).toString(),
    ).toBe("76950");
    // acquisition year 2020 → start 100000, end 90000 → avg 95000.
    expect(
      averageResidualForYear({ cost: 100000, ratePercent: 10, acquiredYear: 2020, year: 2020 }).toString(),
    ).toBe("95000");
    // before acquisition → 0.
    expect(
      averageResidualForYear({ cost: 100000, ratePercent: 10, acquiredYear: 2020, year: 2019 }).toString(),
    ).toBe("0");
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
