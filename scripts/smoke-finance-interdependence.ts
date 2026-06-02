import "dotenv/config";
import { prisma } from "../src/lib/db";
import { ledgerTotals } from "../src/lib/accounting/accounting-core";
import {
  buildExpensePostingLines,
  buildFixedAssetDepreciationPostingLines,
  buildFixedAssetPostingLines,
  buildPayrollPostingLines,
  buildRevenuePostingLines,
  buildSalaryPaymentPostingLines,
  buildTaxPaymentPostingLines,
  type PostingLine,
} from "../src/lib/accounting/postings";
import { createSystemJournalEntry } from "../src/server/services/accounting.service";

const marker = `CODEX_FIN_SMOKE_${Date.now()}`;
const date = new Date(Date.UTC(2099, 11, 15, 12, 0, 0, 0));
const journalCounterKey = "journal:2099";

const createdEntryIds: string[] = [];

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function post(sourceNumber: string, lines: PostingLine[]) {
  const entry = await prisma.$transaction((tx) =>
    createSystemJournalEntry(tx, {
      date,
      memo: `${marker} ${sourceNumber}`,
      sourceType: "FINANCE_INTERDEPENDENCE_SMOKE",
      sourceId: `${marker}:${sourceNumber}`,
      sourceNumber,
      lines,
    }),
  );
  createdEntryIds.push(entry.id);

  const totals = ledgerTotals(entry.lines);
  assert(
    totals.balanced,
    `${sourceNumber} is unbalanced: ${JSON.stringify(totals)}`,
  );
  return entry;
}

async function main() {
  const counterBefore = await prisma.counter.findUnique({
    where: { key: journalCounterKey },
  });

  try {
    await post(
      "REVENUE",
      buildRevenuePostingLines({
        netAmount: "1000",
        vatAmount: "180",
        isExport: false,
        customerId: "smoke_customer",
      }),
    );
    await post(
      "EXPENSE_LOCAL",
      buildExpensePostingLines({
        category: "SERVICES",
        netAmount: "100",
        vatRate: "18",
        inputVatAmount: "18",
        grossAmount: "118",
        vatDeductible: true,
        reverseCharge: false,
      }),
    );
    await post(
      "EXPENSE_REVERSE",
      buildExpensePostingLines({
        category: "SERVICES_NONRES",
        netAmount: "100",
        vatRate: "18",
        inputVatAmount: "18",
        grossAmount: "100",
        vatDeductible: true,
        reverseCharge: true,
      }),
    );
    await post(
      "VAT_SETTLEMENT",
      buildTaxPaymentPostingLines({
        type: "VAT",
        amountDue: "162",
        computed: { outputVat: "198", deductibleInputVat: "36" },
      }),
    );
    await post(
      "PAYROLL_ACCRUAL",
      buildPayrollPostingLines({
        totalGross: "1000",
        totalPit: "196",
        totalPensionEmp: "20",
        totalPensionEr: "20",
        totalNet: "784",
      }),
    );
    await post(
      "SALARY_PAYMENT",
      buildSalaryPaymentPostingLines({ totalNet: "784" }),
    );
    await post(
      "PAYROLL_TAX_PAYMENT",
      buildTaxPaymentPostingLines({
        type: "PAYROLL",
        amountDue: "236",
        computed: {
          totalPit: "196",
          totalPensionEmp: "20",
          totalPensionEr: "20",
        },
      }),
    );
    await post("FIXED_ASSET", buildFixedAssetPostingLines({ cost: "2500" }));
    await post(
      "FIXED_ASSET_DEPRECIATION",
      buildFixedAssetDepreciationPostingLines({ amount: "300" }),
    );

    const lines = await prisma.journalLine.findMany({
      where: { entryId: { in: createdEntryIds } },
      include: { account: { select: { code: true } } },
    });
    const byCode = new Map<string, { debit: number; credit: number }>();
    for (const line of lines) {
      const current = byCode.get(line.account.code) ?? { debit: 0, credit: 0 };
      current.debit += Number(line.debit);
      current.credit += Number(line.credit);
      byCode.set(line.account.code, current);
    }

    const vatPayable = byCode.get("2100");
    const inputVat = byCode.get("2110");
    const salaryPayable = byCode.get("2200");
    const pitPayable = byCode.get("2210");
    const pensionPayable = byCode.get("2220");

    assert(
      vatPayable?.debit === 198 && vatPayable.credit === 198,
      "VAT payable did not net to zero",
    );
    assert(
      inputVat?.debit === 36 && inputVat.credit === 36,
      "Input VAT did not net to zero",
    );
    assert(
      salaryPayable?.debit === 784 && salaryPayable.credit === 784,
      "Salary payable did not net to zero",
    );
    assert(
      pitPayable?.debit === 196 && pitPayable.credit === 196,
      "PIT payable did not net to zero",
    );
    assert(
      pensionPayable?.debit === 40 && pensionPayable.credit === 40,
      "Pension payable did not net to zero",
    );

    console.log(
      JSON.stringify({
        ok: true,
        marker,
        entries: createdEntryIds.length,
        checkedAccounts: ["2100", "2110", "2200", "2210", "2220"],
      }),
    );
  } finally {
    await prisma.journalEntry.deleteMany({
      where: {
        sourceType: "FINANCE_INTERDEPENDENCE_SMOKE",
        sourceId: { startsWith: marker },
      },
    });
    if (counterBefore) {
      await prisma.counter.update({
        where: { key: journalCounterKey },
        data: { value: counterBefore.value },
      });
    } else {
      await prisma.counter.deleteMany({ where: { key: journalCounterKey } });
    }
    await prisma.$disconnect();
  }
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect();
  process.exitCode = 1;
});
