import { prisma } from "@/lib/db";
import { Decimal } from "@/lib/decimal";
import { accountingPeriodRange } from "@/lib/accounting/accounting-core";
import {
  buildPayrollPostingLines,
  buildSalaryPaymentPostingLines,
} from "@/lib/accounting/postings";
import { computePayslip } from "@/lib/tax/payroll";
import { filingDueDate } from "@/lib/tax/due-date";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { getTaxSettings } from "@/server/services/settings.service";
import {
  assertAccountingPeriodOpenForDate,
  createSystemJournalEntry,
  deleteSystemJournalEntryForSource,
} from "@/server/services/accounting.service";
import type { CreateEmployeeInput } from "@/lib/validation/finance";
import type { Prisma } from "@/generated/prisma";

const PAYROLL_ACCRUAL_SOURCE_TYPE = "PAYROLL_RUN";
const PAYROLL_SALARY_PAYMENT_SOURCE_TYPE = "PAYROLL_SALARY_PAYMENT";

// --- Employees -----------------------------------------------------------

export async function createEmployee(input: CreateEmployeeInput) {
  return prisma.employee.create({
    data: {
      name: input.name,
      position: input.position ?? null,
      personalNo: input.personalNo ?? null,
      grossSalary: new Decimal(input.grossSalary).toString(),
      pensionOptIn: input.pensionOptIn,
      startedAt: input.startedAt ?? null,
    },
  });
}

export async function listEmployees() {
  return prisma.employee.findMany({
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });
}

export async function setEmployeeActive(id: string, isActive: boolean) {
  return prisma.employee.update({ where: { id }, data: { isActive } });
}

// --- Payroll run ---------------------------------------------------------

/**
 * 15th of the month after the period — PIT/pension filing deadline (Art. 81),
 * rolled to the next working day (Art. 4 §6).
 */
function payrollDueDate(period: string): Date {
  return filingDueDate(period);
}

/**
 * Run (or re-run) payroll for a period: one payslip per active employee via the
 * pure engine, totals on the PayrollRun, and a PAYROLL TaxReturn (PIT + both
 * pension legs, due the 15th of next month). Idempotent per period — re-running
 * recomputes from the current active roster.
 */
export async function runPayroll(period: string, actorId?: string) {
  const settings = await getTaxSettings();
  const employees = await prisma.employee.findMany({ where: { isActive: true } });
  if (employees.length === 0) {
    throw new ValidationError(undefined, "payroll.noActiveEmployees");
  }
  const payrollDate = accountingPeriodRange(period).endDate;

  const slips = employees.map((e) => {
    const r = computePayslip({
      grossSalary: e.grossSalary.toString(),
      pitRate: settings.pitRate,
      pensionEmployeeRate: settings.pensionEmployeeRate,
      pensionEmployerRate: settings.pensionEmployerRate,
      pensionOptIn: e.pensionOptIn,
    });
    return { employeeId: e.id, ...r };
  });

  const totals = slips.reduce(
    (acc, s) => ({
      gross: acc.gross.add(s.grossSalary),
      pit: acc.pit.add(s.pitAmount),
      pensionEmp: acc.pensionEmp.add(s.pensionEmp),
      pensionEr: acc.pensionEr.add(s.pensionEr),
      net: acc.net.add(s.netPay),
    }),
    {
      gross: new Decimal(0),
      pit: new Decimal(0),
      pensionEmp: new Decimal(0),
      pensionEr: new Decimal(0),
      net: new Decimal(0),
    },
  );

  const payrollTaxDue = totals.pit.add(totals.pensionEmp).add(totals.pensionEr);
  const due = payrollDueDate(period);
  const computed = {
    totalPit: totals.pit.toString(),
    totalPensionEmp: totals.pensionEmp.toString(),
    totalPensionEr: totals.pensionEr.toString(),
    employeeCount: slips.length,
  };

  return prisma.$transaction(async (tx) => {
    await assertAccountingPeriodOpenForDate(tx, payrollDate);
    const existingRun = await tx.payrollRun.findUnique({
      where: { period },
      select: { id: true },
    });
    if (existingRun) {
      const existingPayment = await tx.journalEntry.findFirst({
        where: {
          sourceType: PAYROLL_SALARY_PAYMENT_SOURCE_TYPE,
          sourceId: existingRun.id,
          status: "POSTED",
        },
        select: { id: true },
      });
      if (existingPayment) {
        throw new ValidationError(undefined, "payroll.cannotRerunPaidPayroll");
      }
    }

    const run = await tx.payrollRun.upsert({
      where: { period },
      create: {
        period,
        status: "DRAFT",
        totalGross: totals.gross.toString(),
        totalPit: totals.pit.toString(),
        totalPensionEmp: totals.pensionEmp.toString(),
        totalPensionEr: totals.pensionEr.toString(),
        totalNet: totals.net.toString(),
        createdById: actorId ?? null,
      },
      update: {
        totalGross: totals.gross.toString(),
        totalPit: totals.pit.toString(),
        totalPensionEmp: totals.pensionEmp.toString(),
        totalPensionEr: totals.pensionEr.toString(),
        totalNet: totals.net.toString(),
        createdById: actorId ?? null,
      },
    });

    await tx.payslip.deleteMany({ where: { payrollRunId: run.id } });
    if (slips.length > 0) {
      await tx.payslip.createMany({
        data: slips.map((s) => ({
          payrollRunId: run.id,
          employeeId: s.employeeId,
          grossSalary: s.grossSalary,
          pitAmount: s.pitAmount,
          pensionEmp: s.pensionEmp,
          pensionEr: s.pensionEr,
          netPay: s.netPay,
        })),
      });
    }

    await tx.taxReturn.upsert({
      where: { type_period: { type: "PAYROLL", period } },
      create: {
        type: "PAYROLL",
        period,
        status: "DRAFT",
        computed: computed as unknown as Prisma.InputJsonValue,
        amountDue: payrollTaxDue.toString(),
        dueDate: due,
      },
      update: {
        computed: computed as unknown as Prisma.InputJsonValue,
        amountDue: payrollTaxDue.toString(),
        dueDate: due,
      },
    });

    const hasPayrollCost = totals.gross.add(totals.pensionEr).greaterThan(0);
    if (hasPayrollCost) {
      await createSystemJournalEntry(
        tx,
        {
          date: payrollDate,
          memo: `Payroll ${period}`,
          sourceType: PAYROLL_ACCRUAL_SOURCE_TYPE,
          sourceId: run.id,
          sourceNumber: period,
          lines: buildPayrollPostingLines({
            totalGross: totals.gross.toString(),
            totalPit: totals.pit.toString(),
            totalPensionEmp: totals.pensionEmp.toString(),
            totalPensionEr: totals.pensionEr.toString(),
            totalNet: totals.net.toString(),
          }),
        },
        actorId,
        { replaceExisting: true },
      );
    } else {
      await deleteSystemJournalEntryForSource(tx, PAYROLL_ACCRUAL_SOURCE_TYPE, run.id);
    }

    return run;
  });
}

export async function paySalariesForPayroll(
  input: { period: string; paidAt: Date },
  actorId?: string,
) {
  return prisma.$transaction(async (tx) => {
    const run = await tx.payrollRun.findUnique({
      where: { period: input.period },
    });
    if (!run) throw new NotFoundError();

    const net = new Decimal(run.totalNet.toString());
    if (net.lessThanOrEqualTo(0)) {
      throw new ValidationError(undefined, "payroll.noNetPayToPay");
    }

    await assertAccountingPeriodOpenForDate(tx, input.paidAt);
    const entry = await createSystemJournalEntry(
      tx,
      {
        date: input.paidAt,
        memo: `Salary payment ${run.period}`,
        sourceType: PAYROLL_SALARY_PAYMENT_SOURCE_TYPE,
        sourceId: run.id,
        sourceNumber: run.period,
        lines: buildSalaryPaymentPostingLines({ totalNet: run.totalNet.toString() }),
      },
      actorId,
    );

    return { run, entry };
  });
}

export async function getPayrollRun(period: string) {
  const run = await prisma.payrollRun.findUnique({
    where: { period },
    include: {
      payslips: {
        include: { employee: { select: { name: true, position: true } } },
        orderBy: { employee: { name: "asc" } },
      },
    },
  });
  if (!run) return null;

  const salaryPayment = await prisma.journalEntry.findFirst({
    where: {
      sourceType: PAYROLL_SALARY_PAYMENT_SOURCE_TYPE,
      sourceId: run.id,
      status: "POSTED",
    },
    select: { id: true, entryNumber: true, date: true },
  });

  return { ...run, salaryPayment };
}

export async function listPayrollRuns() {
  return prisma.payrollRun.findMany({ orderBy: { period: "desc" }, take: 24 });
}
