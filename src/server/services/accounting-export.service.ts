import ExcelJS from "exceljs";
import { Decimal, money } from "@/lib/decimal";
import {
  getAccountCard,
  getChessStatement,
  getGeneralLedger,
  getJournalOrderSummary,
  getTrialBalance,
  listPostableAccounts,
  type TrialBalanceFilters,
} from "@/server/services/accounting.service";
import {
  DEFAULT_ACCOUNTING_REPORT_SECTIONS,
  type AccountingReportSection,
} from "@/lib/validation/accounting";
import { parseReportSections } from "@/server/services/custom-report.service";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONEY_FORMAT = '#,##0.00;[Red]-#,##0.00;"-"';
const DATE_FORMAT = "yyyy-mm-dd";
const HEADER_FILL = "FF1F2937";
const HEADER_FONT = "FFFFFFFF";
const TOTAL_FILL = "FFF3F4F6";

export type AccountingExportLocale = "en" | "ka";

const EXPORT_LABELS = {
  en: {
    sheets: {
      summary: "Summary",
      trialBalance: "Trial balance",
      generalLedger: "General ledger",
      accountCards: "Account cards",
      journalOrders: "Journal orders",
      chessStatement: "Chess statement",
      exportInfo: "Export info",
    },
    columns: {
      code: "Code",
      name: "Name",
      debit: "Debit",
      credit: "Credit",
      balance: "Balance",
      date: "Date",
      entry: "Entry",
      sourceType: "Source type",
      sourceKey: "Source key",
      sourceNumber: "Source document",
      accountCode: "Account code",
      accountName: "Account name",
      description: "Description",
      currency: "Currency",
      exchangeRate: "Exchange rate",
      foreignDebit: "Foreign debit",
      foreignCredit: "Foreign credit",
      baseDebit: "Debit (GEL)",
      baseCredit: "Credit (GEL)",
      rowType: "Row type",
      memo: "Memo",
      runningBalance: "Running balance",
      openingBalance: "Opening balance",
      periodDebit: "Period debit",
      periodCredit: "Period credit",
      closingBalance: "Closing balance",
      entries: "Entries",
      debitAccount: "Debit account",
      total: "Total",
      value: "Value",
      metric: "Metric",
    },
    values: {
      reportTitle: "Accounting reports",
      generatedAt: "Generated at",
      range: "Range",
      from: "From",
      to: "To",
      allPeriods: "All periods",
      start: "start",
      end: "end",
      baseCurrency: "Base currency",
      postedOnly: "Posted journals only",
      yes: "Yes",
      totals: "Totals",
      opening: "Opening",
      movement: "Movement",
      rowCount: "Rows",
      accountCards: "Account cards",
    },
  },
  ka: {
    sheets: {
      summary: "შეჯამება",
      trialBalance: "ბრუნვითი ბალანსი",
      generalLedger: "მთავარი წიგნი",
      accountCards: "ანგარიშის ბარათები",
      journalOrders: "ჟურნალ-ორდერები",
      chessStatement: "ჭადრაკული უწყისი",
      exportInfo: "ექსპორტის ინფორმაცია",
    },
    columns: {
      code: "კოდი",
      name: "დასახელება",
      debit: "დებეტი",
      credit: "კრედიტი",
      balance: "ნაშთი",
      date: "თარიღი",
      entry: "გატარება",
      sourceType: "წყაროს ტიპი",
      sourceKey: "წყაროს კოდი",
      sourceNumber: "წყაროს დოკუმენტი",
      accountCode: "ანგარიშის კოდი",
      accountName: "ანგარიშის დასახელება",
      description: "აღწერა",
      currency: "ვალუტა",
      exchangeRate: "გაცვლითი კურსი",
      foreignDebit: "უცხოური დებეტი",
      foreignCredit: "უცხოური კრედიტი",
      baseDebit: "დებეტი (GEL)",
      baseCredit: "კრედიტი (GEL)",
      rowType: "სტრიქონის ტიპი",
      memo: "შენიშვნა",
      runningBalance: "მიმდინარე ნაშთი",
      openingBalance: "საწყისი ნაშთი",
      periodDebit: "პერიოდის დებეტი",
      periodCredit: "პერიოდის კრედიტი",
      closingBalance: "საბოლოო ნაშთი",
      entries: "გატარებები",
      debitAccount: "დებეტის ანგარიში",
      total: "ჯამი",
      value: "მნიშვნელობა",
      metric: "მაჩვენებელი",
    },
    values: {
      reportTitle: "საბუღალტრო ანგარიშგებები",
      generatedAt: "შექმნის დრო",
      range: "პერიოდი",
      from: "დან",
      to: "მდე",
      allPeriods: "ყველა პერიოდი",
      start: "დასაწყისი",
      end: "დასასრული",
      baseCurrency: "საბაზო ვალუტა",
      postedOnly: "მხოლოდ დაფიქსირებული გატარებები",
      yes: "დიახ",
      totals: "ჯამი",
      opening: "საწყისი",
      movement: "მოძრაობა",
      rowCount: "სტრიქონები",
      accountCards: "ანგარიშის ბარათები",
    },
  },
} as const;

export interface AccountingExportRange extends TrialBalanceFilters {
  fromText?: string;
  toText?: string;
  label: string;
  sections?: AccountingReportSection[];
}

export type AccountingExportRangeParseResult =
  | { ok: true; range: AccountingExportRange }
  | { ok: false; message: string };

interface ColumnSpec {
  header: string;
  key: string;
  width: number;
  numFmt?: string;
}

type ExportCell = string | number | Date | null;
type ExportRow = Record<string, ExportCell>;

export interface AccountingExportData {
  trialBalance: Awaited<ReturnType<typeof getTrialBalance>>;
  generalLedger: Awaited<ReturnType<typeof getGeneralLedger>>;
  accountCards: NonNullable<Awaited<ReturnType<typeof getAccountCard>>>[];
  journalOrders: Awaited<ReturnType<typeof getJournalOrderSummary>>;
  chess: Awaited<ReturnType<typeof getChessStatement>>;
}

export function parseAccountingExportLocale(
  searchParams: URLSearchParams,
): AccountingExportLocale {
  return searchParams.get("locale") === "ka" ? "ka" : "en";
}

function parseDateParam(value: string | null, endOfDay: boolean): Date | undefined {
  if (!value || !ISO_DATE.test(value)) return undefined;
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

export function parseAccountingExportRange(
  searchParams: URLSearchParams,
): AccountingExportRangeParseResult {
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
  if (fromRaw && !from) return { ok: false, message: "Invalid from date. Use YYYY-MM-DD." };
  if (toRaw && !to) return { ok: false, message: "Invalid to date. Use YYYY-MM-DD." };
  if (from && to && from.getTime() > to.getTime()) {
    return { ok: false, message: "From date must be before to date." };
  }

  const fromText = fromRaw ?? undefined;
  const toText = toRaw ?? undefined;
  const label =
    fromText || toText
      ? `${fromText ?? "start"} - ${toText ?? "end"}`
      : "all-periods";
  return {
    ok: true,
    range: {
      from,
      to,
      fromText,
      toText,
      label,
      sections: parseReportSections(searchParams.get("sections") ?? undefined),
    },
  };
}

export function buildAccountingExportFilename(
  range: AccountingExportRange,
  generatedAt = new Date(),
): string {
  const date = generatedAt.toISOString().slice(0, 10);
  const rangePart =
    range.fromText && range.toText
      ? `${range.fromText}_to_${range.toText}`
      : range.fromText
        ? `from_${range.fromText}`
        : range.toText
          ? `to_${range.toText}`
          : "all-periods";
  return `accounting-reports-${rangePart}-${date}.xlsx`;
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
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    row.alignment = { vertical: "middle", wrapText: true };
    row.eachCell((cell) => {
      cell.border = {
        top: { style: "thin", color: { argb: "FFE5E7EB" } },
      };
    });
  });
}

function styleTotalRows(sheet: ExcelJS.Worksheet, totalLabel: string): void {
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const values = Array.isArray(row.values) ? row.values : [];
    const hasTotalLabel = values.some((value) => value === totalLabel);
    if (!hasTotalLabel) return;
    row.font = { bold: true };
    row.eachCell((cell) => {
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: TOTAL_FILL },
      };
    });
  });
}

function addTableSheet(
  workbook: ExcelJS.Workbook,
  name: string,
  columns: ColumnSpec[],
  rows: ExportRow[],
  totalLabel?: string,
): ExcelJS.Worksheet {
  const sheet = workbook.addWorksheet(name);
  sheet.columns = columns.map((column) => ({
    header: column.header,
    key: column.key,
    width: column.width,
  }));
  sheet.addRows(rows);
  styleWorksheet(sheet, columns);
  if (totalLabel) styleTotalRows(sheet, totalLabel);
  return sheet;
}

function moneyNumber(value: Decimal.Value): number {
  return Number(money(value).toString());
}

function foreignMoneyNumber(value: Decimal.Value | null | undefined): number | null {
  if (value === null || value === undefined || new Decimal(value).eq(0)) return null;
  return moneyNumber(value);
}

function localizedName(value: unknown, fallback: string, locale: string): string {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    const localized = record[locale];
    if (typeof localized === "string" && localized.trim()) return localized;
  }
  return fallback;
}

function sourceLabel(value: string): string {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function displayRange(
  range: AccountingExportRange,
  labels: (typeof EXPORT_LABELS)[AccountingExportLocale],
): string {
  if (!range.fromText && !range.toText) return labels.values.allPeriods;
  return `${range.fromText ?? labels.values.start} - ${range.toText ?? labels.values.end}`;
}

function addSummarySheet(
  workbook: ExcelJS.Workbook,
  data: AccountingExportData,
  range: AccountingExportRange,
  generatedAt: Date,
  labels: (typeof EXPORT_LABELS)[AccountingExportLocale],
): void {
  const sheet = workbook.addWorksheet(labels.sheets.summary);
  sheet.columns = [
    { header: labels.columns.metric, key: "metric", width: 30 },
    { header: labels.columns.value, key: "value", width: 36 },
  ];
  sheet.addRows([
    { metric: labels.values.reportTitle, value: labels.values.reportTitle },
    { metric: labels.values.generatedAt, value: generatedAt },
    { metric: labels.values.range, value: displayRange(range, labels) },
    { metric: labels.values.from, value: range.fromText ?? "" },
    { metric: labels.values.to, value: range.toText ?? "" },
    { metric: labels.values.baseCurrency, value: "GEL" },
    { metric: labels.values.postedOnly, value: labels.values.yes },
    { metric: labels.sheets.trialBalance, value: `${labels.values.rowCount}: ${data.trialBalance.rows.length}` },
    { metric: labels.columns.debit, value: moneyNumber(data.trialBalance.totals.debit) },
    { metric: labels.columns.credit, value: moneyNumber(data.trialBalance.totals.credit) },
    { metric: labels.columns.balance, value: moneyNumber(data.trialBalance.totals.difference) },
    { metric: labels.sheets.generalLedger, value: `${labels.values.rowCount}: ${data.generalLedger.rows.length}` },
    { metric: labels.values.accountCards, value: data.accountCards.length },
    { metric: labels.sheets.journalOrders, value: data.journalOrders.length },
    { metric: labels.sheets.chessStatement, value: data.chess.rows.length },
  ]);
  styleWorksheet(sheet, [
    { header: labels.columns.metric, key: "metric", width: 30 },
    { header: labels.columns.value, key: "value", width: 36 },
  ]);
  sheet.getCell("B3").numFmt = DATE_FORMAT;
  for (const rowNumber of [10, 11, 12]) {
    sheet.getCell(`B${rowNumber}`).numFmt = MONEY_FORMAT;
  }
}

function accountCardRows(
  data: AccountingExportData,
  labels: (typeof EXPORT_LABELS)[AccountingExportLocale],
  locale: AccountingExportLocale,
): ExportRow[] {
  return data.accountCards.flatMap((card): ExportRow[] => {
    const base: ExportRow = {
      rowType: labels.values.movement,
      accountCode: card.account.code,
      accountName: localizedName(card.account.nameI18n, card.account.name, locale),
      openingBalance: moneyNumber(card.openingBalance),
      periodDebit: null,
      periodCredit: null,
      closingBalance: moneyNumber(card.closingBalance),
      currency: "",
      exchangeRate: null,
      foreignDebit: null,
      foreignCredit: null,
    };
    const rows = card.rows.map((line): ExportRow => ({
      ...base,
      date: line.entry.date,
      entryNumber: line.entry.entryNumber,
      sourceType: sourceLabel(line.entry.sourceType),
      sourceNumber: line.entry.sourceNumber ?? "",
      memo: line.entry.memo ?? line.description ?? "",
      currency: line.currencyCode,
      exchangeRate: Number(line.exchangeRate.toString()),
      foreignDebit: foreignMoneyNumber(line.foreignDebit),
      foreignCredit: foreignMoneyNumber(line.foreignCredit),
      debit: moneyNumber(line.debit.toString()),
      credit: moneyNumber(line.credit.toString()),
      runningBalance: moneyNumber(line.runningBalance),
    }));
    return [
      ...rows,
      {
        ...base,
        rowType: labels.values.totals,
        date: null,
        entryNumber: "",
        sourceType: "",
        sourceNumber: "",
        memo: labels.values.totals,
        debit: null,
        credit: null,
        runningBalance: moneyNumber(card.closingBalance),
        periodDebit: moneyNumber(card.totals.debit),
        periodCredit: moneyNumber(card.totals.credit),
      },
    ];
  });
}

export async function getAccountingExportData(
  range: AccountingExportRange,
): Promise<AccountingExportData> {
  const filters = { from: range.from, to: range.to };
  const [accounts, trialBalance, generalLedger, journalOrders, chess] =
    await Promise.all([
      listPostableAccounts(),
      getTrialBalance(filters),
      getGeneralLedger(filters),
      getJournalOrderSummary(filters),
      getChessStatement(filters),
    ]);
  const cards = await Promise.all(
    accounts.map((account) => getAccountCard(account.id, filters)),
  );
  return {
    trialBalance,
    generalLedger,
    accountCards: cards.filter((card): card is NonNullable<typeof card> => Boolean(card)),
    journalOrders,
    chess,
  };
}

export function createAccountingExportWorkbook(
  data: AccountingExportData,
  range: AccountingExportRange,
  generatedAt = new Date(),
  locale: AccountingExportLocale = "en",
): ExcelJS.Workbook {
  const labels = EXPORT_LABELS[locale];
  const selectedSections = new Set(
    range.sections ?? DEFAULT_ACCOUNTING_REPORT_SECTIONS,
  );
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Pietra Dura";
  workbook.company = "Pietra Dura";
  workbook.subject = labels.values.reportTitle;
  workbook.keywords = "accounting,ledger,trial balance,general ledger";
  workbook.created = generatedAt;
  workbook.modified = generatedAt;
  workbook.calcProperties.fullCalcOnLoad = true;

  addSummarySheet(workbook, data, range, generatedAt, labels);

  if (selectedSections.has("trialBalance")) {
    addTableSheet(
    workbook,
    labels.sheets.trialBalance,
    [
      { header: labels.columns.code, key: "code", width: 12 },
      { header: labels.columns.name, key: "name", width: 34 },
      { header: labels.columns.debit, key: "debit", width: 16, numFmt: MONEY_FORMAT },
      { header: labels.columns.credit, key: "credit", width: 16, numFmt: MONEY_FORMAT },
      { header: labels.columns.balance, key: "balance", width: 16, numFmt: MONEY_FORMAT },
    ],
    [
      ...data.trialBalance.rows.map(({ account, debit, credit, balance }) => ({
        code: account.code,
        name: localizedName(account.nameI18n, account.name, locale),
        debit: moneyNumber(debit),
        credit: moneyNumber(credit),
        balance: moneyNumber(balance),
      })),
      {
        code: "",
        name: labels.values.totals,
        debit: moneyNumber(data.trialBalance.totals.debit),
        credit: moneyNumber(data.trialBalance.totals.credit),
        balance: moneyNumber(data.trialBalance.totals.difference),
      },
    ],
    labels.values.totals,
    );
  }

  if (selectedSections.has("generalLedger")) {
    addTableSheet(
    workbook,
    labels.sheets.generalLedger,
    [
      { header: labels.columns.date, key: "date", width: 13, numFmt: DATE_FORMAT },
      { header: labels.columns.entry, key: "entryNumber", width: 16 },
      { header: labels.columns.sourceType, key: "sourceType", width: 20 },
      { header: labels.columns.sourceNumber, key: "sourceNumber", width: 18 },
      { header: labels.columns.accountCode, key: "accountCode", width: 14 },
      { header: labels.columns.accountName, key: "accountName", width: 34 },
      { header: labels.columns.description, key: "description", width: 34 },
      { header: labels.columns.currency, key: "currency", width: 12 },
      { header: labels.columns.exchangeRate, key: "exchangeRate", width: 16, numFmt: "0.000000" },
      { header: labels.columns.foreignDebit, key: "foreignDebit", width: 16, numFmt: MONEY_FORMAT },
      { header: labels.columns.foreignCredit, key: "foreignCredit", width: 16, numFmt: MONEY_FORMAT },
      { header: labels.columns.baseDebit, key: "debit", width: 16, numFmt: MONEY_FORMAT },
      { header: labels.columns.baseCredit, key: "credit", width: 16, numFmt: MONEY_FORMAT },
    ],
    [
      ...data.generalLedger.rows.map((line) => ({
        date: line.entry.date,
        entryNumber: line.entry.entryNumber,
        sourceType: sourceLabel(line.entry.sourceType),
        sourceNumber: line.entry.sourceNumber ?? "",
        accountCode: line.account.code,
        accountName: localizedName(line.account.nameI18n, line.account.name, locale),
        description: line.description ?? line.entry.memo ?? "",
        currency: line.currencyCode,
        exchangeRate: Number(line.exchangeRate.toString()),
        foreignDebit: foreignMoneyNumber(line.foreignDebit),
        foreignCredit: foreignMoneyNumber(line.foreignCredit),
        debit: moneyNumber(line.debit.toString()),
        credit: moneyNumber(line.credit.toString()),
      })),
      {
        date: null,
        entryNumber: "",
        sourceType: "",
        sourceNumber: "",
        accountCode: "",
        accountName: labels.values.totals,
        description: "",
        currency: "",
        exchangeRate: null,
        foreignDebit: null,
        foreignCredit: null,
        debit: moneyNumber(data.generalLedger.totals.debit),
        credit: moneyNumber(data.generalLedger.totals.credit),
      },
    ],
    labels.values.totals,
    );
  }

  if (selectedSections.has("accountCard")) {
    addTableSheet(
    workbook,
    labels.sheets.accountCards,
    [
      { header: labels.columns.rowType, key: "rowType", width: 14 },
      { header: labels.columns.accountCode, key: "accountCode", width: 14 },
      { header: labels.columns.accountName, key: "accountName", width: 32 },
      { header: labels.columns.date, key: "date", width: 13, numFmt: DATE_FORMAT },
      { header: labels.columns.entry, key: "entryNumber", width: 16 },
      { header: labels.columns.sourceType, key: "sourceType", width: 20 },
      { header: labels.columns.sourceNumber, key: "sourceNumber", width: 18 },
      { header: labels.columns.memo, key: "memo", width: 32 },
      { header: labels.columns.currency, key: "currency", width: 12 },
      { header: labels.columns.exchangeRate, key: "exchangeRate", width: 16, numFmt: "0.000000" },
      { header: labels.columns.foreignDebit, key: "foreignDebit", width: 16, numFmt: MONEY_FORMAT },
      { header: labels.columns.foreignCredit, key: "foreignCredit", width: 16, numFmt: MONEY_FORMAT },
      { header: labels.columns.baseDebit, key: "debit", width: 16, numFmt: MONEY_FORMAT },
      { header: labels.columns.baseCredit, key: "credit", width: 16, numFmt: MONEY_FORMAT },
      { header: labels.columns.runningBalance, key: "runningBalance", width: 18, numFmt: MONEY_FORMAT },
      { header: labels.columns.openingBalance, key: "openingBalance", width: 18, numFmt: MONEY_FORMAT },
      { header: labels.columns.periodDebit, key: "periodDebit", width: 18, numFmt: MONEY_FORMAT },
      { header: labels.columns.periodCredit, key: "periodCredit", width: 18, numFmt: MONEY_FORMAT },
      { header: labels.columns.closingBalance, key: "closingBalance", width: 18, numFmt: MONEY_FORMAT },
    ],
    accountCardRows(data, labels, locale),
    labels.values.totals,
    );
  }

  const journalOrderEntryTotal = data.journalOrders.reduce(
    (sum, row) => sum + row.entryCount,
    0,
  );
  if (selectedSections.has("journalOrders")) {
    addTableSheet(
      workbook,
      labels.sheets.journalOrders,
      [
        { header: labels.columns.sourceType, key: "sourceType", width: 28 },
        { header: labels.columns.sourceKey, key: "sourceKey", width: 22 },
        { header: labels.columns.entries, key: "entries", width: 12 },
        { header: labels.columns.debit, key: "debit", width: 16, numFmt: MONEY_FORMAT },
        { header: labels.columns.credit, key: "credit", width: 16, numFmt: MONEY_FORMAT },
      ],
      [
        ...data.journalOrders.map((row) => ({
          sourceType: sourceLabel(row.sourceType),
          sourceKey: row.sourceType,
          entries: row.entryCount,
          debit: moneyNumber(row.debit),
          credit: moneyNumber(row.credit),
        })),
        {
          sourceType: labels.values.totals,
          sourceKey: "",
          entries: journalOrderEntryTotal,
          debit: moneyNumber(data.generalLedger.totals.debit),
          credit: moneyNumber(data.generalLedger.totals.credit),
        },
      ],
      labels.values.totals,
    );
  }

  const chessColumns: ColumnSpec[] = [
    { header: labels.columns.debitAccount, key: "debitAccount", width: 34 },
    ...data.chess.creditAccounts.map((account) => ({
      header: `${account.code} ${localizedName(account.nameI18n, account.name, locale)}`,
      key: `credit_${account.code}`,
      width: 18,
      numFmt: MONEY_FORMAT,
    })),
    { header: labels.columns.total, key: "total", width: 16, numFmt: MONEY_FORMAT },
  ];
  const chessRows = data.chess.rows.map((row) => {
    const cells: ExportRow = {
      debitAccount: `${row.debitAccount.code} ${localizedName(row.debitAccount.nameI18n, row.debitAccount.name, locale)}`,
      total: moneyNumber(row.total),
    };
    for (const cell of row.cells) {
      cells[`credit_${cell.creditAccountCode}`] = moneyNumber(cell.amount);
    }
    return cells;
  });
  if (data.chess.rows.length > 0) {
    const totalRow: ExportRow = {
      debitAccount: labels.values.totals,
      total: moneyNumber(
        data.chess.rows.reduce(
          (sum, row) => sum.add(row.total),
          new Decimal(0),
        ),
      ),
    };
    for (const account of data.chess.creditAccounts) {
      totalRow[`credit_${account.code}`] = moneyNumber(
        data.chess.rows.reduce((sum, row) => {
          const cell = row.cells.find(
            (item) => item.creditAccountCode === account.code,
          );
          return sum.add(cell?.amount ?? 0);
        }, new Decimal(0)),
      );
    }
    chessRows.push(totalRow);
  }
  if (selectedSections.has("chess")) {
    addTableSheet(
      workbook,
      labels.sheets.chessStatement,
      chessColumns,
      chessRows,
      labels.values.totals,
    );
  }

  const meta = workbook.addWorksheet(labels.sheets.exportInfo);
  meta.addRows([
    [labels.values.generatedAt, generatedAt],
    [labels.values.range, displayRange(range, labels)],
    [labels.values.from, range.fromText ?? ""],
    [labels.values.to, range.toText ?? ""],
    [labels.values.baseCurrency, "GEL"],
    [labels.values.postedOnly, labels.values.yes],
  ]);
  meta.getColumn(1).width = 18;
  meta.getColumn(2).width = 30;
  meta.getColumn(2).numFmt = DATE_FORMAT;

  return workbook;
}

export async function buildAccountingExportBuffer(
  range: AccountingExportRange,
  locale: AccountingExportLocale = "en",
): Promise<Buffer> {
  const data = await getAccountingExportData(range);
  const workbook = createAccountingExportWorkbook(data, range, new Date(), locale);
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
