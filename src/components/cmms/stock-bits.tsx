import { Badge } from "@/components/ui/badge";
import { stockLabel, stockTone } from "@/lib/cmms/inventory";
import type { Part, PoStatus } from "@/lib/cmms/types";

const poTone: Record<PoStatus, "neutral" | "info" | "warn" | "good" | "danger"> = {
  draft: "neutral",
  issued: "info",
  partial: "warn",
  received: "good",
  closed: "neutral",
  cancelled: "danger",
};

const poLabel: Record<PoStatus, string> = {
  draft: "Draft",
  issued: "Issued",
  partial: "Partially received",
  received: "Received",
  closed: "Closed",
  cancelled: "Cancelled",
};

export function StockFlag({ part }: { part: Part }) {
  return <Badge tone={stockTone(part)}>{stockLabel(part)}</Badge>;
}

export function PoBadge({ status }: { status: PoStatus }) {
  return <Badge tone={poTone[status]}>{poLabel[status]}</Badge>;
}
