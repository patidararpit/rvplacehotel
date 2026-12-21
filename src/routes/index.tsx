import { checkForceLogoutStatus } from "@/services/Serviceconnection";
import { createFileRoute, Navigate } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  const token = localStorage.getItem("hotel-auth");

  // Token missing → login
  if (!token) {
    return <Navigate to="/login" replace />;
  }

  // Token exists but expired/invalid local auth state → clear + login
  const forceLogout = checkForceLogoutStatus();

  if (forceLogout) {
    return <Navigate to="/login" replace />;
  }

  return <Navigate to="/app" replace />;
}
