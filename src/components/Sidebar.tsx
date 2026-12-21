import type { FileRoutesByTo } from "@/routeTree.gen";
import type { SessionUser } from "@/types/session";
// src/components/Sidebar.tsx

import { cn } from "@/lib/utils";
import { useUIStore } from "@/store/uiStore";
import { Link, useRouterState } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  Bed,
  Bell,
  Building2,
  CalendarCheck,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  ReceiptText,
  Search,
  User,
  UserCircle,
  UserCog,
  Users,
  UtensilsCrossed,
  Wallet,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Role = "HOTEL_ADMIN" | "HOTEL_HEAD" | "STAFF";

// ─── NavItem type ─────────────────────────────────────────────────────────────

interface NavItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
  permission?: string;
}

// ─── Nav definitions ──────────────────────────────────────────────────────────

const hotelAdminNav: NavItem[] = [
  {
    label: "Dashboard",
    to: "/app",
    icon: LayoutDashboard,
    permission: "view_dashboard",
  },
  { label: "Rooms", to: "/app/rooms", icon: Bed, permission: "view_rooms" },
  {
    label: "Customers",
    to: "/app/customers",
    icon: Users,
    permission: "view_customers",
  },
  {
    label: "Bookings",
    to: "/app/bookings",
    icon: CalendarCheck,
    permission: "view_bookings",
  },
  {
    label: "Tie-Up Corporate",
    to: "/app/corporate",
    icon: Building2,
    permission: "view_corporate",
  },
  // {
  //   label: "Online Booking",
  //   to: "/app/online-booking",
  //   icon: QrCode,
  //   permission: "view_bookings",
  // },
  {
    label: "Kitchen",
    to: "/app/kitchen",
    icon: UtensilsCrossed,
    permission: "view_kitchen",
  },

  {
    label: "Calendar",
    to: "/app/calendar",
    icon: CalendarDays,
    permission: "view_calendar",
  },
  {
    label: "Billing",
    to: "/app/billing",
    icon: ReceiptText,
    permission: "view_billing",
  },
  {
    label: "Expenses",
    to: "/app/expenses",
    icon: Wallet,
    permission: "view_expenses",
  },

  {
    label: "Profile",
    to: "/app/profile",
    icon: UserCircle,
    permission: "view_profile",
  },
  {
    label: "Reports",
    to: "/app/reports",
    icon: BarChart3,
    permission: "view_report",
  },
  { label: "Platform", to: "/app/platform", icon: UserCog },
  {
    label: "Housekeeping",
    to: "/app/housekeeping",
    icon: Bed,
    permission: "view_housekeeping",
  },
  {
    label: "Inventory",
    to: "/app/inventory",
    icon: UtensilsCrossed,
    permission: "view_inventory",
  },
  {
    label: "Laundry",
    to: "/app/laundry",
    icon: ReceiptText,
    permission: "view_laundry",
  },
  { label: "Staff", to: "/app/staff", icon: UserCog, permission: "view_staff" },
  {
    label: "Staff Attendance",
    to: "/app/staff-activity",
    icon: UserCog,
    permission: "view_staff",
  },
  {
    label: "Police Guest Register",
    to: "/app/police-report",
    icon: Users,
    permission: "view_police_report",
  },
  {
    label: "Addons / Service Prices",
    to: "/app/addons",
    icon: ReceiptText,
    permission: "view_addons",
  },
];

const hotelHeadNav: NavItem[] = [
  { label: "Dashboard", to: "/app", icon: LayoutDashboard },
  { label: "Rooms", to: "/app/rooms", icon: Bed },
  { label: "Hotel Branches", to: "/app/branch", icon: GitBranch },
  { label: "Customers", to: "/app/customers", icon: Users },

  { label: "Bookings", to: "/app/bookings", icon: CalendarCheck },
  { label: "Tie-Up Corporate", to: "/app/corporate", icon: Building2 },
  // { label: "Online Booking", to: "/app/online-booking", icon: QrCode },
  { label: "Kitchen", to: "/app/kitchen", icon: UtensilsCrossed },
  { label: "Calendar", to: "/app/calendar", icon: CalendarDays },
  { label: "Billing", to: "/app/billing", icon: ReceiptText },
  { label: "Expenses", to: "/app/expenses", icon: Wallet },
  { label: "Staff", to: "/app/staff", icon: UserCog },
  { label: "Reports", to: "/app/reports", icon: BarChart3 },
  { label: "Profile", to: "/app/profile", icon: UserCircle },
  { label: "Platform", to: "/app/platform", icon: UserCog },
  // { label: "OTA Integration", to: "/app/otaIntegration", icon: UserCog },
  {
    label: "Housekeeping",
    to: "/app/housekeeping",
    icon: Bed,
    permission: "view_housekeeping",
  },
  {
    label: "Inventory",
    to: "/app/inventory",
    icon: UtensilsCrossed,
    permission: "view_inventory",
  },
  {
    label: "Laundry",
    to: "/app/laundry",
    icon: ReceiptText,
    permission: "view_laundry",
  },
  
  {
    label: "Staff Attendance",
    to: "/app/staff-activity",
    icon: UserCog,
    permission: "view_staff",
  },
  {
    label: "Police Guest Register",
    to: "/app/police-report",
    icon: Users,
    permission: "view_police_report",
  },
  {
    label: "Addons / Service Prices",
    to: "/app/addons",
    icon: ReceiptText,
    permission: "view_addons",
  },
];

const staffNav: NavItem[] = [
  { label: "Dashboard", to: "/app", icon: LayoutDashboard },
  { label: "Rooms", to: "/app/rooms", icon: Bed, permission: "view_rooms" },
  {
    label: "Customers",
    to: "/app/customers",
    icon: Users,
    permission: "view_customers",
  },
  {
    label: "Bookings",
    to: "/app/bookings",
    icon: CalendarCheck,
    permission: "view_bookings",
  },
  {
    label: "Corporate",
    to: "/app/corporate",
    icon: Building2,
    permission: "view_corporate",
  },
  // { label: "Online Booking", to: "/app/online-booking", icon: QrCode, permission: "view_bookings" },
  {
    label: "Kitchen",
    to: "/app/kitchen",
    icon: UtensilsCrossed,
    permission: "view_kitchen",
  },
  {
    label: "Calendar",
    to: "/app/calendar",
    icon: CalendarDays,
    permission: "view_calendar",
  },
  {
    label: "Billing",
    to: "/app/billing",
    icon: ReceiptText,
    permission: "view_billing",
  },
  { label: "Expenses", to: "/app/expenses", icon: Wallet, permission: "view_expenses" },
  {
    label: "Reports",
    to: "/app/reports",
    icon: BarChart3,
    permission: "view_report",
  },
  {
    label: "Profile",
    to: "/app/profile",
    icon: UserCircle,
    permission: "view_profile",
  },
  {
    label: "Housekeeping",
    to: "/app/housekeeping",
    icon: Bed,
    permission: "view_housekeeping",
  },
  {
    label: "Inventory",
    to: "/app/inventory",
    icon: UtensilsCrossed,
    permission: "view_inventory",
  },
  {
    label: "Laundry",
    to: "/app/laundry",
    icon: ReceiptText,
    permission: "view_laundry",
  },
  {
    label: "My Attendance & Salary",
    to: "/app/staff-activity",
    icon: UserCog,
  },
  {
    label: "Police Guest Register",
    to: "/app/police-report",
    icon: Users,
    permission: "view_police_report",
  },
  {
    label: "Addons / Service Prices",
    to: "/app/addons",
    icon: ReceiptText,
    permission: "view_addons",
  },
];

// ─── navForRole with Role-Based Access ──────────────────────────────────────

function navForRole(
  role?: string,
  permissions: string[] = [],
): { primary: NavItem[] } {
  let baseNav: NavItem[] = [];

  switch (role) {
    case "HOTEL_HEAD":
      baseNav = hotelHeadNav;
      break;
    case "HOTEL_ADMIN":
      baseNav = hotelAdminNav;
      break;
    case "STAFF":
      baseNav = staffNav;
      break;
    default:
      baseNav = [];
  }

  // 🔥 Filter based on role
  const filteredNav = baseNav.filter((item) => {
    // 🔥 HOTEL_HEAD & HOTEL_ADMIN - show all items (no permission check)
    if (role === "HOTEL_HEAD" || role === "HOTEL_ADMIN") {
      return true;
    }

    // 🔥 STAFF - check permission
    if (role === "STAFF") {
      // No permission required - always show
      if (!item.permission) return true;
      // Check if user has the required permission
      const aliases: Record<string, string[]> = {
        view_report: ["view_reports"],
        view_housekeeping: ["manage_housekeeping"],
        view_inventory: ["manage_inventory"],
        view_laundry: ["manage_laundry"],
      };
      return [item.permission, ...(aliases[item.permission] || [])].some(
        (permission) => permissions.includes(permission),
      );
    }

    return true;
  });

  return { primary: filteredNav };
}

// ─── localStorage helper ──────────────────────────────────────────────────────

function getLocalUser() {
  const raw = localStorage.getItem("hotel-user");
  let parsed: SessionUser = {};
  try {
    parsed = raw ? JSON.parse(raw) : {};
  } catch {
    /* ignore */
  }

  const role =
    parsed.role || localStorage.getItem("hotel-role") || "HOTEL_ADMIN";

  // 🔥 Read permissions
  let permissions: string[] = [];
  try {
    const permsRaw = localStorage.getItem("user-permissions");
    if (permsRaw) {
      permissions = JSON.parse(permsRaw);
    } else {
      permissions = parsed.permissions || [];
    }
  } catch (e) {
    permissions = parsed.permissions || [];
  }

  return {
    name: parsed.name || "",
    avatar: parsed.avatar || "",
    role: role as Role,
    hotelName: localStorage.getItem("hotel-name") || "Hotel Management",
    hotelRole: role,
    branchName: localStorage.getItem("branch-name") || "",
    permissions: permissions,
  };
}

function handleLogout() {
  localStorage.clear();
  sessionStorage.clear();
  window.location.href = "/login";
}

// ─── NavLink ──────────────────────────────────────────────────────────────────

function NavLink({
  item,
  collapsed,
  onClick,
}: {
  item: NavItem;
  collapsed: boolean;
  onClick?: () => void;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const targetTo = item.to;
  const isActive = targetTo === "/app" ? pathname === "/app" : pathname.startsWith(targetTo);
  const Icon = item.icon;

  return (
    <Link
      to={targetTo as keyof FileRoutesByTo}
      search={{}}
      activeOptions={{ exact: targetTo === "/app" }}
      onClick={() => {
        onClick?.();
      }}
      className={cn(
        "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors data-[transitioning]:opacity-60",
        isActive
          ? "bg-sidebar-accent text-primary"
          : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
      )}
    >
      {isActive && (
        <motion.span
          layoutId="active-pill"
          className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r bg-primary"
          transition={{ type: "spring", stiffness: 400, damping: 32 }}
        />
      )}
      <Icon className="h-4.5 w-4.5 shrink-0" />
      {!collapsed && <span className="truncate">{item.label}</span>}
    </Link>
  );
}

// ─── UserDropdown ─────────────────────────────────────────────────────────────

function UserDropdown({ collapsed }: { collapsed: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // 🔥 Reactive user display state
  const [userData, setUserData] = useState(() => {
    const user = getLocalUser();

    return {
      name: user.name || "",
      avatar: user.avatar || "",
      branchName: user.branchName || "",
      role: user.role || "HOTEL_ADMIN",
    };
  });

  // 🔥 Sync name + avatar whenever localStorage changes
  useEffect(() => {
    const syncUserData = () => {
      const user = getLocalUser();

      setUserData({
        name: user.name || "",
        avatar: user.avatar || "",
        branchName: user.branchName || "",
        role: user.role || "HOTEL_ADMIN",
      });
    };

    // Initial sync
    syncUserData();

    // Same-tab updates
    window.addEventListener("localStorageUpdate", syncUserData);

    // Cross-tab updates
    window.addEventListener("storage", syncUserData);

    return () => {
      window.removeEventListener("localStorageUpdate", syncUserData);
      window.removeEventListener("storage", syncUserData);
    };
  }, []);

  useEffect(() => {
    function onOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", onOutside);

    return () => {
      document.removeEventListener("mousedown", onOutside);
    };
  }, []);

  const { name, avatar, branchName, role } = userData;

  const initials = name
    .split(" ")
    .map((n: string) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const getRoleLabel = (role: string) => {
    switch (role) {
      case "HOTEL_HEAD":
        return "Hotel Head";
      case "HOTEL_ADMIN":
        return "Hotel Admin";
      case "STAFF":
        return "Staff";
      default:
        return role;
    }
  };

  return (
    <div ref={ref} className="relative px-2 pb-2">
      <button
        onClick={() => setOpen((p) => !p)}
        className={cn(
          "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
          "hover:bg-sidebar-accent/60 text-sidebar-foreground/80 hover:text-sidebar-foreground",
          collapsed && "justify-center px-2",
        )}
      >
        <div className="relative shrink-0">
          {avatar ? (
            <img
              src={avatar}
              alt={name}
              className="h-8 w-8 rounded-full object-cover ring-2 ring-sidebar-border"
            />
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 ring-2 ring-sidebar-border">
              <span className="text-[11px] font-semibold text-primary">
                {initials || <User className="h-4 w-4" />}
              </span>
            </div>
          )}

          <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-sidebar bg-emerald-500" />
        </div>

        {!collapsed && (
          <>
            <div className="min-w-0 flex-1 text-left">
              <p className="truncate text-sm font-medium leading-none text-sidebar-foreground">
                {name || "User"}
              </p>

              <p className="mt-0.5 truncate text-[10px] text-sidebar-foreground/50">
                {getRoleLabel(role)}
                {branchName && ` · ${branchName}`}
              </p>
            </div>

            <ChevronDown
              className={cn(
                "h-3.5 w-3.5 shrink-0 text-sidebar-foreground/40 transition-transform",
                open && "rotate-180",
              )}
            />
          </>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.15 }}
            className={cn(
              "absolute z-50 min-w-[180px] rounded-xl border border-sidebar-border bg-sidebar shadow-xl",
              collapsed
                ? "bottom-full left-full ml-2 mb-0"
                : "bottom-full left-2 right-2 mb-1",
            )}
          >
            <div className="p-1">
              <button
                onClick={handleLogout}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-red-500 transition-colors hover:bg-red-500/10"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
// ─── TopBar ──────────────────────────────────────────────────────────────────

function TopBar({ onMenuClick }: { onMenuClick: () => void }) {
  const { hotelName, hotelRole } = getLocalUser();

  return (
    <div className="displayNoneClss flex items-center justify-between border-b border-sidebar-border bg-sidebar px-4 py-3 lg:hidden">
      <div className="flex items-center gap-3">
        <button
          onClick={onMenuClick}
          className="rounded-md p-1.5 text-sidebar-foreground/70 hover:bg-sidebar-accent"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div>
          <p className="text-sm font-semibold leading-none text-sidebar-foreground">
            {hotelName}
          </p>
          <p className="mt-0.5 text-[10px] uppercase tracking-widest text-sidebar-foreground/50">
            {hotelRole.replace(/_/g, " ")}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1">
        <button className="rounded-md p-1.5 text-sidebar-foreground/70 hover:bg-sidebar-accent">
          <Search className="h-4.5 w-4.5" />
        </button>
        <button className="relative rounded-md p-1.5 text-sidebar-foreground/70 hover:bg-sidebar-accent">
          <Bell className="h-4.5 w-4.5" />
          <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-primary" />
        </button>
      </div>
    </div>
  );
}

// ─── SidebarBrand ─────────────────────────────────────────────────────────────

function SidebarBrand({ collapsed }: { collapsed: boolean }) {
  const { hotelName, hotelRole } = getLocalUser();
  const [hotelLogo, setHotelLogo] = useState(
    () => localStorage.getItem("hotel-logo") || "",
  );

  useEffect(() => {
    const handleUpdate = () => {
      setHotelLogo(localStorage.getItem("hotel-logo") || "");
    };
    window.addEventListener("localStorageUpdate", handleUpdate);
    window.addEventListener("storage", handleUpdate);
    return () => {
      window.removeEventListener("localStorageUpdate", handleUpdate);
      window.removeEventListener("storage", handleUpdate);
    };
  }, []);

  return (
    <div
      className={cn(
        "flex items-center gap-3 px-4 py-5",
        collapsed && "justify-center px-2",
      )}
    >
      <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-sidebar-border bg-sidebar-accent shadow-glow">
        {hotelLogo ? (
          <img
            src={hotelLogo}
            alt="Hotel Logo"
            className="h-full w-full object-cover"
          />
        ) : (
          <Building2 className="h-5 w-5 text-primary" />
        )}
      </div>

      {!collapsed && (
        <div className="min-w-0">
          <p className="truncate font-display text-lg font-semibold leading-none text-sidebar-foreground">
            {hotelName}
          </p>
          <p className="mt-1 text-[10px] uppercase tracking-widest text-sidebar-foreground/50">
            {hotelRole.replace(/_/g, " ")}
          </p>
        </div>
      )}
    </div>
  );
}

// ─── SidebarBody ──────────────────────────────────────────────────────────────

function SidebarBody({
  collapsed,
  onItemClick,
}: {
  collapsed: boolean;
  onItemClick?: () => void;
}) {
  const user = getLocalUser();
  const role = user.role;
  const permissions = user.permissions || [];

  // 🔥 Get filtered nav items (permission based only for STAFF)
  const { primary } = navForRole(role, permissions);

  if (primary.length === 0) {
    return (
      <div className="flex flex-1 flex-col overflow-hidden">
        <SidebarBrand collapsed={collapsed} />
        <div className="flex-1 flex items-center justify-center px-4 text-center">
          <p className="text-xs text-sidebar-foreground/40">
            No menu items available
          </p>
        </div>
        <div className="mx-3 border-t border-sidebar-border" />
        <UserDropdown collapsed={collapsed} />
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <SidebarBrand collapsed={collapsed} />

      <nav className="flex-1 space-y-1 overflow-y-auto px-2 pb-4 scrollbar-thin">
        {!collapsed && (
          <p className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-widest text-sidebar-foreground/40">
            Workspace
          </p>
        )}
        {primary.map((item) => (
          <NavLink
            key={item.to}
            item={item}
            collapsed={collapsed}
            onClick={onItemClick}
          />
        ))}
      </nav>

      <div className="mx-3 border-t border-sidebar-border" />

      <UserDropdown collapsed={collapsed} />
    </div>
  );
}

// ─── Sidebar ──────────────────────────────────────────────────────────────────

export function Sidebar() {
  const {
    sidebarCollapsed,
    toggleSidebar,
    mobileSidebarOpen,
    setMobileSidebar,
  } = useUIStore();

  return (
    <>
      <TopBar onMenuClick={() => setMobileSidebar(true)} />

      <aside
        className={cn(
          "relative hidden lg:flex flex-col border-r border-sidebar-border bg-sidebar transition-all duration-300",
          sidebarCollapsed ? "w-[76px]" : "w-64",
        )}
      >
        <SidebarBody collapsed={sidebarCollapsed} />

        <button
          onClick={toggleSidebar}
          className="absolute -right-3 top-20 flex h-6 w-6 items-center justify-center rounded-full border border-sidebar-border bg-sidebar text-sidebar-foreground shadow-md hover:bg-sidebar-accent"
          aria-label="Toggle sidebar"
        >
          <ChevronLeft
            className={cn(
              "h-3.5 w-3.5 transition-transform",
              sidebarCollapsed && "rotate-180",
            )}
          />
        </button>
      </aside>

      <AnimatePresence>
        {mobileSidebarOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileSidebar(false)}
              className="fixed inset-0 z-40 bg-black/50 lg:hidden"
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 260 }}
              className="fixed inset-y-0 left-0 z-50 flex w-72 flex-col bg-sidebar lg:hidden"
            >
              <button
                onClick={() => setMobileSidebar(false)}
                className="absolute right-3 top-3 rounded-md p-1.5 text-sidebar-foreground/70 hover:bg-sidebar-accent"
              >
                <X className="h-4 w-4" />
              </button>
              <SidebarBody
                collapsed={false}
                onItemClick={() => setMobileSidebar(false)}
              />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
