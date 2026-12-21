import { createFileRoute } from "@tanstack/react-router";
import { HousekeepingPage } from "@/components/operations/HousekeepingPage";

export const Route = createFileRoute("/app/housekeeping/")({
  component: HousekeepingRoute,
  validateSearch: (search: Record<string, unknown>): { taskId?: string } => ({ taskId: typeof search.taskId === 'string' ? search.taskId : undefined }),
});

function HousekeepingRoute() { const { taskId } = Route.useSearch(); return <HousekeepingPage taskId={taskId} />; }
