import type { SessionUser } from "@/types/session";

export function hasAccess(...permissions: string[]): boolean {
  let user: SessionUser = {};
  try {
    user = JSON.parse(localStorage.getItem("hotel-user") || "{}");
  } catch {
    /* corrupt session denies access */
  }
  const role = user.role || localStorage.getItem("hotel-role");
  if (role === "HOTEL_HEAD" || role === "HOTEL_ADMIN") return true;
  if (role !== "STAFF") return false;
  return permissions.some((permission) =>
    user.permissions?.includes(permission),
  );
}
export function isManagement(): boolean {
  let role = localStorage.getItem("hotel-role");
  try {
    role = JSON.parse(localStorage.getItem("hotel-user") || "{}").role || role;
  } catch {
    /* use session role */
  }
  return role === "HOTEL_HEAD" || role === "HOTEL_ADMIN";
}

export function isEmployee(): boolean {
  try {
    const user = JSON.parse(localStorage.getItem("hotel-user") || "{}");
    return (user.role || localStorage.getItem("hotel-role")) === "STAFF";
  } catch {
    return false;
  }
}
