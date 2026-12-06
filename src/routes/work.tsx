import { createFileRoute } from "@tanstack/react-router";
import { WorkView } from "@/components/cmms/work-view";

export const Route = createFileRoute("/work")({
  component: WorkView,
});
