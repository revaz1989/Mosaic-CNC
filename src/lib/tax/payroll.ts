import { Decimal, money, type DecimalInput } from "@/lib/decimal";

/**
 * Payroll withholding for an employee.
 *  - Personal income tax (PIT) on salary = 20% (Tax Code Art. 81), withheld by
 *    the employer as tax agent, declared monthly by the 15th.
 *  - Funded pension (Law on Funded Pension): 2% employee + 2% employer
 *    (the state also contributes 2/1/0% by income band — that is the budget's
 *    money, not the company's, so it is not computed here).
 *
 * NOTE (verify in payroll phase F3 with an accountant): this computes PIT on the
 * full gross. Georgian practice may exclude the 2% employee pension contribution
 * from the PIT base. Kept simple here; the base rule is the single thing to
 * confirm before payroll goes live.
 */
export interface PayslipResult {
  grossSalary: string;
  pitAmount: string; // employee income tax withheld
  pensionEmp: string; // employee pension contribution (withheld)
  pensionEr: string; // employer pension contribution (company cost on top)
  netPay: string; // what the employee receives
  employerCost: string; // gross + employer pension
}

export function computePayslip(input: {
  grossSalary: DecimalInput;
  pitRate: DecimalInput;
  pensionEmployeeRate: DecimalInput;
  pensionEmployerRate: DecimalInput;
  pensionOptIn?: boolean;
}): PayslipResult {
  const gross = new Decimal(input.grossSalary);
  const optIn = input.pensionOptIn ?? true;

  const pit = gross.mul(new Decimal(input.pitRate).div(100));
  const pensionEmp = optIn
    ? gross.mul(new Decimal(input.pensionEmployeeRate).div(100))
    : new Decimal(0);
  const pensionEr = optIn
    ? gross.mul(new Decimal(input.pensionEmployerRate).div(100))
    : new Decimal(0);
  const net = gross.minus(pit).minus(pensionEmp);
  const employerCost = gross.add(pensionEr);

  return {
    grossSalary: money(gross).toString(),
    pitAmount: money(pit).toString(),
    pensionEmp: money(pensionEmp).toString(),
    pensionEr: money(pensionEr).toString(),
    netPay: money(net).toString(),
    employerCost: money(employerCost).toString(),
  };
}
