import { createFileRoute } from "@tanstack/react-router";
import { LifecycleView } from "@/components/cmms/lifecycle-view";

export const Route = createFileRoute("/lifecycle")({
  component: LifecycleView,
});
