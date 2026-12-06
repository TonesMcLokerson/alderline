import { createFileRoute } from "@tanstack/react-router";
import { UsersView } from "@/components/cmms/users-view";

export const Route = createFileRoute("/users")({
  component: UsersView,
});
