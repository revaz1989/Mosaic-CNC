/**
 * Tax-filing due dates. The statutory deadline for VAT, payroll (PIT + pension)
 * and monthly CIT is the 15th of the month following the reporting period.
 *
 * Tax Code Art. 4 §6: when the last day of a deadline falls on a non-working
 * day, the deadline moves to the end of the next working day. We roll Saturdays
 * and Sundays forward to the following Monday. (Public holidays are not modelled;
 * because we only ever move the date *later*, an unmodelled holiday can never
 * cause the tool to understate the deadline and trigger a late filing.)
 */

/** Roll a UTC date forward to the next weekday if it lands on Sat/Sun. */
export function rollToBusinessDay(date: Date): Date {
  const d = new Date(date.getTime());
  // getUTCDay: 0 = Sunday, 6 = Saturday.
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) {
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return d;
}

/**
 * Due date for a monthly tax return: the 15th of the month following `period`
 * ("YYYY-MM"), rolled to the next working day. `period` month is 1-based, and
 * Date.UTC's month is 0-based, so passing it directly yields the *next* month.
 */
export function filingDueDate(period: string): Date {
  const [y, m] = period.split("-").map(Number);
  return rollToBusinessDay(new Date(Date.UTC(y, m, 15)));
}
