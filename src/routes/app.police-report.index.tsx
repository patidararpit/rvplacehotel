import { createFileRoute } from "@tanstack/react-router";
import { PoliceReportPage } from "@/components/operations/PoliceReportPage";

export const Route = createFileRoute("/app/police-report/")({
  component: PoliceReportPage,
});
