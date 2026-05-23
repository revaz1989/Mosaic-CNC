import { Badge } from "@/components/ui/badge";
import type { SlabStatus } from "@/generated/prisma";

const STATUS_VARIANT: Record<
  SlabStatus,
  "default" | "secondary" | "success" | "warning" | "destructive" | "outline"
> = {
  IN_STOCK: "success",
  PARTLY_USED: "warning",
  CONSUMED: "secondary",
  RESERVED: "default",
  ARCHIVED: "outline",
};

export function SlabStatusBadge({
  status,
  label,
}: {
  status: SlabStatus;
  label: string;
}) {
  return <Badge variant={STATUS_VARIANT[status]}>{label}</Badge>;
}
