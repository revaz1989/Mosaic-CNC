import ExcelJS from "exceljs";
import { prisma } from "@/lib/db";
import { Decimal, money } from "@/lib/decimal";
import { computeProfitTax } from "@/lib/tax/cit";
import {
  averageResidualForYear,
  computePropertyTax,
  realEstateMultiplier,
} from "@/lib/tax/property";
import { vatOnNet } from "@/lib/tax/vat";
import { getTaxSettings } from "@/server/services/settings.service";
import type { TaxSettings } from "@/lib/tax/tax-settings.schema";
import type { Prisma } from "@/generated/prisma";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONEY_FORMAT = '#,##0.00;[Red]-#,##0.00;"-"';
const PERCENT_FORMAT = '0.00';
const DATE_FORMAT = "yyyy-mm-dd";
const HEADER_FILL = "FF1F2937";
const HEADER_FONT = "FFFFFFFF";

export interface FinanceExportRange {
  from?: Date;
  to?: Date;
  fromText?: string;
  toText?: string;
  label: string;
}

export type FinanceExportRangeParseResult =
  | { ok: true; range: FinanceExportRange }
  | { ok: false; message: string };

function parseDateParam(value: string | null, endOfDay: boolean): Date | undefined {
  if (!value) return undefined;
  if (!ISO_DATE.test(value)) return undefined;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(
    Date.UTC(
      year,
      month - 1,
      day,
      endOfDay ? 23 : 0,
      endOfDay ? 59 : 0,
      endOfDay ? 59 : 0,
      endOfDay ? 999 : 0,
    ),
  );
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return undefined;
  }
  return date;
}

export function parseFinanceExportRange(
  searchParams: URLSearchParams,
): FinanceExportRangeParseResult {
  const fromRaw = searchParams.get("from");
  const toRaw = searchParams.get("to");

  if (fromRaw && !ISO_DATE.test(fromRaw)) {
    return { ok: false, message: "Invalid from date. Use YYYY-MM-DD." };
  }
  if (toRaw && !ISO_DATE.test(toRaw)) {
    return { ok: false, message: "Invalid to date. Use YYYY-MM-DD." };
  }

  const from = parseDateParam(fromRaw, false);
  const to = parseDateParam(toRaw, true);
  if (fromRaw && !from) {
    return { ok: false, message: "Invalid from date. Use YYYY-MM-DD." };
  }
  if (toRaw && !to) {
    return { ok: false, message: "Invalid to date. Use YYYY-MM-DD." };
  }
  if (from && to && from.getTime() > to.getTime()) {
    return { ok: false, message: "From date must be before to date." };
  }

  const fromText = fromRaw ?? undefined;
  const toText = toRaw ?? undefined;
  const label =
    fromText || toText
      ? `${fromText ?? "დასაწყისი"} - ${toText ?? "დასასრული"}`
      : "ყველა პერიოდი";

  return { ok: true, range: { from, to, fromText, toText, label } };
}

function dateWhere(range: FinanceExportRange) {
  const date: { gte?: Date; lte?: Date } = {};
  if (range.from) date.gte = range.from;
  if (range.to) date.lte = range.to;
  return Object.keys(date).length > 0 ? { date } : {};
}

function monthKey(date: Date): string {
  return date.toISOString().slice(0, 7);
}

function yearKey(date: Date): number {
  return date.getUTCFullYear();
}

function periodWhere(range: FinanceExportRange) {
  const period: { gte?: string; lte?: string } = {};
  if (range.from) period.gte = monthKey(range.from);
  if (range.to) period.lte = monthKey(range.to);
  return Object.keys(period).length > 0 ? { period } : {};
}

function periodInRange(period: string, range: FinanceExportRange): boolean {
  const monthMatch = /^\d{4}-\d{2}$/.test(period);
  const yearMatch = /^\d{4}$/.test(period);
  if (!monthMatch && !yearMatch) return true;

  if (monthMatch) {
    const fromMonth = range.from ? monthKey(range.from) : undefined;
    const toMonth = range.to ? monthKey(range.to) : undefined;
    if (fromMonth && period < fromMonth) return false;
    if (toMonth && period > toMonth) return false;
    return true;
  }

  const year = Number(period);
  if (range.from && year < yearKey(range.from)) return false;
  if (range.to && year > yearKey(range.to)) return false;
  return true;
}

export async function getFinanceExportData(range: FinanceExportRange) {
  const [settings, revenues, expenses, payrollRuns, employees, dividends, fixedAssets, taxReturns] =
    await Promise.all([
      getTaxSettings(),
      prisma.revenueEntry.findMany({
        where: dateWhere(range),
        orderBy: [{ date: "asc" }, { docNumber: "asc" }],
        include: {
          customer: { select: { displayName: true } },
          order: { select: { orderNumber: true } },
        },
      }),
      prisma.expenseEntry.findMany({
        where: dateWhere(range),
        orderBy: [{ date: "asc" }, { docNumber: "asc" }],
        include: {
          supplier: { select: { name: true } },
          slab: { select: { slabCode: true } },
        },
      }),
      prisma.payrollRun.findMany({
        where: periodWhere(range),
        orderBy: { period: "asc" },
        include: {
          payslips: {
            include: {
              employee: {
                select: { name: true, personalNo: true, position: true },
              },
            },
            orderBy: { employee: { name: "asc" } },
          },
        },
      }),
      prisma.employee.findMany({
        orderBy: [{ isActive: "desc" }, { name: "asc" }],
      }),
      prisma.dividendDistribution.findMany({
        where: dateWhere(range),
        orderBy: [{ date: "asc" }, { docNumber: "asc" }],
      }),
      prisma.fixedAsset.findMany({
        orderBy: [{ isActive: "desc" }, { acquiredAt: "asc" }, { name: "asc" }],
      }),
      prisma.taxReturn.findMany({
        orderBy: [{ period: "asc" }, { type: "asc" }],
      }),
    ]);

  return {
    settings,
    revenues,
    expenses,
    payrollRuns,
    employees,
    dividends,
    fixedAssets,
    taxReturns: taxReturns.filter((row) => periodInRange(row.period, range)),
  };
}

export type FinanceExportData = Awaited<ReturnType<typeof getFinanceExportData>>;

function dec(value: { toString(): string } | string | number | null | undefined): Decimal {
  return new Decimal(value?.toString() ?? "0");
}

function moneyNumber(value: Decimal.Value): number {
  return Number(money(value).toString());
}

function maxZero(value: Decimal): Decimal {
  return value.greaterThan(0) ? value : new Decimal(0);
}

function yesNo(value: boolean | null | undefined): string {
  return value ? "კი" : "არა";
}

function displayCurrency(currency: string): string {
  return currency === "GEL" ? "ლარი" : currency;
}

const DOC_STATUS_GE: Record<string, string> = {
  DRAFT: "მონახაზი",
  CONFIRMED: "დადასტურებული",
  CANCELLED: "გაუქმებული",
};

const TAX_STATUS_GE: Record<string, string> = {
  DRAFT: "მონახაზი",
  READY: "მზად",
  FILED: "წარდგენილი",
  PAID: "გადახდილი",
};

const TAX_TYPE_GE: Record<string, string> = {
  VAT: "დღგ",
  PAYROLL: "გადახდის წყაროსთან დაკავებული გადასახადი",
  CIT: "მოგების გადასახადი",
  PROPERTY: "ქონების გადასახადი",
};

const EXPENSE_CATEGORY_GE: Record<string, string> = {
  MATERIAL: "მასალა (ქვა)",
  CONSUMABLE: "სახარჯი მასალა",
  SALARY: "ხელფასი",
  RENT: "ქირა",
  UTILITIES: "კომუნალური",
  SERVICES: "მომსახურება",
  SERVICES_NONRES: "მომსახურება არარეზიდენტისგან",
  FIXED_ASSET: "ძირითადი აქტივი",
  REPRESENTATION: "წარმომადგენლობითი ხარჯი",
  TAX: "გადასახადი",
  OTHER: "სხვა",
};

const RECIPIENT_TYPE_GE: Record<string, string> = {
  INDIVIDUAL_RESIDENT: "ფიზიკური პირი რეზიდენტი",
  NON_RESIDENT: "არარეზიდენტი",
  GE_COMPANY: "ქართული კომპანია",
  STATE: "სახელმწიფო",
};

interface ColumnSpec {
  header: string;
  key: string;
  width: number;
  numFmt?: string;
}

function columnLetter(index: number): string {
  let n = index;
  let result = "";
  while (n > 0) {
    const mod = (n - 1) % 26;
    result = String.fromCharCode(65 + mod) + result;
    n = Math.floor((n - mod) / 26);
  }
  return result;
}

function styleHeader(row: ExcelJS.Row): void {
  row.font = { bold: true, color: { argb: HEADER_FONT } };
  row.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: HEADER_FILL },
  };
  row.alignment = { vertical: "middle", wrapText: true };
  row.height = 24;
}

function styleWorksheet(sheet: ExcelJS.Worksheet, columns: ColumnSpec[]): void {
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.properties.defaultRowHeight = 18;
  sheet.getRow(1).eachCell((cell) => {
    cell.border = {
      bottom: { style: "thin", color: { argb: "FFD1D5DB" } },
    };
  });
  styleHeader(sheet.getRow(1));
  sheet.autoFilter = {
    from: "A1",
    to: `${columnLetter(columns.length)}1`,
  };
  for (const [index, column] of columns.entries()) {
    const worksheetColumn = sheet.getColumn(index + 1);
    worksheetColumn.width = column.width;
    if (column.numFmt) worksheetColumn.numFmt = column.numFmt;
  }
}

function addTableSheet(
  workbook: ExcelJS.Workbook,
  name: string,
  columns: ColumnSpec[],
  rows: Record<string, string | number | Date | null>[],
): ExcelJS.Worksheet {
  const sheet = workbook.addWorksheet(name);
  sheet.columns = columns.map((column) => ({
    header: column.header,
    key: column.key,
    width: column.width,
  }));
  sheet.addRows(rows);
  styleWorksheet(sheet, columns);
  return sheet;
}

function jsonRecord(value: Prisma.JsonValue): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function computedNumber(record: Record<string, unknown>, key: string): number | null {
  const value = record[key];
  if (value === null || value === undefined) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function confirmed<T extends { status: string }>(rows: T[]): T[] {
  return rows.filter((row) => row.status === "CONFIRMED");
}

function monthsForData(data: FinanceExportData, range: FinanceExportRange): string[] {
  if (range.from && range.to) {
    const months: string[] = [];
    const cursor = new Date(Date.UTC(range.from.getUTCFullYear(), range.from.getUTCMonth(), 1));
    const last = new Date(Date.UTC(range.to.getUTCFullYear(), range.to.getUTCMonth(), 1));
    while (cursor.getTime() <= last.getTime()) {
      months.push(monthKey(cursor));
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
    return months;
  }

  const months = new Set<string>();
  data.revenues.forEach((row) => months.add(monthKey(row.date)));
  data.expenses.forEach((row) => months.add(monthKey(row.date)));
  data.payrollRuns.forEach((row) => months.add(row.period));
  data.dividends.forEach((row) => months.add(monthKey(row.date)));
  data.taxReturns.forEach((row) => {
    if (/^\d{4}-\d{2}$/.test(row.period)) months.add(row.period);
  });

  if (months.size === 0) months.add(monthKey(new Date()));
  return [...months].sort();
}

function yearsForData(data: FinanceExportData, range: FinanceExportRange): number[] {
  if (range.from && range.to) {
    const years: number[] = [];
    for (let year = yearKey(range.from); year <= yearKey(range.to); year += 1) {
      years.push(year);
    }
    return years;
  }

  const years = new Set<number>();
  data.revenues.forEach((row) => years.add(yearKey(row.date)));
  data.expenses.forEach((row) => years.add(yearKey(row.date)));
  data.dividends.forEach((row) => years.add(yearKey(row.date)));
  data.fixedAssets.forEach((row) => years.add(yearKey(row.acquiredAt)));
  data.taxReturns.forEach((row) => {
    const year = Number(row.period.slice(0, 4));
    if (Number.isFinite(year)) years.add(year);
  });

  if (years.size === 0) years.add(new Date().getUTCFullYear());
  return [...years].sort((a, b) => a - b);
}

function addDecimalToMap(map: Map<string, Decimal>, key: string, value: Decimal.Value): void {
  map.set(key, (map.get(key) ?? new Decimal(0)).add(value));
}

function vatSummaryRows(data: FinanceExportData, range: FinanceExportRange) {
  const months = monthsForData(data, range);
  const revenueRows = confirmed(data.revenues);
  const expenseRows = confirmed(data.expenses);

  return months.map((period) => {
    const revenues = revenueRows.filter((row) => monthKey(row.date) === period);
    const expenses = expenseRows.filter((row) => monthKey(row.date) === period);

    let taxableSales = new Decimal(0);
    let exportSales = new Decimal(0);
    let exemptSales = new Decimal(0);
    let outputVat = new Decimal(0);
    for (const row of revenues) {
      outputVat = outputVat.add(dec(row.vatAmount));
      if (row.isExport) {
        exportSales = exportSales.add(dec(row.netAmount));
      } else if (row.isVatExempt) {
        exemptSales = exemptSales.add(dec(row.netAmount));
      } else {
        taxableSales = taxableSales.add(dec(row.netAmount));
      }
    }

    let deductibleInputVat = new Decimal(0);
    let reverseChargeVat = new Decimal(0);
    for (const row of expenses) {
      deductibleInputVat = deductibleInputVat.add(dec(row.inputVatAmount));
      if (row.reverseCharge) {
        reverseChargeVat = reverseChargeVat.add(vatOnNet(row.netAmount.toString(), row.vatRate.toString()));
      }
    }

    const vatBalance = outputVat.add(reverseChargeVat).minus(deductibleInputVat);
    return {
      period,
      taxableSales: moneyNumber(taxableSales),
      exportSales: moneyNumber(exportSales),
      exemptSales: moneyNumber(exemptSales),
      outputVat: moneyNumber(outputVat),
      reverseChargeVat: moneyNumber(reverseChargeVat),
      deductibleInputVat: moneyNumber(deductibleInputVat),
      vatBalance: moneyNumber(vatBalance),
      revenueCount: revenues.length,
      expenseCount: expenses.length,
    };
  });
}

function citSummaryRows(data: FinanceExportData, range: FinanceExportRange) {
  const months = monthsForData(data, range);
  const dividendRows = confirmed(data.dividends);
  const expenseRows = confirmed(data.expenses).filter((row) => !row.isBusinessRelated);

  return months.map((period) => {
    const dividends = dividendRows.filter((row) => monthKey(row.date) === period);
    const expenses = expenseRows.filter((row) => monthKey(row.date) === period);
    const netDividend = dividends.reduce(
      (sum, row) => sum.add(dec(row.netDividend)),
      new Decimal(0),
    );
    const dividendCit = dividends.reduce(
      (sum, row) => sum.add(dec(row.citAmount)),
      new Decimal(0),
    );
    const withholding = dividends.reduce(
      (sum, row) => sum.add(dec(row.withholdingAmount)),
      new Decimal(0),
    );
    const nonBusiness = expenses.reduce(
      (sum, row) => sum.add(dec(row.netAmount)),
      new Decimal(0),
    );
    const deemedCit = dec(
      computeProfitTax({
        taxableAmount: nonBusiness,
        citRate: data.settings.citRate,
        grossUpDivisor: data.settings.citGrossUpDivisor,
      }).tax,
    );
    return {
      period,
      netDividend: moneyNumber(netDividend),
      dividendCit: moneyNumber(dividendCit),
      withholding: moneyNumber(withholding),
      nonBusiness: moneyNumber(nonBusiness),
      deemedCit: moneyNumber(deemedCit),
      total: moneyNumber(dividendCit.add(withholding).add(deemedCit)),
    };
  });
}

function propertyRows(data: FinanceExportData, range: FinanceExportRange) {
  const years = yearsForData(data, range);
  const rows: Record<string, string | number | Date | null>[] = [];

  for (const year of years) {
    for (const asset of data.fixedAssets) {
      const acquiredYear = asset.acquiredAt.getUTCFullYear();
      const activeForYear = asset.isActive && acquiredYear <= year;
      const depreciationRate = dec(asset.depreciationRatePercent);
      const averageBase =
        activeForYear && depreciationRate.greaterThan(0)
          ? averageResidualForYear({
              cost: asset.cost.toString(),
              ratePercent: depreciationRate,
              acquiredYear,
              year,
            })
          : activeForYear
            ? dec(asset.bookValue)
            : new Decimal(0);
      const multiplier = asset.isRealEstate ? realEstateMultiplier(acquiredYear) : new Decimal(1);
      const taxableBase = averageBase.mul(multiplier);
      const tax = dec(
        computePropertyTax({
          averageAnnualBookValue: taxableBase,
          ratePercent: data.settings.propertyTaxRate,
        }),
      );

      rows.push({
        year,
        name: asset.name,
        acquiredAt: asset.acquiredAt,
        cost: moneyNumber(asset.cost),
        bookValue: moneyNumber(asset.bookValue),
        depreciationRate: Number(depreciationRate.toDecimalPlaces(3).toString()),
        realEstate: yesNo(asset.isRealEstate),
        multiplier: Number(multiplier.toString()),
        taxableBase: moneyNumber(taxableBase),
        tax: moneyNumber(tax),
        active: yesNo(asset.isActive),
        notes: asset.notes ?? "",
      });
    }
  }

  return rows;
}

function summaryTotals(data: FinanceExportData, range: FinanceExportRange) {
  const revenues = confirmed(data.revenues);
  const expenses = confirmed(data.expenses);
  const dividends = confirmed(data.dividends);
  const revenueNet = revenues.reduce((sum, row) => sum.add(dec(row.netAmount)), new Decimal(0));
  const revenueGross = revenues.reduce((sum, row) => sum.add(dec(row.grossAmount)), new Decimal(0));
  const outputVat = revenues.reduce((sum, row) => sum.add(dec(row.vatAmount)), new Decimal(0));
  const expenseNet = expenses.reduce((sum, row) => sum.add(dec(row.netAmount)), new Decimal(0));
  const businessExpense = expenses
    .filter((row) => row.isBusinessRelated)
    .reduce((sum, row) => sum.add(dec(row.netAmount)), new Decimal(0));
  const nonBusinessExpense = expenseNet.minus(businessExpense);
  const inputVat = expenses.reduce((sum, row) => sum.add(dec(row.inputVatAmount)), new Decimal(0));
  const reverseChargeVat = expenses
    .filter((row) => row.reverseCharge)
    .reduce(
      (sum, row) => sum.add(vatOnNet(row.netAmount.toString(), row.vatRate.toString())),
      new Decimal(0),
    );
  const vatBalance = outputVat.add(reverseChargeVat).minus(inputVat);
  const payrollTax = data.payrollRuns.reduce(
    (sum, row) => sum.add(dec(row.totalPit)).add(dec(row.totalPensionEmp)).add(dec(row.totalPensionEr)),
    new Decimal(0),
  );
  const dividendCit = dividends.reduce((sum, row) => sum.add(dec(row.citAmount)), new Decimal(0));
  const dividendWht = dividends.reduce(
    (sum, row) => sum.add(dec(row.withholdingAmount)),
    new Decimal(0),
  );
  const deemedCit = dec(
    computeProfitTax({
      taxableAmount: nonBusinessExpense,
      citRate: data.settings.citRate,
      grossUpDivisor: data.settings.citGrossUpDivisor,
    }).tax,
  );
  const propRows = propertyRows(data, range);
  const propertyTax = propRows.reduce((sum, row) => sum.add(dec(row.tax)), new Decimal(0));
  const totalTax = maxZero(vatBalance)
    .add(payrollTax)
    .add(dividendCit)
    .add(dividendWht)
    .add(deemedCit)
    .add(propertyTax);

  return {
    revenueNet,
    revenueGross,
    outputVat,
    expenseNet,
    businessExpense,
    nonBusinessExpense,
    inputVat,
    reverseChargeVat,
    vatBalance,
    payrollTax,
    dividendCit,
    dividendWht,
    deemedCit,
    propertyTax,
    totalTax,
  };
}

function addSummarySheet(
  workbook: ExcelJS.Workbook,
  data: FinanceExportData,
  range: FinanceExportRange,
  generatedAt: Date,
): void {
  const totals = summaryTotals(data, range);
  const sheet = workbook.addWorksheet("შეჯამება");
  sheet.mergeCells("A1:D1");
  sheet.getCell("A1").value = "RS.ge დეკლარაციებისთვის ფინანსური ექსპორტი";
  sheet.getCell("A1").font = { bold: true, size: 16, color: { argb: "FF111827" } };
  sheet.getCell("A2").value =
    "ფაილი არის სამუშაო/შერიგების ფაილი და არა ოფიციალური იმპორტის შაბლონი. დეკლარაციის წარდგენამდე მონაცემები გადაამოწმეთ ბუღალტერთან და RS.ge პორტალში.";
  sheet.mergeCells("A2:D2");
  sheet.getCell("A2").alignment = { wrapText: true };

  sheet.addRow([]);
  sheet.addRows([
    ["პერიოდი", range.label, "", ""],
    ["ექსპორტის თარიღი", generatedAt, "", ""],
    ["ვალუტა", displayCurrency(data.settings.currency), "", ""],
    [],
    ["მაჩვენებელი", "თანხა / რაოდენობა", "", ""],
    ["შემოსავალი დღგ-ს გარეშე", moneyNumber(totals.revenueNet), "", ""],
    ["შემოსავალი დღგ-ით", moneyNumber(totals.revenueGross), "", ""],
    ["ბიზნესთან დაკავშირებული ხარჯები", moneyNumber(totals.businessExpense), "", ""],
    ["არასამეწარმეო ხარჯები", moneyNumber(totals.nonBusinessExpense), "", ""],
    ["მმართველობითი მოგება", moneyNumber(totals.revenueNet.minus(totals.businessExpense)), "", ""],
    ["გამომავალი დღგ", moneyNumber(totals.outputVat), "", ""],
    ["უკუდაბეგვრის დღგ", moneyNumber(totals.reverseChargeVat), "", ""],
    ["ჩასათვლელი დღგ", moneyNumber(totals.inputVat), "", ""],
    ["დღგ-ს ნაშთი", moneyNumber(totals.vatBalance), "", ""],
    ["ხელფასის გადასახადები და პენსია", moneyNumber(totals.payrollTax), "", ""],
    ["დივიდენდის მოგების გადასახადი", moneyNumber(totals.dividendCit), "", ""],
    ["დივიდენდის დაკავებული გადასახადი", moneyNumber(totals.dividendWht), "", ""],
    ["პირობითი განაწილების მოგების გადასახადი", moneyNumber(totals.deemedCit), "", ""],
    ["ქონების გადასახადი", moneyNumber(totals.propertyTax), "", ""],
    ["სულ სავარაუდო გადასახადი", moneyNumber(totals.totalTax), "", ""],
  ]);

  sheet.getColumn(1).width = 46;
  sheet.getColumn(2).width = 22;
  sheet.getColumn(2).numFmt = MONEY_FORMAT;
  sheet.getCell("B5").numFmt = "yyyy-mm-dd hh:mm";
  styleHeader(sheet.getRow(8));
  sheet.getRow(27).font = { bold: true };
  sheet.getRow(27).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFE5E7EB" },
  };
}

function addSettingsSheet(workbook: ExcelJS.Workbook, settings: TaxSettings): void {
  addTableSheet(
    workbook,
    "პარამეტრები",
    [
      { header: "პარამეტრი", key: "name", width: 44 },
      { header: "მნიშვნელობა", key: "value", width: 18, numFmt: PERCENT_FORMAT },
      { header: "ერთეული", key: "unit", width: 18 },
    ],
    [
      { name: "ვალუტა", value: displayCurrency(settings.currency), unit: "" },
      { name: "დღგ-ის განაკვეთი", value: settings.vatRate, unit: "%" },
      { name: "დღგ-ის რეგისტრაციის ზღვარი", value: settings.vatThreshold, unit: "ლარი" },
      { name: "მოგების გადასახადის განაკვეთი", value: settings.citRate, unit: "%" },
      { name: "მოგების გადასახადის გამყოფი", value: settings.citGrossUpDivisor, unit: "" },
      { name: "დივიდენდის დაკავებული გადასახადი", value: settings.dividendWhtRate, unit: "%" },
      { name: "ხელფასის საშემოსავლო გადასახადი", value: settings.pitRate, unit: "%" },
      { name: "პენსია - დასაქმებული", value: settings.pensionEmployeeRate, unit: "%" },
      { name: "პენსია - დამსაქმებელი", value: settings.pensionEmployerRate, unit: "%" },
      { name: "ქონების გადასახადი", value: settings.propertyTaxRate, unit: "%" },
      { name: "წარმომადგენლობითი ხარჯის ზღვარი", value: settings.representationCapPercent, unit: "%" },
    ],
  );
}

export function createFinanceExportWorkbook(
  data: FinanceExportData,
  range: FinanceExportRange,
  generatedAt = new Date(),
): ExcelJS.Workbook {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Mosaic CNC";
  workbook.created = generatedAt;
  workbook.modified = generatedAt;
  workbook.calcProperties.fullCalcOnLoad = true;

  addSummarySheet(workbook, data, range, generatedAt);

  addTableSheet(
    workbook,
    "დღგ",
    [
      { header: "პერიოდი", key: "period", width: 12 },
      { header: "დასაბეგრი რეალიზაცია 18%", key: "taxableSales", width: 22, numFmt: MONEY_FORMAT },
      { header: "ექსპორტი / 0%", key: "exportSales", width: 18, numFmt: MONEY_FORMAT },
      { header: "გათავისუფლებული რეალიზაცია", key: "exemptSales", width: 24, numFmt: MONEY_FORMAT },
      { header: "გამომავალი დღგ", key: "outputVat", width: 18, numFmt: MONEY_FORMAT },
      { header: "უკუდაბეგვრის დღგ", key: "reverseChargeVat", width: 18, numFmt: MONEY_FORMAT },
      { header: "ჩასათვლელი დღგ", key: "deductibleInputVat", width: 18, numFmt: MONEY_FORMAT },
      { header: "გადასახდელი / ჩასათვლელი", key: "vatBalance", width: 22, numFmt: MONEY_FORMAT },
      { header: "რეალიზაციების რაოდენობა", key: "revenueCount", width: 18 },
      { header: "შესყიდვების რაოდენობა", key: "expenseCount", width: 18 },
    ],
    vatSummaryRows(data, range),
  );

  addTableSheet(
    workbook,
    "რეალიზაცია",
    [
      { header: "თარიღი", key: "date", width: 13, numFmt: DATE_FORMAT },
      { header: "დოკუმენტი", key: "docNumber", width: 18 },
      { header: "მომხმარებელი", key: "customer", width: 24 },
      { header: "შეკვეთა", key: "order", width: 16 },
      { header: "აღწერა", key: "description", width: 34 },
      { header: "ვალუტა", key: "currency", width: 12 },
      { header: "თანხა დღგ-ს გარეშე", key: "netAmount", width: 18, numFmt: MONEY_FORMAT },
      { header: "დღგ %", key: "vatRate", width: 10, numFmt: PERCENT_FORMAT },
      { header: "დღგ", key: "vatAmount", width: 14, numFmt: MONEY_FORMAT },
      { header: "სრული თანხა", key: "grossAmount", width: 16, numFmt: MONEY_FORMAT },
      { header: "დღგ-სგან გათავისუფლებული", key: "vatExempt", width: 18 },
      { header: "ექსპორტი", key: "isExport", width: 12 },
      { header: "გადახდის თარიღი", key: "receivedAt", width: 14, numFmt: DATE_FORMAT },
      { header: "სტატუსი", key: "status", width: 14 },
    ],
    data.revenues.map((row) => ({
      date: row.date,
      docNumber: row.docNumber,
      customer: row.customer?.displayName ?? "",
      order: row.order?.orderNumber ?? "",
      description: row.description ?? "",
      currency: displayCurrency(row.currency),
      netAmount: moneyNumber(row.netAmount),
      vatRate: Number(dec(row.vatRate).toString()),
      vatAmount: moneyNumber(row.vatAmount),
      grossAmount: moneyNumber(row.grossAmount),
      vatExempt: yesNo(row.isVatExempt),
      isExport: yesNo(row.isExport),
      receivedAt: row.receivedAt,
      status: DOC_STATUS_GE[row.status] ?? row.status,
    })),
  );

  addTableSheet(
    workbook,
    "შესყიდვები",
    [
      { header: "თარიღი", key: "date", width: 13, numFmt: DATE_FORMAT },
      { header: "დოკუმენტი", key: "docNumber", width: 18 },
      { header: "მომწოდებელი", key: "supplier", width: 24 },
      { header: "ფილა", key: "slab", width: 16 },
      { header: "კატეგორია", key: "category", width: 22 },
      { header: "აღწერა", key: "description", width: 34 },
      { header: "ვალუტა", key: "currency", width: 12 },
      { header: "თანხა დღგ-ს გარეშე", key: "netAmount", width: 18, numFmt: MONEY_FORMAT },
      { header: "დღგ %", key: "vatRate", width: 10, numFmt: PERCENT_FORMAT },
      { header: "ჩასათვლელი დღგ", key: "inputVatAmount", width: 16, numFmt: MONEY_FORMAT },
      { header: "სრული თანხა", key: "grossAmount", width: 16, numFmt: MONEY_FORMAT },
      { header: "დღგ ჩასათვლელია", key: "vatDeductible", width: 14 },
      { header: "ბიზნესთან დაკავშირებულია", key: "businessRelated", width: 18 },
      { header: "უკუდაბეგვრა", key: "reverseCharge", width: 14 },
      { header: "საბუთის ნომერი", key: "documentRef", width: 18 },
      { header: "სტატუსი", key: "status", width: 14 },
    ],
    data.expenses.map((row) => ({
      date: row.date,
      docNumber: row.docNumber,
      supplier: row.supplier?.name ?? "",
      slab: row.slab?.slabCode ?? "",
      category: EXPENSE_CATEGORY_GE[row.category] ?? row.category,
      description: row.description ?? "",
      currency: displayCurrency(row.currency),
      netAmount: moneyNumber(row.netAmount),
      vatRate: Number(dec(row.vatRate).toString()),
      inputVatAmount: moneyNumber(row.inputVatAmount),
      grossAmount: moneyNumber(row.grossAmount),
      vatDeductible: yesNo(row.vatDeductible),
      businessRelated: yesNo(row.isBusinessRelated),
      reverseCharge: yesNo(row.reverseCharge),
      documentRef: row.documentRef ?? "",
      status: DOC_STATUS_GE[row.status] ?? row.status,
    })),
  );

  addTableSheet(
    workbook,
    "ხელფასი",
    [
      { header: "პერიოდი", key: "period", width: 12 },
      { header: "სტატუსი", key: "status", width: 14 },
      { header: "თანამშრომელი", key: "employee", width: 24 },
      { header: "პირადი ნომერი", key: "personalNo", width: 16 },
      { header: "პოზიცია", key: "position", width: 22 },
      { header: "ბრუტო", key: "grossSalary", width: 14, numFmt: MONEY_FORMAT },
      { header: "საშემოსავლო", key: "pitAmount", width: 14, numFmt: MONEY_FORMAT },
      { header: "პენსია დასაქმებული", key: "pensionEmp", width: 16, numFmt: MONEY_FORMAT },
      { header: "პენსია დამსაქმებელი", key: "pensionEr", width: 16, numFmt: MONEY_FORMAT },
      { header: "ნეტო", key: "netPay", width: 14, numFmt: MONEY_FORMAT },
    ],
    data.payrollRuns.flatMap((run) =>
      run.payslips.length > 0
        ? run.payslips.map((slip) => ({
            period: run.period,
            status: DOC_STATUS_GE[run.status] ?? run.status,
            employee: slip.employee.name,
            personalNo: slip.employee.personalNo ?? "",
            position: slip.employee.position ?? "",
            grossSalary: moneyNumber(slip.grossSalary),
            pitAmount: moneyNumber(slip.pitAmount),
            pensionEmp: moneyNumber(slip.pensionEmp),
            pensionEr: moneyNumber(slip.pensionEr),
            netPay: moneyNumber(slip.netPay),
          }))
        : [
            {
              period: run.period,
              status: DOC_STATUS_GE[run.status] ?? run.status,
              employee: "",
              personalNo: "",
              position: "",
              grossSalary: moneyNumber(run.totalGross),
              pitAmount: moneyNumber(run.totalPit),
              pensionEmp: moneyNumber(run.totalPensionEmp),
              pensionEr: moneyNumber(run.totalPensionEr),
              netPay: moneyNumber(run.totalNet),
            },
          ],
    ),
  );

  addTableSheet(
    workbook,
    "თანამშრომლები",
    [
      { header: "სახელი", key: "name", width: 24 },
      { header: "პირადი ნომერი", key: "personalNo", width: 16 },
      { header: "პოზიცია", key: "position", width: 22 },
      { header: "ბრუტო ხელფასი", key: "grossSalary", width: 16, numFmt: MONEY_FORMAT },
      { header: "საპენსიო", key: "pensionOptIn", width: 12 },
      { header: "აქტიური", key: "isActive", width: 12 },
      { header: "დაწყების თარიღი", key: "startedAt", width: 14, numFmt: DATE_FORMAT },
      { header: "შენიშვნა", key: "notes", width: 34 },
    ],
    data.employees.map((row) => ({
      name: row.name,
      personalNo: row.personalNo ?? "",
      position: row.position ?? "",
      grossSalary: moneyNumber(row.grossSalary),
      pensionOptIn: yesNo(row.pensionOptIn),
      isActive: yesNo(row.isActive),
      startedAt: row.startedAt,
      notes: row.notes ?? "",
    })),
  );

  addTableSheet(
    workbook,
    "მოგების გადასახადი",
    [
      { header: "პერიოდი", key: "period", width: 12 },
      { header: "დივიდენდი", key: "netDividend", width: 16, numFmt: MONEY_FORMAT },
      { header: "დივიდენდის მოგების გადასახადი", key: "dividendCit", width: 24, numFmt: MONEY_FORMAT },
      { header: "დაკავებული გადასახადი", key: "withholding", width: 20, numFmt: MONEY_FORMAT },
      { header: "არასამეწარმეო ხარჯები", key: "nonBusiness", width: 20, numFmt: MONEY_FORMAT },
      { header: "პირობითი მოგების გადასახადი", key: "deemedCit", width: 24, numFmt: MONEY_FORMAT },
      { header: "სულ", key: "total", width: 16, numFmt: MONEY_FORMAT },
    ],
    citSummaryRows(data, range),
  );

  addTableSheet(
    workbook,
    "დივიდენდები",
    [
      { header: "თარიღი", key: "date", width: 13, numFmt: DATE_FORMAT },
      { header: "დოკუმენტი", key: "docNumber", width: 18 },
      { header: "მიმღების ტიპი", key: "recipientType", width: 24 },
      { header: "მიმღები", key: "recipientName", width: 24 },
      { header: "დივიდენდი", key: "netDividend", width: 16, numFmt: MONEY_FORMAT },
      { header: "მოგების გადასახადი", key: "citAmount", width: 18, numFmt: MONEY_FORMAT },
      { header: "დაკავებული გადასახადი", key: "withholdingAmount", width: 18, numFmt: MONEY_FORMAT },
      { header: "ვალუტა", key: "currency", width: 12 },
      { header: "სტატუსი", key: "status", width: 14 },
      { header: "შენიშვნა", key: "notes", width: 34 },
    ],
    data.dividends.map((row) => ({
      date: row.date,
      docNumber: row.docNumber,
      recipientType: RECIPIENT_TYPE_GE[row.recipientType] ?? row.recipientType,
      recipientName: row.recipientName ?? "",
      netDividend: moneyNumber(row.netDividend),
      citAmount: moneyNumber(row.citAmount),
      withholdingAmount: moneyNumber(row.withholdingAmount),
      currency: displayCurrency(row.currency),
      status: DOC_STATUS_GE[row.status] ?? row.status,
      notes: row.notes ?? "",
    })),
  );

  addTableSheet(
    workbook,
    "ქონება",
    [
      { header: "წელი", key: "year", width: 10 },
      { header: "აქტივი", key: "name", width: 28 },
      { header: "შეძენის თარიღი", key: "acquiredAt", width: 14, numFmt: DATE_FORMAT },
      { header: "ღირებულება", key: "cost", width: 16, numFmt: MONEY_FORMAT },
      { header: "საბალანსო ღირებულება", key: "bookValue", width: 18, numFmt: MONEY_FORMAT },
      { header: "ცვეთის %", key: "depreciationRate", width: 12, numFmt: PERCENT_FORMAT },
      { header: "უძრავი ქონება", key: "realEstate", width: 14 },
      { header: "კოეფიციენტი", key: "multiplier", width: 12, numFmt: PERCENT_FORMAT },
      { header: "დასაბეგრი ბაზა", key: "taxableBase", width: 18, numFmt: MONEY_FORMAT },
      { header: "გადასახადი", key: "tax", width: 16, numFmt: MONEY_FORMAT },
      { header: "აქტიური", key: "active", width: 12 },
      { header: "შენიშვნა", key: "notes", width: 34 },
    ],
    propertyRows(data, range),
  );

  addTableSheet(
    workbook,
    "დეკლარაციები",
    [
      { header: "ტიპი", key: "type", width: 34 },
      { header: "პერიოდი", key: "period", width: 12 },
      { header: "სტატუსი", key: "status", width: 14 },
      { header: "გადასახდელი", key: "amountDue", width: 16, numFmt: MONEY_FORMAT },
      { header: "ვადა", key: "dueDate", width: 14, numFmt: DATE_FORMAT },
      { header: "წარდგენილი", key: "filedAt", width: 14, numFmt: DATE_FORMAT },
      { header: "გადახდილი", key: "paidAt", width: 14, numFmt: DATE_FORMAT },
      { header: "გამომავალი დღგ", key: "outputVat", width: 16, numFmt: MONEY_FORMAT },
      { header: "ჩასათვლელი დღგ", key: "deductibleInputVat", width: 16, numFmt: MONEY_FORMAT },
      { header: "დღგ ნაშთი", key: "vatDue", width: 16, numFmt: MONEY_FORMAT },
      { header: "თანამშრომლები", key: "employeeCount", width: 14 },
      { header: "საშემოსავლო", key: "totalPit", width: 16, numFmt: MONEY_FORMAT },
      { header: "პენსია", key: "totalPension", width: 16, numFmt: MONEY_FORMAT },
      { header: "მოგების გადასახადი", key: "citAmount", width: 18, numFmt: MONEY_FORMAT },
    ],
    data.taxReturns.map((row) => {
      const computed = jsonRecord(row.computed);
      const pensionEmp = computedNumber(computed, "totalPensionEmp") ?? 0;
      const pensionEr = computedNumber(computed, "totalPensionEr") ?? 0;
      return {
        type: TAX_TYPE_GE[row.type] ?? row.type,
        period: row.period,
        status: TAX_STATUS_GE[row.status] ?? row.status,
        amountDue: moneyNumber(row.amountDue),
        dueDate: row.dueDate,
        filedAt: row.filedAt,
        paidAt: row.paidAt,
        outputVat: computedNumber(computed, "outputVat"),
        deductibleInputVat: computedNumber(computed, "deductibleInputVat"),
        vatDue: computedNumber(computed, "vatDue"),
        employeeCount: computedNumber(computed, "employeeCount"),
        totalPit: computedNumber(computed, "totalPit"),
        totalPension: pensionEmp + pensionEr,
        citAmount: computedNumber(computed, "citAmount"),
      };
    }),
  );

  addSettingsSheet(workbook, data.settings);

  return workbook;
}

export async function buildFinanceExportBuffer(range: FinanceExportRange): Promise<Buffer> {
  const data = await getFinanceExportData(range);
  const workbook = createFinanceExportWorkbook(data, range);
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
}
