import { createFileRoute } from "@tanstack/react-router";
import { PartsView } from "@/components/cmms/parts-view";

export const Route = createFileRoute("/parts")({
  component: PartsView,
});
