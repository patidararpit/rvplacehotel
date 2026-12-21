import { createFileRoute } from "@tanstack/react-router";
import { InventoryPage } from "@/components/operations/InventoryPage";

export const Route = createFileRoute("/app/inventory/")({
  component: InventoryPage,
});
