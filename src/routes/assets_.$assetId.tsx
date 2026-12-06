import { createFileRoute } from "@tanstack/react-router";
import { AssetDetail } from "@/components/cmms/asset-detail";

export const Route = createFileRoute("/assets_/$assetId")({
  component: function AssetPage() {
    const { assetId } = Route.useParams();
    return <AssetDetail assetId={assetId} />;
  },
});
