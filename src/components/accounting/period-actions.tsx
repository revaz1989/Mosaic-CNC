import {
  closeAccountingPeriodAction,
  reopenAccountingPeriodAction,
} from "@/server/actions/accounting";
import { Button } from "@/components/ui/button";

export function PeriodActionButton({
  locale,
  period,
  status,
  closeLabel,
  reopenLabel,
}: {
  locale: string;
  period: string;
  status: "OPEN" | "CLOSED";
  closeLabel: string;
  reopenLabel: string;
}) {
  const action = status === "OPEN" ? closeAccountingPeriodAction : reopenAccountingPeriodAction;
  return (
    <form action={action}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="period" value={period} />
      <Button type="submit" size="sm" variant={status === "OPEN" ? "outline" : "secondary"}>
        {status === "OPEN" ? closeLabel : reopenLabel}
      </Button>
    </form>
  );
}
