import { createFileRoute } from "@tanstack/react-router";
import { AssetsView } from "@/components/cmms/assets-view";

export const Route = createFileRoute("/assets")({
  component: AssetsView,
});
