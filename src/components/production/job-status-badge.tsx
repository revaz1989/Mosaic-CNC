import { Badge } from "@/components/ui/badge";
import type { ProductionJobStatus } from "@/generated/prisma";

const VARIANT: Record<
  ProductionJobStatus,
  "default" | "secondary" | "success" | "warning" | "destructive" | "outline"
> = {
  PLANNED: "secondary",
  STOCK_CONFIRMED: "default",
  CUTTING: "warning",
  CUTTING_STOPPED: "destructive",
  ASSEMBLY: "default",
  COMPLETED: "success",
  CANCELLED: "outline",
};

export function JobStatusBadge({
  status,
  label,
}: {
  status: ProductionJobStatus;
  label: string;
}) {
  return <Badge variant={VARIANT[status]}>{label}</Badge>;
}
