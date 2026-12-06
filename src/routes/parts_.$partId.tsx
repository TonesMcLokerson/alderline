import { createFileRoute } from "@tanstack/react-router";
import { PartDetail } from "@/components/cmms/part-detail";

export const Route = createFileRoute("/parts_/$partId")({
  component: function PartPage() {
    const { partId } = Route.useParams();
    return <PartDetail partId={partId} />;
  },
});
