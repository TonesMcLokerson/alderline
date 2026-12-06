import { createFileRoute } from "@tanstack/react-router";
import { PoDetail } from "@/components/cmms/po-detail";

export const Route = createFileRoute("/purchasing_/$poId")({
  component: function PurchaseOrderPage() {
    const { poId } = Route.useParams();
    return <PoDetail poId={poId} />;
  },
});
