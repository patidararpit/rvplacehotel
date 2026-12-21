import Loader from "@/components/Loader";
import { Sidebar } from "@/components/Sidebar";
import { Topbar } from "@/components/Topbar";
import { useAuthSession } from "@/hooks/useAuthSession";
import {
  createFileRoute,
  Navigate,
  Outlet,
  useRouterState,
} from "@tanstack/react-router";

export const Route = createFileRoute("/app")({
  component: AppLayout,
});

function AppLayout() {
  const isLoggedIn = useAuthSession();

  const routePending = useRouterState({
    select: (state) =>
      state.isLoading || state.isTransitioning || state.status === "pending",
  });

  // ============================================================
  // AUTH GUARD
  // ============================================================

  if (!isLoggedIn) {
    return <Navigate to="/login" replace />;
  }

  // ============================================================
  // APP
  // ============================================================

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />

        <div className="relative min-h-0 flex-1">
          {routePending && (
            <Loader
              contained
              message="Loading page..."
              detail="Preparing the requested page."
            />
          )}
          <main
            aria-busy={routePending}
            className="h-full overflow-auto px-4 py-6 sm:px-6 lg:px-8"
          >
            <div
              inert={routePending}
              className="mx-auto w-full max-w-[1400px] space-y-6"
            >
              <Outlet />
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
