import { createFileRoute } from "@tanstack/react-router";
import { StaffActivityPage } from "@/components/operations/StaffActivityPage";

export const Route = createFileRoute("/app/staff-activity/")({
  component: StaffActivityPage,
});
