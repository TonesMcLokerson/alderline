import { createFileRoute } from "@tanstack/react-router";
import { ScheduleView } from "@/components/cmms/schedule-view";

export const Route = createFileRoute("/schedule")({
  component: ScheduleView,
});
