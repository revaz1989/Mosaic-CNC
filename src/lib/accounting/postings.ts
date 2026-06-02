import { Decimal, type DecimalInput, money } from "@/lib/decimal";
import { vatOnNet } from "@/lib/tax/vat";
import type { ExpenseCategoryValue } from "@/lib/validation/finance";

export interface PostingLine {
  accountCode: string;
  description?: string;
  debit?: string;
  credit?: string;
  partnerType?: string;
  partnerId?: string | null;
}

export interface RevenuePostingInput {
  netAmount: DecimalInput;
  vatAmount: DecimalInput;
  isExport: boolean;
  customerId?: string | null;
  orderId?: string | null;
}

export interface ExpensePostingInput {
  category: ExpenseCategoryValue;
  netAmount: DecimalInput;
  vatRate: DecimalInput;
  inputVatAmount: DecimalInput;
  grossAmount: DecimalInput;
  vatDeductible: boolean;
  reverseCharge: boolean;
  supplierId?: string | null;
  slabId?: string | null;
}

export interface PayrollPostingInput {
  totalGross: DecimalInput;
  totalPit: DecimalInput;
  totalPensionEmp: DecimalInput;
  totalPensionEr: DecimalInput;
  totalNet: DecimalInput;
}

export interface SalaryPaymentPostingInput {
  totalNet: DecimalInput;
}

export interface DividendPostingInput {
  netDividend: DecimalInput;
  withholdingAmount: DecimalInput;
  citAmount: DecimalInput;
}

export interface FixedAssetPostingInput {
  cost: DecimalInput;
}

export interface FixedAssetDepreciationPostingInput {
  amount: DecimalInput;
}

export interface TaxPaymentPostingInput {
  type: "VAT" | "PAYROLL" | "CIT" | "PROPERTY";
  amountDue: DecimalInput;
  computed?: Record<string, unknown> | null;
}

export function expenseMainAccountCode(
  input: Pick<ExpensePostingInput, "category" | "slabId">,
): string {
  switch (input.category) {
    case "MATERIAL":
      return input.slabId ? "1200" : "5100";
    case "CONSUMABLE":
      return "1210";
    case "FIXED_ASSET":
      return "1500";
    case "SALARY":
      return "5200";
    case "RENT":
      return "5500";
    case "UTILITIES":
      return "5400";
    case "SERVICES":
    case "SERVICES_NONRES":
      return "5600";
    case "TAX":
      return "5700";
    case "REPRESENTATION":
      return "5800";
    case "OTHER":
    default:
      return "5900";
  }
}

function positive(value: DecimalInput): boolean {
  return money(value).greaterThan(0);
}

function debit(
  accountCode: string,
  amount: DecimalInput,
  description?: string,
  extra?: Partial<PostingLine>,
): PostingLine {
  return {
    accountCode,
    description,
    debit: money(amount).toString(),
    credit: "0",
    ...extra,
  };
}

function credit(
  accountCode: string,
  amount: DecimalInput,
  description?: string,
  extra?: Partial<PostingLine>,
): PostingLine {
  return {
    accountCode,
    description,
    debit: "0",
    credit: money(amount).toString(),
    ...extra,
  };
}

export function buildRevenuePostingLines(
  input: RevenuePostingInput,
): PostingLine[] {
  const net = money(input.netAmount);
  const vat = money(input.vatAmount);
  const gross = net.add(vat);
  const revenueAccount = input.isExport ? "4100" : "4000";
  const partner = input.customerId
    ? { partnerType: "Customer", partnerId: input.customerId }
    : undefined;

  return [
    debit("1100", gross, "Customer invoice", partner),
    credit(
      revenueAccount,
      net,
      input.isExport ? "Export sale" : "Sale",
      partner,
    ),
    ...(positive(vat) ? [credit("2100", vat, "Output VAT", partner)] : []),
  ];
}

export function buildExpensePostingLines(
  input: ExpensePostingInput,
): PostingLine[] {
  const net = money(input.netAmount);
  const invoiceVat = money(vatOnNet(net, input.vatRate));
  const inputVat = money(input.inputVatAmount);
  const gross = money(input.grossAmount);
  const mainAccount = expenseMainAccountCode(input);
  const nonDeductibleVat = Decimal.max(invoiceVat.minus(inputVat), 0);
  const mainDebit = net.add(nonDeductibleVat);
  const supplierPartner = input.supplierId
    ? { partnerType: "Supplier", partnerId: input.supplierId }
    : undefined;
  const slabPartner = input.slabId
    ? { partnerType: "Slab", partnerId: input.slabId }
    : undefined;
  const partner = slabPartner ?? supplierPartner;
  const payable = input.reverseCharge ? net : gross;

  return [
    debit(mainAccount, mainDebit, input.category, partner),
    ...(positive(inputVat)
      ? [debit("2110", inputVat, "Input VAT", supplierPartner)]
      : []),
    credit("2000", payable, "Supplier payable", supplierPartner),
    ...(input.reverseCharge && positive(invoiceVat)
      ? [credit("2100", invoiceVat, "Reverse-charge VAT", supplierPartner)]
      : []),
  ];
}

export function buildPayrollPostingLines(
  input: PayrollPostingInput,
): PostingLine[] {
  const gross = money(input.totalGross);
  const pit = money(input.totalPit);
  const pensionEmp = money(input.totalPensionEmp);
  const pensionEr = money(input.totalPensionEr);
  const net = money(input.totalNet);
  const pensionTotal = pensionEmp.add(pensionEr);
  return [
    debit("5200", gross.add(pensionEr), "Payroll expense"),
    ...(positive(net) ? [credit("2200", net, "Net salary payable")] : []),
    ...(positive(pit) ? [credit("2210", pit, "Payroll PIT payable")] : []),
    ...(positive(pensionTotal)
      ? [credit("2220", pensionTotal, "Pension payable")]
      : []),
  ];
}

export function buildSalaryPaymentPostingLines(
  input: SalaryPaymentPostingInput,
): PostingLine[] {
  const net = money(input.totalNet);
  return [
    debit("2200", net, "Net salaries paid"),
    credit("1000", net, "Salary payment"),
  ];
}

export function buildDividendPostingLines(
  input: DividendPostingInput,
): PostingLine[] {
  const netDividend = money(input.netDividend);
  const withholding = money(input.withholdingAmount);
  const cit = money(input.citAmount);
  const recipientPayable = netDividend.minus(withholding);
  return [
    debit("3000", netDividend, "Dividend distribution"),
    ...(positive(cit) ? [debit("5700", cit, "Dividend profit tax")] : []),
    ...(positive(recipientPayable)
      ? [credit("2400", recipientPayable, "Dividend payable")]
      : []),
    ...(positive(withholding)
      ? [credit("2210", withholding, "Dividend withholding tax")]
      : []),
    ...(positive(cit) ? [credit("2300", cit, "Profit tax payable")] : []),
  ];
}

export function buildFixedAssetPostingLines(
  input: FixedAssetPostingInput,
): PostingLine[] {
  const cost = money(input.cost);
  return [
    debit("1500", cost, "Fixed asset acquisition"),
    credit("2000", cost, "Fixed asset payable"),
  ];
}

export function buildFixedAssetDepreciationPostingLines(
  input: FixedAssetDepreciationPostingInput,
): PostingLine[] {
  const amount = money(input.amount);
  return [
    debit("5300", amount, "Fixed asset depreciation"),
    credit("1510", amount, "Accumulated depreciation"),
  ];
}

function decimalFromComputed(value: unknown): Decimal {
  if (typeof value === "number" || typeof value === "string") {
    return money(value);
  }
  return new Decimal(0);
}

export function buildTaxPaymentPostingLines(
  input: TaxPaymentPostingInput,
): PostingLine[] {
  const amount = money(input.amountDue);

  if (input.type === "VAT") {
    const outputVat = decimalFromComputed(input.computed?.outputVat);
    const deductibleInputVat = decimalFromComputed(
      input.computed?.deductibleInputVat,
    );

    if (positive(outputVat) || positive(deductibleInputVat)) {
      const inputApplied = Decimal.min(deductibleInputVat, outputVat);
      const cashPayment = Decimal.max(outputVat.minus(inputApplied), 0);
      return [
        ...(positive(outputVat)
          ? [debit("2100", outputVat, "VAT return settlement")]
          : []),
        ...(positive(inputApplied)
          ? [credit("2110", inputApplied, "Input VAT credited")]
          : []),
        ...(positive(cashPayment)
          ? [credit("1000", cashPayment, "Tax payment")]
          : []),
      ];
    }

    if (!positive(amount)) return [];
    return [
      debit("2100", amount, "VAT paid"),
      credit("1000", amount, "Tax payment"),
    ];
  }

  if (!positive(amount)) return [];

  if (input.type === "PAYROLL") {
    const pit = decimalFromComputed(input.computed?.totalPit);
    const pension = decimalFromComputed(input.computed?.totalPensionEmp).add(
      decimalFromComputed(input.computed?.totalPensionEr),
    );
    const known = pit.add(pension);
    if (positive(known)) {
      return [
        ...(positive(pit) ? [debit("2210", pit, "PIT paid")] : []),
        ...(positive(pension) ? [debit("2220", pension, "Pension paid")] : []),
        credit("1000", known, "Tax payment"),
      ];
    }
  }
  if (input.type === "CIT") {
    return [
      debit("2300", amount, "Profit tax paid"),
      credit("1000", amount, "Tax payment"),
    ];
  }
  return [
    debit("5700", amount, "Tax paid"),
    credit("1000", amount, "Tax payment"),
  ];
}
