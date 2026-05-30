import { prisma } from "@/lib/db";
import { Decimal } from "@/lib/decimal";
import { computePayslip } from "@/lib/tax/payroll";
import { filingDueDate } from "@/lib/tax/due-date";
import { getTaxSettings } from "@/server/services/settings.service";
import type { CreateEmployeeInput } from "@/lib/validation/finance";
import type { Prisma } from "@/generated/prisma";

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
export async function runPayroll(period: string) {
  const settings = await getTaxSettings();
  const employees = await prisma.employee.findMany({ where: { isActive: true } });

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
      },
      update: {
        totalGross: totals.gross.toString(),
        totalPit: totals.pit.toString(),
        totalPensionEmp: totals.pensionEmp.toString(),
        totalPensionEr: totals.pensionEr.toString(),
        totalNet: totals.net.toString(),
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

    return run;
  });
}

export async function getPayrollRun(period: string) {
  return prisma.payrollRun.findUnique({
    where: { period },
    include: {
      payslips: {
        include: { employee: { select: { name: true, position: true } } },
        orderBy: { employee: { name: "asc" } },
      },
    },
  });
}

export async function listPayrollRuns() {
  return prisma.payrollRun.findMany({ orderBy: { period: "desc" }, take: 24 });
}
