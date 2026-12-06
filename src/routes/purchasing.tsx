import { createFileRoute } from "@tanstack/react-router";
import { PurchasingView } from "@/components/cmms/purchasing-view";

export const Route = createFileRoute("/purchasing")({
  component: PurchasingView,
});
