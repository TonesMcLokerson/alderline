import { createFileRoute } from "@tanstack/react-router";
import { Board } from "@/components/cmms/board";

export const Route = createFileRoute("/")({
  component: Board,
});
