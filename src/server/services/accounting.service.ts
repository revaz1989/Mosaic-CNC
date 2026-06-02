import { prisma } from "@/lib/db";
import { Decimal, money } from "@/lib/decimal";
import {
  accountingPeriod,
  accountingPeriodRange,
  allocateChessStatement,
  BASE_CURRENCY,
  hasExactlyOneSide,
  ledgerTotals,
  normalBalanceAmount,
  signedNormalBalanceAmount,
} from "@/lib/accounting/accounting-core";
import { nextJournalNumber } from "@/lib/codes";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import type { ExchangeRateImportRow } from "@/lib/csv/exchange-rates";
import type {
  CreateManualJournalEntryInput,
  JournalEntryFilterInput,
  PostOpeningBalancesInput,
  UpsertExchangeRateInput,
} from "@/lib/validation/accounting";
import type { Prisma } from "@/generated/prisma";

export const DEFAULT_ACCOUNTING_CURRENCIES = [
  { code: "GEL", name: "Georgian Lari", symbol: "₾", isBase: true },
  { code: "USD", name: "US Dollar", symbol: "$", isBase: false },
  { code: "EUR", name: "Euro", symbol: "€", isBase: false },
] as const;

export const DEFAULT_CHART_OF_ACCOUNTS = [
  ["1000", "Cash and bank", "ნაღდი და ბანკი", "ASSET", "DEBIT"],
  ["1100", "Accounts receivable", "დებიტორული დავალიანება", "ASSET", "DEBIT"],
  ["1200", "Stone inventory", "ქვის მარაგი", "ASSET", "DEBIT"],
  ["1210", "Consumables inventory", "სახარჯი მასალების მარაგი", "ASSET", "DEBIT"],
  ["1300", "Work in progress", "დაუმთავრებელი წარმოება", "ASSET", "DEBIT"],
  ["1500", "Fixed assets", "ძირითადი საშუალებები", "ASSET", "DEBIT"],
  ["1510", "Accumulated depreciation", "დაგროვილი ცვეთა", "ASSET", "CREDIT"],
  ["2000", "Accounts payable", "კრედიტორული დავალიანება", "LIABILITY", "CREDIT"],
  ["2100", "VAT payable", "გადასახდელი დღგ", "LIABILITY", "CREDIT"],
  ["2110", "Input VAT receivable", "ჩასათვლელი დღგ", "ASSET", "DEBIT"],
  ["2200", "Salary payable", "გადასახდელი ხელფასი", "LIABILITY", "CREDIT"],
  ["2210", "PIT payable", "საშემოსავლო გადასახადი", "LIABILITY", "CREDIT"],
  ["2220", "Pension payable", "საპენსიო ვალდებულება", "LIABILITY", "CREDIT"],
  ["2300", "Profit tax payable", "მოგების გადასახადი", "LIABILITY", "CREDIT"],
  ["2400", "Dividend payable", "გადასახდელი დივიდენდი", "LIABILITY", "CREDIT"],
  ["3000", "Owner equity", "კაპიტალი", "EQUITY", "CREDIT"],
  ["4000", "Sales revenue", "რეალიზაციის შემოსავალი", "REVENUE", "CREDIT"],
  ["4100", "Export revenue", "ექსპორტის შემოსავალი", "REVENUE", "CREDIT"],
  ["5000", "Cost of goods sold", "რეალიზებული პროდუქციის თვითღირებულება", "EXPENSE", "DEBIT"],
  ["5100", "Materials expense", "მასალების ხარჯი", "EXPENSE", "DEBIT"],
  ["5200", "Salary expense", "ხელფასის ხარჯი", "EXPENSE", "DEBIT"],
  ["5300", "Depreciation expense", "ცვეთის ხარჯი", "EXPENSE", "DEBIT"],
  ["5400", "Utilities expense", "კომუნალური ხარჯი", "EXPENSE", "DEBIT"],
  ["5500", "Rent expense", "ქირის ხარჯი", "EXPENSE", "DEBIT"],
  ["5600", "Services expense", "მომსახურების ხარჯი", "EXPENSE", "DEBIT"],
  ["5700", "Tax expense", "გადასახადის ხარჯი", "EXPENSE", "DEBIT"],
  ["5800", "Representation expense", "წარმომადგენლობითი ხარჯი", "EXPENSE", "DEBIT"],
  ["5900", "Other expense", "სხვა ხარჯი", "EXPENSE", "DEBIT"],
  ["6100", "FX gain", "სავალუტო მოგება", "REVENUE", "CREDIT"],
  ["6200", "FX loss", "სავალუტო ზარალი", "EXPENSE", "DEBIT"],
] as const;

export const OPENING_BALANCE_SOURCE_TYPE = "OPENING_BALANCE";

type AccountTypeValue = (typeof DEFAULT_CHART_OF_ACCOUNTS)[number][3];
type NormalBalanceValue = (typeof DEFAULT_CHART_OF_ACCOUNTS)[number][4];

export interface SystemJournalLineInput {
  accountCode: string;
  description?: string | null;
  debit?: Decimal.Value | null;
  credit?: Decimal.Value | null;
  projectId?: string | null;
  quantity?: Decimal.Value | null;
  partnerType?: string | null;
  partnerId?: string | null;
}

export interface SystemJournalEntryInput {
  date: Date;
  memo?: string | null;
  sourceType: string;
  sourceId?: string | null;
  sourceNumber?: string | null;
  currencyCode?: string;
  lines: SystemJournalLineInput[];
}

export interface SystemJournalEntryOptions {
  replaceExisting?: boolean;
}

function accountId(code: string): string {
  const suffix = code
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return `acct_${suffix}`;
}

async function ensureAccountingDefaultsForTx(tx: Prisma.TransactionClient) {
  for (const currency of DEFAULT_ACCOUNTING_CURRENCIES) {
    await tx.accountingCurrency.upsert({
      where: { code: currency.code },
      create: {
        code: currency.code,
        name: currency.name,
        symbol: currency.symbol,
        isBase: currency.isBase,
      },
      update: {
        name: currency.name,
        symbol: currency.symbol,
        isBase: currency.isBase,
        isActive: true,
      },
    });
  }

  for (const [code, name, kaName, type, normalBalance] of DEFAULT_CHART_OF_ACCOUNTS) {
    await tx.accountingAccount.upsert({
      where: { code },
      create: {
        id: accountId(code),
        code,
        name,
        nameI18n: { ka: kaName, en: name },
        type: type as AccountTypeValue,
        normalBalance: normalBalance as NormalBalanceValue,
      },
      update: {
        name,
        nameI18n: { ka: kaName, en: name },
        type: type as AccountTypeValue,
        normalBalance: normalBalance as NormalBalanceValue,
        isActive: true,
      },
    });
  }
}

export async function ensureAccountingDefaults() {
  await prisma.$transaction(ensureAccountingDefaultsForTx);
}

async function ensurePeriod(
  tx: Prisma.TransactionClient,
  period: string,
) {
  const { startDate, endDate } = accountingPeriodRange(period);
  return tx.accountingPeriod.upsert({
    where: { period },
    create: { period, startDate, endDate },
    update: {},
  });
}

async function assertPeriodOpen(tx: Prisma.TransactionClient, period: string) {
  const row = await ensurePeriod(tx, period);
  if (row.status === "CLOSED") {
    throw new ConflictError("accounting.periodClosed");
  }
  return row;
}

export async function assertAccountingPeriodOpenForDate(
  tx: Prisma.TransactionClient,
  date: Date,
) {
  return assertPeriodOpen(tx, accountingPeriod(date));
}

type ManualJournalLineValue = Omit<
  CreateManualJournalEntryInput["lines"][number],
  "debit" | "credit"
> & {
  debit: Decimal.Value;
  credit: Decimal.Value;
};

function normalizeLine(line: CreateManualJournalEntryInput["lines"][number]) {
  return {
    ...line,
    debit: money(line.debit).toString(),
    credit: money(line.credit).toString(),
  };
}

export function buildManualJournalLineData(
  line: ManualJournalLineValue,
  currencyCode: string,
  exchangeRate: Decimal,
  isBaseCurrency: boolean,
) {
  const foreignDebit = money(line.debit);
  const foreignCredit = money(line.credit);
  return {
    accountId: line.accountId,
    projectId: line.projectId ?? null,
    description: line.description ?? null,
    debit: money(foreignDebit.mul(exchangeRate)).toString(),
    credit: money(foreignCredit.mul(exchangeRate)).toString(),
    currencyCode,
    foreignDebit: isBaseCurrency ? null : foreignDebit.toString(),
    foreignCredit: isBaseCurrency ? null : foreignCredit.toString(),
    exchangeRate: exchangeRate.toString(),
  };
}

function normalizeSystemLine(line: SystemJournalLineInput) {
  return {
    ...line,
    debit: money(line.debit ?? 0).toString(),
    credit: money(line.credit ?? 0).toString(),
  };
}

export async function createSystemJournalEntry(
  tx: Prisma.TransactionClient,
  input: SystemJournalEntryInput,
  actorId?: string,
  options: SystemJournalEntryOptions = {},
) {
  await ensureAccountingDefaultsForTx(tx);

  const period = accountingPeriod(input.date);
  await assertPeriodOpen(tx, period);

  if (input.sourceId) {
    const existing = await tx.journalEntry.findFirst({
      where: {
        sourceType: input.sourceType,
        sourceId: input.sourceId,
        status: "POSTED",
      },
      include: { lines: true },
    });
    if (existing && !options.replaceExisting) return existing;
  }

  const normalizedLines = input.lines
    .map(normalizeSystemLine)
    .filter((line) => Number(line.debit) > 0 || Number(line.credit) > 0);

  if (normalizedLines.length < 2) {
    throw new ValidationError(undefined, "accounting.atLeastTwoLines");
  }
  if (!normalizedLines.every(hasExactlyOneSide)) {
    throw new ValidationError(undefined, "accounting.invalidLine");
  }
  const totals = ledgerTotals(normalizedLines);
  if (!totals.balanced) {
    throw new ValidationError(totals, "accounting.unbalanced");
  }

  const accountCodes = [...new Set(normalizedLines.map((line) => line.accountCode))];
  const accounts = await tx.accountingAccount.findMany({
    where: { code: { in: accountCodes } },
    select: { id: true, code: true, isActive: true, acceptsPostings: true },
  });
  if (accounts.length !== accountCodes.length) {
    throw new NotFoundError();
  }
  if (accounts.some((account) => !account.isActive || !account.acceptsPostings)) {
    throw new ValidationError(undefined, "accounting.accountInactive");
  }
  const accountByCode = new Map(accounts.map((account) => [account.code, account]));

  const lineData = normalizedLines.map((line) => ({
    accountId: accountByCode.get(line.accountCode)!.id,
    projectId: line.projectId ?? null,
    description: line.description ?? null,
    debit: line.debit,
    credit: line.credit,
    currencyCode: input.currencyCode ?? BASE_CURRENCY,
    exchangeRate: "1",
    quantity:
      line.quantity === null || line.quantity === undefined
        ? null
        : new Decimal(line.quantity).toString(),
    partnerType: line.partnerType ?? null,
    partnerId: line.partnerId ?? null,
  }));

  if (input.sourceId && options.replaceExisting) {
    const existing = await tx.journalEntry.findFirst({
      where: {
        sourceType: input.sourceType,
        sourceId: input.sourceId,
        status: "POSTED",
      },
      select: { id: true },
    });
    if (existing) {
      return tx.journalEntry.update({
        where: { id: existing.id },
        data: {
          date: input.date,
          period,
          memo: input.memo ?? null,
          sourceNumber: input.sourceNumber ?? null,
          currencyCode: input.currencyCode ?? BASE_CURRENCY,
          postedById: actorId ?? null,
          postedAt: new Date(),
          lines: {
            deleteMany: {},
            create: lineData,
          },
        },
        include: { lines: true },
      });
    }
  }

  const entryNumber = await nextJournalNumber(tx, input.date);
  return tx.journalEntry.create({
    data: {
      entryNumber,
      date: input.date,
      period,
      memo: input.memo ?? null,
      sourceType: input.sourceType,
      sourceId: input.sourceId ?? null,
      sourceNumber: input.sourceNumber ?? null,
      currencyCode: input.currencyCode ?? BASE_CURRENCY,
      postedById: actorId ?? null,
      postedAt: new Date(),
      lines: {
        create: lineData,
      },
    },
    include: { lines: true },
  });
}

export async function deleteSystemJournalEntryForSource(
  tx: Prisma.TransactionClient,
  sourceType: string,
  sourceId: string,
) {
  await tx.journalEntry.deleteMany({
    where: {
      sourceType,
      sourceId,
      status: "POSTED",
    },
  });
}

export async function createManualJournalEntry(
  input: CreateManualJournalEntryInput,
  actorId?: string,
) {
  await ensureAccountingDefaults();
  const currencyCode = input.currencyCode.toUpperCase();
  const exchangeRate = new Decimal(input.exchangeRate);
  const normalizedLines = input.lines
    .map(normalizeLine)
    .filter((line) => Number(line.debit) > 0 || Number(line.credit) > 0);

  if (normalizedLines.length < 2) {
    throw new ValidationError(undefined, "accounting.atLeastTwoLines");
  }
  if (!normalizedLines.every(hasExactlyOneSide)) {
    throw new ValidationError(undefined, "accounting.invalidLine");
  }
  const totals = ledgerTotals(normalizedLines);
  if (!totals.balanced) {
    throw new ValidationError(totals, "accounting.unbalanced");
  }

  const period = accountingPeriod(input.date);
  return prisma.$transaction(async (tx) => {
    await assertPeriodOpen(tx, period);
    const currency = await tx.accountingCurrency.findUnique({
      where: { code: currencyCode },
      select: { code: true, isActive: true, isBase: true },
    });
    if (!currency || !currency.isActive) {
      throw new ValidationError(undefined, "accounting.currencyInactive");
    }
    if (currency.isBase && !exchangeRate.eq(1)) {
      throw new ValidationError(undefined, "accounting.baseCurrencyRate");
    }
    const accountIds = [...new Set(normalizedLines.map((line) => line.accountId))];
    const accounts = await tx.accountingAccount.findMany({
      where: { id: { in: accountIds } },
      select: { id: true, isActive: true, acceptsPostings: true },
    });
    if (accounts.length !== accountIds.length) {
      throw new NotFoundError();
    }
    if (accounts.some((account) => !account.isActive || !account.acceptsPostings)) {
      throw new ValidationError(undefined, "accounting.accountInactive");
    }

    const entryNumber = await nextJournalNumber(tx, input.date);
    return tx.journalEntry.create({
      data: {
        entryNumber,
        date: input.date,
        period,
        memo: input.memo ?? null,
        sourceType: "MANUAL",
        sourceNumber: input.sourceNumber ?? null,
        currencyCode,
        exchangeRate: exchangeRate.toString(),
        postedById: actorId ?? null,
        postedAt: new Date(),
        lines: {
          create: normalizedLines.map((line) =>
            buildManualJournalLineData(
              line,
              currencyCode,
              exchangeRate,
              currency.isBase,
            ),
          ),
        },
      },
      include: { lines: true },
    });
  });
}

export async function listAccountingCurrencies() {
  await ensureAccountingDefaults();
  return prisma.accountingCurrency.findMany({
    where: { isActive: true },
    orderBy: [{ isBase: "desc" }, { code: "asc" }],
  });
}

export async function getLatestExchangeRateMap() {
  await ensureAccountingDefaults();
  const currencies = await prisma.accountingCurrency.findMany({
    where: { isActive: true },
    include: {
      rates: {
        orderBy: { validOn: "desc" },
        take: 1,
      },
    },
    orderBy: [{ isBase: "desc" }, { code: "asc" }],
  });
  return new Map(
    currencies.map((currency) => [
      currency.code,
      currency.isBase ? "1" : (currency.rates[0]?.rateToGel.toString() ?? ""),
    ]),
  );
}

export async function listExchangeRates(limit = 50) {
  await ensureAccountingDefaults();
  return prisma.exchangeRate.findMany({
    orderBy: [{ validOn: "desc" }, { currencyCode: "asc" }],
    take: limit,
    include: { currency: true },
  });
}

function normalizeExchangeRateInput(input: UpsertExchangeRateInput) {
  const currencyCode = input.currencyCode.toUpperCase();
  const validOn = new Date(Date.UTC(
    input.validOn.getUTCFullYear(),
    input.validOn.getUTCMonth(),
    input.validOn.getUTCDate(),
  ));
  return {
    currencyCode,
    validOn,
    rateToGel: new Decimal(input.rateToGel).toString(),
    source: input.source ?? null,
  };
}

async function assertExchangeRateCurrency(
  tx: Prisma.TransactionClient,
  input: ReturnType<typeof normalizeExchangeRateInput>,
) {
  const currency = await tx.accountingCurrency.findUnique({
    where: { code: input.currencyCode },
    select: { code: true, isBase: true, isActive: true },
  });
  if (!currency || !currency.isActive) {
    throw new ValidationError(undefined, "accounting.currencyInactive");
  }
  if (currency.isBase && !new Decimal(input.rateToGel).eq(1)) {
    throw new ValidationError(undefined, "accounting.baseCurrencyRate");
  }
}

async function upsertExchangeRateInTx(
  tx: Prisma.TransactionClient,
  input: UpsertExchangeRateInput,
) {
  const normalized = normalizeExchangeRateInput(input);
  await assertExchangeRateCurrency(tx, normalized);
  return tx.exchangeRate.upsert({
    where: {
      currencyCode_validOn: {
        currencyCode: normalized.currencyCode,
        validOn: normalized.validOn,
      },
    },
    create: {
      currencyCode: normalized.currencyCode,
      validOn: normalized.validOn,
      rateToGel: normalized.rateToGel,
      source: normalized.source,
    },
    update: {
      rateToGel: normalized.rateToGel,
      source: normalized.source,
    },
  });
}

export async function upsertExchangeRate(input: UpsertExchangeRateInput) {
  await ensureAccountingDefaults();
  return prisma.$transaction((tx) => upsertExchangeRateInTx(tx, input));
}

export async function importExchangeRates(rows: ExchangeRateImportRow[]) {
  await ensureAccountingDefaults();
  return prisma.$transaction(async (tx) => {
    let created = 0;
    let updated = 0;
    for (const row of rows) {
      const normalized = normalizeExchangeRateInput(row);
      const existing = await tx.exchangeRate.findUnique({
        where: {
          currencyCode_validOn: {
            currencyCode: normalized.currencyCode,
            validOn: normalized.validOn,
          },
        },
        select: { id: true },
      });
      await upsertExchangeRateInTx(tx, row);
      if (existing) updated += 1;
      else created += 1;
    }
    return { imported: rows.length, created, updated };
  });
}

export async function listExchangeRatesForExport() {
  await ensureAccountingDefaults();
  return prisma.exchangeRate.findMany({
    orderBy: [{ validOn: "desc" }, { currencyCode: "asc" }],
    include: { currency: true },
    take: 5000,
  });
}

export async function listAccountingAccountsWithBalances() {
  await ensureAccountingDefaults();
  const accounts = await prisma.accountingAccount.findMany({
    orderBy: { code: "asc" },
    include: {
      lines: {
        where: { entry: { status: "POSTED" } },
        select: { debit: true, credit: true },
      },
    },
  });
  return accounts.map((account) => {
    const debit = account.lines.reduce(
      (sum, line) => sum.add(line.debit.toString()),
      new Decimal(0),
    );
    const credit = account.lines.reduce(
      (sum, line) => sum.add(line.credit.toString()),
      new Decimal(0),
    );
    return {
      ...account,
      debit: money(debit).toString(),
      credit: money(credit).toString(),
      balance: normalBalanceAmount(account.normalBalance, debit, credit),
    };
  });
}

export async function listPostableAccounts() {
  await ensureAccountingDefaults();
  return prisma.accountingAccount.findMany({
    where: { isActive: true, acceptsPostings: true },
    orderBy: { code: "asc" },
  });
}

function dateAtUtcStart(date: string) {
  return new Date(`${date}T00:00:00.000Z`);
}

function dateAtUtcEnd(date: string) {
  return new Date(`${date}T23:59:59.999Z`);
}

function insensitiveContains(value: string): Prisma.StringFilter {
  return { contains: value, mode: "insensitive" };
}

function journalLineWhereForFilters(
  filters: JournalEntryFilterInput,
): Prisma.JournalLineWhereInput | undefined {
  const and: Prisma.JournalLineWhereInput[] = [];
  if (filters.accountId) and.push({ accountId: filters.accountId });

  const amount: Prisma.DecimalFilter = {};
  if (filters.amountMin !== undefined) amount.gte = filters.amountMin.toString();
  if (filters.amountMax !== undefined) amount.lte = filters.amountMax.toString();
  const hasAmount = Object.keys(amount).length > 0;

  if (filters.side === "debit") {
    and.push({ debit: hasAmount ? amount : { gt: 0 } });
  } else if (filters.side === "credit") {
    and.push({ credit: hasAmount ? amount : { gt: 0 } });
  } else if (hasAmount) {
    and.push({ OR: [{ debit: amount }, { credit: amount }] });
  }

  return and.length > 0 ? { AND: and } : undefined;
}

export function buildJournalEntryWhere(
  filters: JournalEntryFilterInput,
): Prisma.JournalEntryWhereInput {
  const and: Prisma.JournalEntryWhereInput[] = [];
  const date: Prisma.DateTimeFilter = {};
  if (filters.from) date.gte = dateAtUtcStart(filters.from);
  if (filters.to) date.lte = dateAtUtcEnd(filters.to);
  if (Object.keys(date).length > 0) and.push({ date });
  if (filters.status) and.push({ status: filters.status });
  if (filters.sourceType) and.push({ sourceType: filters.sourceType });
  if (filters.sourceNumber) {
    and.push({ sourceNumber: insensitiveContains(filters.sourceNumber) });
  }
  if (filters.currencyCode) {
    and.push({ currencyCode: filters.currencyCode.toUpperCase() });
  }

  const lineWhere = journalLineWhereForFilters(filters);
  if (lineWhere) and.push({ lines: { some: lineWhere } });

  if (filters.q) {
    const q = filters.q;
    and.push({
      OR: [
        { entryNumber: insensitiveContains(q) },
        { sourceNumber: insensitiveContains(q) },
        { sourceType: insensitiveContains(q) },
        { memo: insensitiveContains(q) },
        { currencyCode: insensitiveContains(q) },
        {
          lines: {
            some: {
              OR: [
                { description: insensitiveContains(q) },
                { account: { code: insensitiveContains(q) } },
                { account: { name: insensitiveContains(q) } },
              ],
            },
          },
        },
      ],
    });
  }

  return and.length > 0 ? { AND: and } : {};
}

export async function listJournalSourceTypes() {
  await ensureAccountingDefaults();
  const rows = await prisma.journalEntry.findMany({
    distinct: ["sourceType"],
    select: { sourceType: true },
    orderBy: { sourceType: "asc" },
  });
  return rows.map((row) => row.sourceType);
}

export async function listJournalEntries(
  filters: JournalEntryFilterInput = { page: 1, pageSize: 50, side: "any" },
) {
  await ensureAccountingDefaults();
  const where = buildJournalEntryWhere(filters);
  const page = filters.page;
  const pageSize = filters.pageSize;
  const [rows, total] = await Promise.all([
    prisma.journalEntry.findMany({
      where,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        lines: {
          include: { account: { select: { code: true, name: true, nameI18n: true } } },
          orderBy: { account: { code: "asc" } },
        },
      },
    }),
    prisma.journalEntry.count({ where }),
  ]);
  return {
    rows,
    total,
    page,
    pageSize,
  };
}

export async function listJournalEntryCurrencies() {
  await ensureAccountingDefaults();
  const rows = await prisma.journalEntry.findMany({
    distinct: ["currencyCode"],
    select: { currencyCode: true },
    orderBy: { currencyCode: "asc" },
  });
  return rows.map((row) => row.currencyCode);
}

export function openingBalanceSourceId(date: Date): string {
  return `opening-${date.toISOString().slice(0, 10)}`;
}

export function buildOpeningBalanceJournalInput(
  input: PostOpeningBalancesInput,
  accountsById: Map<string, { code: string }>,
): SystemJournalEntryInput {
  const dateText = input.date.toISOString().slice(0, 10);
  return {
    date: input.date,
    memo: input.memo ?? "Opening balances",
    sourceType: OPENING_BALANCE_SOURCE_TYPE,
    sourceId: openingBalanceSourceId(input.date),
    sourceNumber: input.sourceNumber ?? `OPENING-${dateText}`,
    lines: input.lines.map((line) => {
      const account = accountsById.get(line.accountId);
      if (!account) throw new NotFoundError();
      return {
        accountCode: account.code,
        description: line.description ?? "Opening balance",
        debit: line.debit,
        credit: line.credit,
        projectId: line.projectId,
      };
    }),
  };
}

export async function postOpeningBalances(
  input: PostOpeningBalancesInput,
  actorId?: string,
) {
  const accounts = await listPostableAccounts();
  const accountsById = new Map(accounts.map((account) => [account.id, account]));
  const entryInput = buildOpeningBalanceJournalInput(input, accountsById);
  return prisma.$transaction((tx) =>
    createSystemJournalEntry(tx, entryInput, actorId, { replaceExisting: true }),
  );
}

export async function listOpeningBalanceEntries(limit = 20) {
  await ensureAccountingDefaults();
  return prisma.journalEntry.findMany({
    where: { sourceType: OPENING_BALANCE_SOURCE_TYPE, status: "POSTED" },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: limit,
    include: {
      lines: {
        include: { account: { select: { code: true, name: true, nameI18n: true } } },
        orderBy: { account: { code: "asc" } },
      },
    },
  });
}

export async function listAccountingPeriods() {
  const year = new Date().getUTCFullYear();
  await prisma.$transaction(async (tx) => {
    for (let month = 1; month <= 12; month += 1) {
      await ensurePeriod(tx, `${year}-${String(month).padStart(2, "0")}`);
    }
  });
  return prisma.accountingPeriod.findMany({
    orderBy: { period: "desc" },
    take: 24,
  });
}

export async function closeAccountingPeriod(period: string, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const row = await ensurePeriod(tx, period);
    if (row.status === "CLOSED") return row;
    return tx.accountingPeriod.update({
      where: { period },
      data: { status: "CLOSED", closedById: actorId, closedAt: new Date() },
    });
  });
}

export async function reopenAccountingPeriod(period: string) {
  return prisma.accountingPeriod.update({
    where: { period },
    data: { status: "OPEN", closedById: null, closedAt: null },
  });
}

export interface TrialBalanceFilters {
  from?: Date;
  to?: Date;
}

export interface AccountingReportFilters extends TrialBalanceFilters {
  accountId?: string;
}

function entryWhereForFilters(
  filters: TrialBalanceFilters = {},
): Prisma.JournalEntryWhereInput {
  const date: Prisma.DateTimeFilter = {};
  if (filters.from) date.gte = filters.from;
  if (filters.to) date.lte = filters.to;
  return Object.keys(date).length > 0
    ? { status: "POSTED", date }
    : { status: "POSTED" };
}

export async function getTrialBalance(filters: TrialBalanceFilters = {}) {
  await ensureAccountingDefaults();
  const entriesWhere = entryWhereForFilters(filters);

  const accounts = await prisma.accountingAccount.findMany({
    orderBy: { code: "asc" },
    include: {
      lines: {
        where: { entry: entriesWhere },
        select: { debit: true, credit: true },
      },
    },
  });

  const rows = accounts.map((account) => {
    const debit = account.lines.reduce(
      (sum, line) => sum.add(line.debit.toString()),
      new Decimal(0),
    );
    const credit = account.lines.reduce(
      (sum, line) => sum.add(line.credit.toString()),
      new Decimal(0),
    );
    return {
      account,
      debit: money(debit).toString(),
      credit: money(credit).toString(),
      balance: normalBalanceAmount(account.normalBalance, debit, credit),
    };
  });
  const totals = ledgerTotals(rows);
  return { rows, totals };
}

export async function getGeneralLedger(filters: AccountingReportFilters = {}) {
  await ensureAccountingDefaults();
  const where: Prisma.JournalLineWhereInput = {
    entry: entryWhereForFilters(filters),
  };
  if (filters.accountId) where.accountId = filters.accountId;

  const lines = await prisma.journalLine.findMany({
    where,
    orderBy: [{ entry: { date: "asc" } }, { createdAt: "asc" }],
    take: 500,
    include: {
      account: { select: { id: true, code: true, name: true, nameI18n: true } },
      entry: {
        select: {
          date: true,
          entryNumber: true,
          sourceType: true,
          sourceNumber: true,
          memo: true,
        },
      },
    },
  });

  return {
    rows: lines,
    totals: ledgerTotals(lines),
  };
}

export async function getAccountCard(
  accountId: string | undefined,
  filters: TrialBalanceFilters = {},
) {
  await ensureAccountingDefaults();
  if (!accountId) return null;
  const account = await prisma.accountingAccount.findUnique({
    where: { id: accountId },
  });
  if (!account) return null;

  const openingWhere: Prisma.JournalLineWhereInput = {
    accountId,
    entry: filters.from
      ? { status: "POSTED", date: { lt: filters.from } }
      : { status: "POSTED", date: { lt: new Date(0) } },
  };
  const rowWhere: Prisma.JournalLineWhereInput = {
    accountId,
    entry: entryWhereForFilters(filters),
  };
  const [openingLines, rows] = await Promise.all([
    prisma.journalLine.findMany({
      where: openingWhere,
      select: { debit: true, credit: true },
    }),
    prisma.journalLine.findMany({
      where: rowWhere,
      orderBy: [{ entry: { date: "asc" } }, { createdAt: "asc" }],
      take: 300,
      include: {
        entry: {
          select: {
            date: true,
            entryNumber: true,
            sourceType: true,
            sourceNumber: true,
            memo: true,
          },
        },
      },
    }),
  ]);

  const openingDebit = openingLines.reduce(
    (sum, line) => sum.add(line.debit.toString()),
    new Decimal(0),
  );
  const openingCredit = openingLines.reduce(
    (sum, line) => sum.add(line.credit.toString()),
    new Decimal(0),
  );
  let running = signedNormalBalanceAmount(
    account.normalBalance,
    openingDebit,
    openingCredit,
  );
  const cardRows = rows.map((line) => {
    running = running.add(
      signedNormalBalanceAmount(account.normalBalance, line.debit, line.credit),
    );
    return {
      ...line,
      runningBalance: money(running).toString(),
    };
  });
  const periodTotals = ledgerTotals(rows);

  return {
    account,
    openingBalance: money(running.minus(
      cardRows.reduce(
        (sum, line) =>
          sum.add(
            signedNormalBalanceAmount(
              account.normalBalance,
              line.debit,
              line.credit,
            ),
          ),
        new Decimal(0),
      ),
    )).toString(),
    rows: cardRows,
    totals: periodTotals,
    closingBalance: money(running).toString(),
  };
}

export async function getJournalOrderSummary(filters: TrialBalanceFilters = {}) {
  await ensureAccountingDefaults();
  const entries = await prisma.journalEntry.findMany({
    where: entryWhereForFilters(filters),
    include: { lines: { select: { debit: true, credit: true } } },
    orderBy: [{ sourceType: "asc" }, { date: "asc" }],
  });

  const grouped = new Map<
    string,
    { sourceType: string; entryCount: number; debit: Decimal; credit: Decimal }
  >();
  for (const entry of entries) {
    const current =
      grouped.get(entry.sourceType) ??
      {
        sourceType: entry.sourceType,
        entryCount: 0,
        debit: new Decimal(0),
        credit: new Decimal(0),
      };
    const totals = ledgerTotals(entry.lines);
    current.entryCount += 1;
    current.debit = current.debit.add(totals.debit);
    current.credit = current.credit.add(totals.credit);
    grouped.set(entry.sourceType, current);
  }

  return [...grouped.values()].map((row) => ({
    sourceType: row.sourceType,
    entryCount: row.entryCount,
    debit: money(row.debit).toString(),
    credit: money(row.credit).toString(),
  }));
}

export async function getChessStatement(filters: TrialBalanceFilters = {}) {
  await ensureAccountingDefaults();
  const entries = await prisma.journalEntry.findMany({
    where: entryWhereForFilters(filters),
    take: 500,
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    include: {
      lines: {
        include: {
          account: { select: { code: true, name: true, nameI18n: true } },
        },
      },
    },
  });

  const accountByCode = new Map<
    string,
    { code: string; name: string; nameI18n: Prisma.JsonValue | null }
  >();
  for (const entry of entries) {
    for (const line of entry.lines) {
      accountByCode.set(line.account.code, line.account);
    }
  }

  const allocations = allocateChessStatement(
    entries.map((entry) => ({
      lines: entry.lines.map((line) => ({
        accountCode: line.account.code,
        debit: line.debit,
        credit: line.credit,
      })),
    })),
  );
  const matrix = new Map<string, Map<string, Decimal>>();
  for (const allocation of allocations) {
    const row =
      matrix.get(allocation.debitAccountCode) ??
      new Map<string, Decimal>();
    row.set(
      allocation.creditAccountCode,
      (row.get(allocation.creditAccountCode) ?? new Decimal(0)).add(
        allocation.amount,
      ),
    );
    matrix.set(allocation.debitAccountCode, row);
  }

  const debitAccounts = [...new Set(allocations.map((a) => a.debitAccountCode))]
    .sort()
    .map((code) => accountByCode.get(code)!)
    .filter(Boolean);
  const creditAccounts = [...new Set(allocations.map((a) => a.creditAccountCode))]
    .sort()
    .map((code) => accountByCode.get(code)!)
    .filter(Boolean);

  const rows = debitAccounts.map((debitAccount) => {
    const cells = creditAccounts.map((creditAccount) => {
      const amount =
        matrix.get(debitAccount.code)?.get(creditAccount.code) ?? new Decimal(0);
      return {
        creditAccountCode: creditAccount.code,
        amount: money(amount).toString(),
      };
    });
    const total = cells.reduce(
      (sum, cell) => sum.add(cell.amount),
      new Decimal(0),
    );
    return {
      debitAccount,
      cells,
      total: money(total).toString(),
    };
  });

  return {
    creditAccounts,
    rows,
  };
}
