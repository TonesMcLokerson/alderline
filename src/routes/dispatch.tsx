import { createFileRoute } from "@tanstack/react-router";
import { DispatchView } from "@/components/cmms/dispatch-view";

export const Route = createFileRoute("/dispatch")({
  component: DispatchView,
});
