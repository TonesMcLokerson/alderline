import { createFileRoute } from "@tanstack/react-router";
import { ReportsView } from "@/components/cmms/reports-view";

export const Route = createFileRoute("/reports")({
  component: ReportsView,
});
