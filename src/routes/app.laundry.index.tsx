import { createFileRoute } from "@tanstack/react-router";
import { LaundryPage } from "@/components/operations/LaundryPage";

export const Route = createFileRoute("/app/laundry/")({
  component: LaundryPage,
});
