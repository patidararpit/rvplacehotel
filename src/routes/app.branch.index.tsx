import { SelectAllPermissions } from "@/components/SelectAllPermissions";
import { useReadCacheRefresh } from "@/hooks/useReadCacheRefresh";
import { ApiErrorAlert } from "@/components/ApiErrorAlert";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useLatestCallback } from "@/hooks/useLatestCallback";
import { useLatestRequest } from "@/hooks/useLatestRequest";
import { useSafeTimeout } from "@/hooks/useSafeTimeout";
import {
  getApiErrorMessage,
  logClientError,
  normalizeApiError,
} from "@/lib/api-error";
import { asArray } from "@/lib/data";
// src/domains/hotel-admin/branch/index.tsx
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  branch_create_update,
  branch_list,
  delete_branch,
  server_post_json,
  switch_branch,
  toggle_branch_status,
} from "@/services/Serviceconnection";
import { createFileRoute } from "@tanstack/react-router";
import { State } from "country-state-city";
import {
  ArrowRight,
  BarChart3,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  Copy,
  Edit,
  Eye,
  EyeOff,
  Key,
  LayoutDashboard,
  ListChecks,
  Lock as LockIcon,
  Mail,
  MoreVertical,
  Plus,
  Power,
  PowerOff,
  Receipt,
  RefreshCw,
  Search,
  Trash2,
  UserCircle,
  UserCog,
  Users,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
export const Route = createFileRoute("/app/branch/")({
  component: RouteComponent,
});
/* =========================================================
   GST STATE CODES (same as hotel / booking)
========================================================= */
const GST_STATE_CODES: Record<string, string> = {
  "Jammu and Kashmir": "01",
  "Himachal Pradesh": "02",
  Punjab: "03",
  Chandigarh: "04",
  Uttarakhand: "05",
  Haryana: "06",
  Delhi: "07",
  Rajasthan: "08",
  "Uttar Pradesh": "09",
  Bihar: "10",
  Sikkim: "11",
  "Arunachal Pradesh": "12",
  Nagaland: "13",
  Manipur: "14",
  Mizoram: "15",
  Tripura: "16",
  Meghalaya: "17",
  Assam: "18",
  "West Bengal": "19",
  Jharkhand: "20",
  Odisha: "21",
  Chhattisgarh: "22",
  "Madhya Pradesh": "23",
  Gujarat: "24",
  "Dadra and Nagar Haveli and Daman and Diu": "26",
  Maharashtra: "27",
  "Andhra Pradesh": "28",
  Karnataka: "29",
  Goa: "30",
  Lakshadweep: "31",
  Kerala: "32",
  "Tamil Nadu": "33",
  Puducherry: "34",
  "Andaman and Nicobar Islands": "35",
  Telangana: "36",
  "Andhra Pradesh (New)": "37",
  Ladakh: "38",
  "Other Territory": "97",
};
const getGstStateCode = (stateName: string): string => {
  if (!stateName) return "";
  const exact = GST_STATE_CODES[stateName];
  if (exact) return exact;
  const key = Object.keys(GST_STATE_CODES).find(
    (k) => k.toLowerCase() === stateName.toLowerCase(),
  );
  return key ? GST_STATE_CODES[key] : "";
};
const countries = [
  "India",
  "USA",
  "UK",
  "Canada",
  "Australia",
  "UAE",
  "Singapore",
  "Germany",
  "France",
  "Other",
];
interface Branch {
  _id: string;
  branch_id: string;
  branchName: string;
  branchCode: string;
  isActive: boolean;
  hotelId: string;
  address?: string;
  city?: string;
  state?: string;
  stateCode?: string;
  country?: string;
  createdAt?: string;
  createdBy?: string;
  admin?: {
    user_id: string;
    name: string;
    email: string;
    mobile: string;
    isActive: boolean;
    password?: string;
    permissions?: string[];
  };
}
// ─── PERMISSION GROUPS (same as staff page) ────────────────────────────────
const PERMISSION_GROUPS = [
  {
    id: "rooms",
    label: "Rooms",
    icon: Building2,
    color: "blue",
    permissions: [
      { value: "view_rooms", label: "View Rooms" },
      { value: "create_rooms", label: "Create Rooms" },
      { value: "edit_rooms", label: "Edit Rooms" },
      { value: "delete_rooms", label: "Delete Rooms" },
    ],
  },
  {
    id: "bookings",
    label: "Bookings",
    icon: Calendar,
    color: "green",
    permissions: [
      { value: "view_bookings", label: "View Bookings" },
      { value: "create_bookings", label: "Create Bookings" },
      { value: "edit_bookings", label: "Edit Bookings" },
      { value: "delete_bookings", label: "Delete Bookings" },
    ],
  },
  {
    id: "customers",
    label: "Customers",
    icon: Users,
    color: "purple",
    permissions: [
      { value: "view_customers", label: "View Customers" },
      { value: "create_customers", label: "Create Customers" },
      { value: "edit_customers", label: "Edit Customers" },
    ],
  },
  {
    id: "corporate",
    label: "Corporate",
    icon: Building2,
    color: "blue",
    permissions: [
      { value: "view_corporate", label: "View Corporate" },
      { value: "create_corporate", label: "Create Corporate" },
      { value: "edit_corporate", label: "Edit Corporate" },
      { value: "delete_corporate", label: "Delete Corporate" },
    ],
  },
  {
    id: "billing",
    label: "Billing",
    icon: Receipt,
    color: "orange",
    permissions: [{ value: "view_billing", label: "View Billing" }],
  },
  {
    id: "dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    color: "rose",
    permissions: [
      { value: "view_dashboard", label: "View Dashboard" },
      { value: "view_revenue_trend", label: "Revenue Trend" },
      { value: "view_total_rooms", label: "Total Room" },
      { value: "view_total_bookings", label: "Total Bookings" },
      { value: "view_occupied_rooms", label: "Occupied Room" },
      { value: "view_total_revenue", label: "Total Revenue" },
      { value: "view_top_customers", label: "Top Customers" },
      { value: "view_recent_bookings", label: "Recent Bookings" },
      { value: "view_today_activity", label: "Today's Activity" },
    ],
  },
  {
    id: "staff",
    label: "Staff",
    icon: UserCog,
    color: "indigo",
    permissions: [
      { value: "view_staff", label: "View Staff" },
      { value: "manage_staff", label: "Manage Staff" },
    ],
  },
  {
    id: "profile",
    label: "Profile",
    icon: UserCircle,
    color: "indigo",
    permissions: [{ value: "view_profile", label: "View Profile" }],
  },
  {
    id: "kitchen",
    label: "Kitchen",
    icon: UtensilsCrossed,
    color: "orange",
    permissions: [{ value: "view_kitchen", label: "Kitchen" }],
  },
  {
    id: "expenses",
    label: "Expenses",
    icon: Wallet,
    color: "orange",
    permissions: [{ value: "view_expenses", label: "Expenses" }],
  },
  {
    id: "reports",
    label: "Reports",
    icon: BarChart3,
    color: "orange",
    permissions: [{ value: "view_report", label: "Reports" }],
  },
];
// ─── Group Color Helpers ──────────────────────────────────────────────────
const getGroupColor = (color: string) => {
  const colors: Record<string, string> = {
    blue: "border-blue-200 bg-blue-50 text-blue-600",
    green: "border-green-200 bg-green-50 text-green-600",
    purple: "border-purple-200 bg-purple-50 text-purple-600",
    orange: "border-orange-200 bg-orange-50 text-orange-600",
    rose: "border-rose-200 bg-rose-50 text-rose-600",
    indigo: "border-indigo-200 bg-indigo-50 text-indigo-600",
  };
  return colors[color] || colors.blue;
};
const getGroupDotColor = (color: string) => {
  const colors: Record<string, string> = {
    blue: "bg-blue-500",
    green: "bg-green-500",
    purple: "bg-purple-500",
    orange: "bg-orange-500",
    rose: "bg-rose-500",
    indigo: "bg-indigo-500",
  };
  return colors[color] || colors.blue;
};
// ─── localStorage helper to update branch info ──────────────────────────────
function updateBranchInLocalStorage(
  branchId: string,
  branchName: string,
  branchCode: string,
) {
  localStorage.setItem("branch-id", branchId);
  localStorage.setItem("branch-name", branchName);
  localStorage.setItem("branch-code", branchCode);
  try {
    const storedUser = localStorage.getItem("hotel-user");
    if (storedUser) {
      const parsedUser = JSON.parse(storedUser);
      const updatedUser = { ...parsedUser, branchId, branchName, branchCode };
      localStorage.setItem("hotel-user", JSON.stringify(updatedUser));
    }
  } catch (error) {
    logClientError("Dashboard operation failed", error);
  }
}
// ─── Helper: Get User Role & Permissions ──────────────────────────────────
function getUserRole(): string {
  try {
    const user = JSON.parse(localStorage.getItem("hotel-user") || "{}");
    return user.role || localStorage.getItem("hotel-role") || "STAFF";
  } catch {
    return localStorage.getItem("hotel-role") || "STAFF";
  }
}
function getUserPermissions(): string[] {
  try {
    const user = JSON.parse(localStorage.getItem("hotel-user") || "{}");
    return asArray(user.permissions);
  } catch {
    return [];
  }
}
// 🔥 Role-Based Permission Check
function hasPermission(permission: string): boolean {
  const role = getUserRole();
  const permissions = getUserPermissions();
  // 🔥 SUPER_ADMIN and HOTEL_HEAD have ALL permissions
  if (role === "SUPER_ADMIN" || role === "HOTEL_HEAD") {
    return true;
  }
  // For HOTEL_ADMIN / STAFF, check individual permissions
  return permissions.includes(permission);
}
// ─── Restricted Section Component ─────────────────────────────────────────
function RestrictedSection({
  permission,
  children,
}: {
  permission: string;
  children: React.ReactNode;
}) {
  const role = getUserRole();
  if (role === "SUPER_ADMIN" || role === "HOTEL_HEAD") {
    return <>{children}</>;
  }
  if (!hasPermission(permission)) {
    return (
      <div className="rounded-xl border bg-card p-6 shadow-sm">
        <div className="flex flex-col items-center justify-center gap-2 text-center py-6">
          <LockIcon className="h-8 w-8 text-muted-foreground/40" />
          <div>
            <p className="text-sm font-medium text-muted-foreground">
              Access Restricted
            </p>
            <p className="text-xs text-muted-foreground/60">
              You don't have permission to view this section
            </p>
          </div>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
function RouteComponent() {
  const scheduleTimeout = useSafeTimeout();
  const {
    actionError,
    clearActionError,
    reportActionError,
    runAction,
    isActionPending,
  } = useAsyncAction();
  const startRequest = useLatestRequest();
  const fetchBranches = useLatestCallback(
    async (isRefresh = false, background = false) => {
      const request = startRequest("fetchBranches");
      clearActionError();
      if (!canViewBranch) return;
      if (!background) setLoading(true);
      try {
        const payload: Record<string, unknown> = {};
        if (hotelId) {
          payload.hotel_id = hotelId;
        }
        const response = await server_post_json(branch_list, payload, {
          signal: request.signal,
          cache: isRefresh ? "reload" : "default",
        });
        if (!request.isCurrent()) return;
        if (response?.data?.success === true) {
          const branchData = asArray(response.data.data?.branches);
          setBranches(branchData);
        } else {
          const branchData = asArray(
            response?.data?.data?.branches || response?.data?.branches,
          );
          if (branchData.length > 0) {
            setBranches(branchData);
          } else {
            toast.error(response?.data?.message || "Failed to fetch branches");
          }
        }
      } catch (error) {
        if (!request.isCurrent()) return;
        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);
        logClientError("Dashboard operation failed", error);
        toast.error(
          getApiErrorMessage(
            error,
            "Unable to complete this request. Please try again.",
          ),
        );
      } finally {
        if (request.isCurrent()) {
          setLoading(false);
        }
      }
    },
  );
  useReadCacheRefresh(() => {
    fetchBranches(false, true);
  });
  // ✅ hotelId/branchId from localStorage
  const [hotelId] = useState(() => localStorage.getItem("hotel-id") || "");
  const [currentBranchId, setCurrentBranchId] = useState(
    () => localStorage.getItem("branch-id") || "",
  );
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [selectedBranch, setSelectedBranch] = useState<Branch | null>(null);
  const [switchingBranch, setSwitchingBranch] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("all");
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswords, setShowPasswords] = useState<Record<string, boolean>>(
    {},
  );
  // Form state (added stateCode + country + permissions)
  const [formData, setFormData] = useState({
    branchName: "",
    branchCode: "",
    address: "",
    city: "",
    state: "",
    stateCode: "",
    country: "India",
    adminName: "",
    adminEmail: "",
    adminPassword: "",
    adminMobile: "",
    permissions: [] as string[],
  });
  const [formError, setFormError] = useState("");
  // ─── Permissions ──────────────────────────────────────────────────────────
  // 🔥 Role-Based: SUPER_ADMIN and HOTEL_HEAD have all permissions
  const canViewBranch = hasPermission("view_branch");
  const canCreateBranch =
    hasPermission("manage_branch") || hasPermission("create_branch");
  const canEditBranch =
    hasPermission("manage_branch") || hasPermission("edit_branch");
  const canDeleteBranch =
    hasPermission("manage_branch") || hasPermission("delete_branch");
  const canToggleBranch =
    hasPermission("manage_branch") || hasPermission("toggle_branch");
  const canSwitchBranchPerm =
    hasPermission("manage_branch") || hasPermission("switch_branch");
  // ─── Dynamic State dropdown ───────────────────────────────────────────────
  const allIndiaStates = State.getStatesOfCountry("IN");
  const [showStateDropdown, setShowStateDropdown] = useState(false);
  const [stateInput, setStateInput] = useState("");
  const stateDropdownRef = useRef<HTMLDivElement>(null);
  const filteredStates = allIndiaStates.filter((s) =>
    s.name.toLowerCase().includes(stateInput.toLowerCase()),
  );
  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        stateDropdownRef.current &&
        !stateDropdownRef.current.contains(event.target as Node)
      ) {
        setShowStateDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);
  // ─── Load initial data ──────────────────────────────────────────────────────
  useEffect(() => {
    if (canViewBranch) {
      fetchBranches();
    }
  }, [fetchBranches, canViewBranch]);
  // ─── LocalStorage helpers ───────────────────────────────────────────────────
  // ─── Fetch Branches ─────────────────────────────────────────────────────────
  // ─── Check if user can add more branches ────────────────────────────────────
  // ─── Check if user can switch branch (role + permission) ───────────────────
  const canSwitchBranch = (branch: Branch) => {
    if (!canSwitchBranchPerm) return false;
    const userRole = getUserRole();
    if (userRole === "SUPER_ADMIN") return true;
    if (userRole === "HOTEL_HEAD") return true;
    if (userRole === "HOTEL_ADMIN") {
      return (
        branch._id === currentBranchId || branch.branch_id === currentBranchId
      );
    }
    return false;
  };
  // ─── Permission Toggle (checkboxes) ────────────────────────────────────────
  const handlePermissionToggle = (permission: string) => {
    setFormData((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(permission)
        ? prev.permissions.filter((p) => p !== permission)
        : [...prev.permissions, permission],
    }));
  };
  const handleAddBranch = async () => {
    return runAction("handleAddBranch", async () => {
      if (!canCreateBranch) {
        toast.error("You do not have permission to create branches");
        return;
      }
      const {
        branchName,
        branchCode,
        address,
        city,
        state,
        stateCode,
        country,
        adminName,
        adminEmail,
        adminPassword,
        adminMobile,
        permissions,
      } = formData;
      if (!branchName.trim()) {
        setFormError("Branch Name is required");
        return;
      }
      if (!branchCode.trim()) {
        setFormError("Branch Code is required");
        return;
      }
      if (!adminName.trim()) {
        setFormError("Admin Name is required");
        return;
      }
      if (!/^[a-zA-Z\s]+$/.test(adminName)) {
        setFormError("Only letters and spaces are allowed in Admin Name");
        return;
      }
      if (!adminEmail.trim()) {
        setFormError("Admin Email is required");
        return;
      }
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(adminEmail.trim())) {
        setFormError("Please enter a valid email address");
        return;
      }
      if (!adminPassword.trim()) {
        setFormError("Admin Password is required");
        return;
      }
      if (!adminMobile.trim()) {
        setFormError("Admin Mobile is required");
        return;
      }
      const mobileRegex = /^[0-9]{10}$/;
      if (!mobileRegex.test(adminMobile.trim())) {
        setFormError("Mobile number must be exactly 10 digits");
        return;
      }
      if (!address.trim()) {
        setFormError("Street Address is required");
        return;
      }
      if (!city.trim()) {
        setFormError("City is required");
        return;
      }
      if (!state.trim()) {
        setFormError("State is required");
        return;
      }
      if (!country.trim()) {
        setFormError("Country is required");
        return;
      }
      setLoading(true);
      setFormError("");
      try {
        const payload = {
          hotel_id: hotelId,
          branchName: branchName.trim(),
          branchCode: branchCode.trim().toUpperCase(),
          address: address.trim(),
          city: city.trim(),
          state: state.trim(),
          stateCode: stateCode.trim() || getGstStateCode(state),
          country: country.trim() || "India",
          adminName: adminName.trim(),
          adminEmail: adminEmail.trim(),
          adminPassword: adminPassword.trim(),
          adminMobile: adminMobile.trim(),
          permissions, // 🔥 Branch admin ki selected permissions
        };
        const response = await server_post_json(branch_create_update, payload);
        if (response?.data?.success === true) {
          toast.success(response.data.message || "Branch added successfully");
          setIsAddModalOpen(false);
          resetForm();
          fetchBranches();
        } else if (response?.data?.data?.branch) {
          toast.success("Branch added successfully");
          setIsAddModalOpen(false);
          resetForm();
          fetchBranches();
        } else {
          const errorMsg = response?.data?.message || "Failed to add branch";
          setFormError(errorMsg);
          toast.error(errorMsg);
        }
      } catch (error: unknown) {
        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);
        logClientError("Dashboard operation failed", error);
        const errorMsg = getApiErrorMessage(error, "Error adding branch");
        setFormError(
          getApiErrorMessage(
            error,
            "Unable to complete this request. Please try again.",
          ),
        );
        toast.error(
          getApiErrorMessage(
            error,
            "Unable to complete this request. Please try again.",
          ),
        );
      } finally {
        setLoading(false);
      }
    });
  };
  const handleEditBranch = async () => {
    return runAction("handleEditBranch", async () => {
      if (!selectedBranch) return;
      if (!canEditBranch) {
        toast.error("You do not have permission to edit branches");
        return;
      }
      const {
        branchName,
        branchCode,
        address,
        city,
        state,
        stateCode,
        country,
        adminName,
        adminEmail,
        adminPassword,
        adminMobile,
        permissions,
      } = formData;
      if (!branchName.trim()) {
        setFormError("Branch Name is required");
        return;
      }
      if (!branchCode.trim()) {
        setFormError("Branch Code is required");
        return;
      }
      if (!adminName.trim()) {
        setFormError("Admin Name is required");
        return;
      }
      if (!/^[a-zA-Z\s]+$/.test(adminName)) {
        setFormError("Only letters and spaces are allowed in Admin Name");
        return;
      }
      if (!adminEmail.trim()) {
        setFormError("Admin Email is required");
        return;
      }
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(adminEmail.trim())) {
        setFormError("Please enter a valid email address");
        return;
      }
      if (!adminMobile.trim()) {
        setFormError("Admin Mobile is required");
        return;
      }
      const mobileRegex = /^[0-9]{10}$/;
      if (!mobileRegex.test(adminMobile.trim())) {
        setFormError("Mobile number must be exactly 10 digits");
        return;
      }
      if (!address.trim()) {
        setFormError("Street Address is required");
        return;
      }
      if (!city.trim()) {
        setFormError("City is required");
        return;
      }
      if (!state.trim()) {
        setFormError("State is required");
        return;
      }
      if (!country.trim()) {
        setFormError("Country is required");
        return;
      }
      setLoading(true);
      setFormError("");
      try {
        const payload: Record<string, unknown> = {
          branch_id: selectedBranch.branch_id || selectedBranch._id,
          branchName: branchName.trim(),
          branchCode: branchCode.trim().toUpperCase(),
          address: address.trim(),
          city: city.trim(),
          state: state.trim(),
          stateCode: stateCode.trim() || getGstStateCode(state),
          country: country.trim() || "India",
          adminName: adminName.trim(),
          adminEmail: adminEmail.trim(),
          adminMobile: adminMobile.trim(),
          permissions, // 🔥 Updated permissions
        };
        // Only send password if user entered a new one
        if (adminPassword.trim()) {
          payload.adminPassword = adminPassword.trim();
        }
        const response = await server_post_json(branch_create_update, payload);
        if (response?.data?.success === true) {
          toast.success(response.data.message || "Branch updated successfully");
          setIsEditModalOpen(false);
          resetForm();
          fetchBranches();
        } else if (response?.data?.data?.branch) {
          toast.success("Branch updated successfully");
          setIsEditModalOpen(false);
          resetForm();
          fetchBranches();
        } else {
          const errorMsg = response?.data?.message || "Failed to update branch";
          setFormError(errorMsg);
          toast.error(errorMsg);
        }
      } catch (error: unknown) {
        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);
        logClientError("Dashboard operation failed", error);
        const errorMsg = getApiErrorMessage(error, "Error updating branch");
        setFormError(
          getApiErrorMessage(
            error,
            "Unable to complete this request. Please try again.",
          ),
        );
        toast.error(
          getApiErrorMessage(
            error,
            "Unable to complete this request. Please try again.",
          ),
        );
      } finally {
        setLoading(false);
      }
    });
  };
  const handleSwitchBranch = async (branch: Branch) => {
    return runAction("handleSwitchBranch", async () => {
      if (switchingBranch) return;
      if (!canSwitchBranch(branch)) {
        toast.error("You do not have permission to switch branches");
        return;
      }
      const targetBranchId = branch._id || branch.branch_id;
      setSwitchingBranch(targetBranchId);
      try {
        // 🔥 Fix: send the TARGET branch id, not the current one
        const payload = {
          branch_id: targetBranchId,
        };
        const response = await server_post_json(switch_branch, payload);
        if (response?.data?.success) {
          const responseData = response.data.data || response.data;
          const { branch_id, branchName, branchCode } = responseData;
          updateBranchInLocalStorage(branch_id, branchName, branchCode);
          setCurrentBranchId(branch_id);
          toast.success(`✅ Switched to ${branchName}`);
          await fetchBranches();
          scheduleTimeout(() => {
            window.location.reload();
          }, 500);
        } else {
          toast.error(response?.data?.message || "Failed to switch branch");
        }
      } catch (error) {
        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);
        logClientError("Dashboard operation failed", error);
        toast.error(
          getApiErrorMessage(
            error,
            "Unable to complete this request. Please try again.",
          ),
        );
      } finally {
        setSwitchingBranch(null);
      }
    });
  };
  const handleDeleteBranch = async () => {
    return runAction("handleDeleteBranch", async () => {
      if (!selectedBranch) return;
      if (!canDeleteBranch) {
        toast.error("You do not have permission to delete branches");
        return;
      }
      try {
        const targetBranchId = selectedBranch._id || selectedBranch.branch_id;
        const res = await server_post_json(delete_branch, {
          branch_id: targetBranchId,
        });
        if (res?.data?.success) {
          toast.success("Branch deleted successfully");
          setIsDeleteDialogOpen(false);
          if (targetBranchId === localStorage.getItem("branch-id")) {
            localStorage.removeItem("branch-id");
            localStorage.removeItem("branch-name");
            localStorage.removeItem("branch-code");
            scheduleTimeout(() => window.location.reload(), 1000);
          }
          fetchBranches();
        } else {
          toast.error(res?.data?.message || "Delete failed");
        }
      } catch (e) {
        if (normalizeApiError(e).kind === "cancelled") return;
        reportActionError(e);
        toast.error(
          getApiErrorMessage(
            e,
            "Unable to complete this request. Please try again.",
          ),
        );
      }
    });
  };
  const handleToggleStatus = async (branch: Branch) => {
    return runAction("handleToggleStatus", async () => {
      if (!canToggleBranch) {
        toast.error("You do not have permission to change branch status");
        return;
      }
      try {
        // 🔥 Fix: send the TARGET branch id, not the current one
        const targetBranchId = branch._id || branch.branch_id;
        const payload = {
          branch_id: targetBranchId,
          isActive: !branch.isActive,
        };
        const response = await server_post_json(toggle_branch_status, payload);
        if (response?.data?.success) {
          toast.success(
            response?.data?.message || "Status toggled successfully",
          );
          await fetchBranches();
        } else {
          toast.error(response?.data?.message || "Failed to toggle status");
        }
      } catch (error) {
        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);
        logClientError("Dashboard operation failed", error);
        toast.error(
          getApiErrorMessage(
            error,
            "Unable to complete this request. Please try again.",
          ),
        );
      }
    });
  };
  const resetForm = () => {
    setFormData({
      branchName: "",
      branchCode: "",
      address: "",
      city: "",
      state: "",
      stateCode: "",
      country: "India",
      adminName: "",
      adminEmail: "",
      adminPassword: "",
      adminMobile: "",
      permissions: [],
    });
    setStateInput("");
    setShowStateDropdown(false);
    setFormError("");
    setSelectedBranch(null);
  };
  const openEditModal = (branch: Branch) => {
    if (!canEditBranch) {
      toast.error("You do not have permission to edit branches");
      return;
    }
    setSelectedBranch(branch);
    const rawStateCode = branch.stateCode || "";
    const numericStateCode = /^\d{2}$/.test(rawStateCode)
      ? rawStateCode
      : getGstStateCode(branch.state || "");
    setFormData({
      branchName: branch.branchName || "",
      branchCode: branch.branchCode || "",
      address: branch.address || "",
      city: branch.city || "",
      state: branch.state || "",
      stateCode: numericStateCode,
      country: branch.country || "India",
      adminName: branch.admin?.name || "",
      adminEmail: branch.admin?.email || "",
      adminPassword: "",
      adminMobile: branch.admin?.mobile || "",
      permissions: asArray(branch.admin?.permissions), // 🔥 Prefill existing permissions
    });
    setStateInput("");
    setFormError("");
    clearActionError();
    setIsEditModalOpen(true);
  };
  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        toast.success(`${label} copied to clipboard`);
      })
      .catch(() => {
        toast.error("Failed to copy");
      });
  };
  const getInitials = (name: string) => {
    if (!name) return "BR";
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };
  const getStatusColor = (isActive: boolean) => {
    return isActive ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700";
  };
  const getStatusText = (isActive: boolean) => {
    return isActive ? "Active" : "Inactive";
  };
  const getBranchId = (branch: Branch) => {
    return branch._id || branch.branch_id || "";
  };
  const togglePasswordVisibility = (branchId: string) => {
    setShowPasswords((prev) => ({
      ...prev,
      [branchId]: !prev[branchId],
    }));
  };
  const filteredBranches = branches
    .filter((branch) => {
      if (activeTab === "active") return branch.isActive;
      if (activeTab === "inactive") return !branch.isActive;
      return true;
    })
    .filter((branch) => {
      const search = searchTerm.toLowerCase();
      const name = branch.branchName || "";
      const code = branch.branchCode || "";
      const adminEmail = branch.admin?.email || "";
      return (
        name.toLowerCase().includes(search) ||
        code.toLowerCase().includes(search) ||
        adminEmail.toLowerCase().includes(search)
      );
    });
  const activeBranches = branches.filter((b) => b.isActive).length;
  const currentBranch = branches.find(
    (b) => getBranchId(b) === currentBranchId,
  );
  // 🔥 Add button: permission based
  const showAddButton = canCreateBranch;
  // ─── Reusable State + Country fields ──────────────────────────────────────
  const renderLocationFields = (disabled = false) => (
    <div className="border-t pt-4 space-y-3">
      <h4 className="text-sm font-semibold text-foreground uppercase tracking-wider">
        Physical Address Mapping
      </h4>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2 md:col-span-2">
          <Label>Street Address *</Label>
          <Textarea
            placeholder="Enter explicit storefront or facility address details"
            value={formData.address}
            onChange={(e) => {
              setFormData({ ...formData, address: e.target.value });
              setFormError("");
            }}
            className="min-h-[60px]"
            disabled={disabled}
          />
        </div>

        <div className="space-y-2">
          <Label>City *</Label>
          <Input
            placeholder="City"
            value={formData.city}
            onChange={(e) => {
              setFormData({ ...formData, city: e.target.value });
              setFormError("");
            }}
            disabled={disabled}
          />
        </div>

        {/* Dynamic State Dropdown */}
        <div className="space-y-2 relative" ref={stateDropdownRef}>
          <Label>State *</Label>
          <div
            onClick={() => !disabled && setShowStateDropdown((p) => !p)}
            className={`w-full px-3 py-2 border rounded-md bg-background cursor-pointer flex items-center justify-between text-sm ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
          >
            <span
              className={
                formData.state ? "text-foreground" : "text-muted-foreground"
              }
            >
              {formData.state || "Select State"}
            </span>
            <ChevronDown
              className={`h-4 w-4 text-muted-foreground transition-transform ${showStateDropdown ? "rotate-180" : ""}`}
            />
          </div>

          {showStateDropdown && !disabled && (
            <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-card border rounded-md shadow-xl overflow-hidden">
              <div className="p-2 border-b">
                <Input
                  value={stateInput}
                  onChange={(e) => setStateInput(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  placeholder="Search state..."
                  className="h-8 text-sm"
                />
              </div>
              <div className="max-h-48 overflow-y-auto">
                {filteredStates.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    No states found
                  </p>
                ) : (
                  filteredStates.map((s) => (
                    <button
                      key={s.isoCode}
                      type="button"
                      onClick={() => {
                        setFormData((prev) => ({
                          ...prev,
                          state: s.name,
                          stateCode: getGstStateCode(s.name),
                        }));
                        setStateInput("");
                        setShowStateDropdown(false);
                        setFormError("");
                      }}
                      className={`w-full text-left px-4 py-2.5 text-sm border-b last:border-0 hover:bg-primary/5 transition-colors ${
                        formData.state === s.name
                          ? "bg-primary/10 text-primary font-medium"
                          : "text-foreground"
                      }`}
                    >
                      {s.name}
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* State Code (auto-filled, read-only) */}
        <div className="space-y-2">
          <Label>State Code</Label>
          <Input
            value={formData.stateCode}
            readOnly
            className="bg-muted cursor-not-allowed"
            placeholder="Auto from state"
          />
          <p className="text-xs text-muted-foreground">
            Automatically set when you select a state
          </p>
        </div>

        {/* Country */}
        <div className="space-y-2">
          <Label>Country *</Label>
          <select
            value={formData.country}
            onChange={(e) => {
              setFormData({ ...formData, country: e.target.value });
              setFormError("");
            }}
            disabled={disabled}
            className="w-full px-3 py-2 border rounded-md bg-background text-sm"
          >
            <option value="">Select Country</option>
            {countries.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
  // ─── Reusable Permissions Section (checkboxes, staff page jaisa) ───────────
  const renderPermissionsSection = (disabled = false) => (
    <div className="border-t pt-4">
      <h4 className="text-sm font-semibold text-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
        <ListChecks className="w-4 h-4 text-primary" />
        Branch Admin Permissions
        <span className="text-xs font-normal text-muted-foreground ml-1">
          ({formData.permissions.length} selected)
        </span>
      </h4>

      <SelectAllPermissions
        available={PERMISSION_GROUPS.flatMap((group) =>
          group.permissions.map((permission) => permission.value),
        )}
        selected={formData.permissions}
        disabled={disabled}
        onChange={(permissions) =>
          setFormData((previous) => ({ ...previous, permissions }))
        }
      />
      <div className="space-y-3">
        {PERMISSION_GROUPS.map((group) => {
          const groupColor = getGroupColor(group.color);
          const dotColor = getGroupDotColor(group.color);
          const GroupIcon = group.icon;
          return (
            <div
              key={group.id}
              className={`relative pl-4 border-l-2 ${groupColor.split(" ")[0]} rounded-r-lg p-2 ${groupColor.split(" ")[1]} bg-opacity-30`}
            >
              <div className="flex items-center gap-2 mb-2">
                <div className={`w-2 h-2 rounded-full ${dotColor}`}></div>
                <GroupIcon
                  className={`w-3.5 h-3.5 ${groupColor.split(" ")[2]}`}
                />
                <span
                  className={`text-xs font-semibold ${groupColor.split(" ")[2]} uppercase tracking-wider`}
                >
                  {group.label}
                </span>
                <span className="flex-1 h-px bg-current opacity-20"></span>
                <span className="text-[10px] text-muted-foreground">
                  {
                    group.permissions.filter((p) =>
                      formData.permissions.includes(p.value),
                    ).length
                  }
                  /{group.permissions.length}
                </span>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-1 pl-4">
                {group.permissions.map((perm) => {
                  const isChecked = formData.permissions.includes(perm.value);
                  return (
                    <label
                      key={perm.value}
                      className={`flex items-center gap-1.5 text-xs py-1 px-1.5 rounded transition-colors ${
                        disabled
                          ? "cursor-not-allowed opacity-50"
                          : "cursor-pointer"
                      } ${isChecked ? "bg-white/60" : "hover:bg-white/30"}`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        disabled={disabled}
                        onChange={() => handlePermissionToggle(perm.value)}
                        className="w-3.5 h-3.5 text-primary rounded border-border focus:ring-primary cursor-pointer"
                      />
                      <span
                        className={`text-gray-700 ${isChecked ? "font-medium" : ""}`}
                      >
                        {perm.label}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-xs text-muted-foreground mt-4 italic flex items-center gap-1">
        <span className="w-2 h-2 rounded-full bg-primary/30"></span>
        Select permissions for this branch admin
      </p>
    </div>
  );
  // ─── No Permission ────────────────────────────────────────────────────────
  if (!canViewBranch) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <LockIcon className="h-16 w-16 text-muted-foreground/30" />
        <h2 className="mt-4 text-2xl font-semibold text-foreground">
          Access Denied
        </h2>
        <p className="text-sm text-muted-foreground">
          You don't have permission to view branches
        </p>
      </div>
    );
  }

  return (
    <div className=" space-y-6">
      <ApiErrorAlert error={actionError} />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Branches</h1>
          <p className="text-muted-foreground mt-1">
            Manage all branches across your hotel chain
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchBranches}
            disabled={loading}
          >
            <RefreshCw
              className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>

          {/* 🔥 Only show Add Branch button if user has permission */}
          {showAddButton && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div>
                    <Button
                      onClick={() => {
                        clearActionError();
                        setIsAddModalOpen(true);
                      }}
                      className="gap-2"
                    >
                      <Plus className="h-4 w-4" />
                      Add Branch
                    </Button>
                  </div>
                </TooltipTrigger>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>
      </div>

      {/* Stats Cards - Permission Based */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <RestrictedSection permission="view_branch">
          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">
                  Total Branches
                </p>
                <p className="text-2xl font-bold">{branches.length}</p>
              </div>
              <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <Building2 className="h-5 w-5 text-primary" />
              </div>
            </CardContent>
          </Card>
        </RestrictedSection>

        <RestrictedSection permission="view_branch">
          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">
                  Active Branches
                </p>
                <p className="text-2xl font-bold text-green-600">
                  {activeBranches}
                </p>
              </div>
              <div className="h-10 w-10 rounded-lg bg-green-100 flex items-center justify-center">
                <Check className="h-5 w-5 text-green-600" />
              </div>
            </CardContent>
          </Card>
        </RestrictedSection>

        <RestrictedSection permission="view_branch">
          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">
                  Current Branch
                </p>
                <p className="text-lg font-bold truncate max-w-[150px]">
                  {currentBranch?.branchName || "None"}
                </p>
              </div>
              <div className="h-10 w-10 rounded-lg bg-blue-100 flex items-center justify-center">
                <Users className="h-5 w-5 text-blue-600" />
              </div>
            </CardContent>
          </Card>
        </RestrictedSection>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
            <Tabs
              value={activeTab}
              onValueChange={setActiveTab}
              className="w-full sm:w-auto"
            >
              <TabsList>
                <TabsTrigger value="all">All</TabsTrigger>
                <TabsTrigger value="active">Active</TabsTrigger>
                <TabsTrigger value="inactive">Inactive</TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search branches..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Branch List */}
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center h-48">
              <RefreshCw className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : filteredBranches.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 text-muted-foreground">
              <Building2 className="h-12 w-12 mb-3 opacity-20" />
              <p className="text-lg font-medium">No branches found</p>
              <p className="text-sm">Add your first branch to get started</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-muted/50 border-b">
                  <tr>
                    <th className="text-left text-xs font-medium text-muted-foreground uppercase tracking-wider px-4 py-3">
                      Branch
                    </th>
                    <th className="text-left text-xs font-medium text-muted-foreground uppercase tracking-wider px-4 py-3">
                      Code
                    </th>
                    <th className="text-left text-xs font-medium text-muted-foreground uppercase tracking-wider px-4 py-3">
                      Admin Email
                    </th>
                    <th className="text-left text-xs font-medium text-muted-foreground uppercase tracking-wider px-4 py-3">
                      Password
                    </th>
                    <th className="text-left text-xs font-medium text-muted-foreground uppercase tracking-wider px-4 py-3">
                      Permissions
                    </th>
                    <th className="text-left text-xs font-medium text-muted-foreground uppercase tracking-wider px-4 py-3">
                      Status
                    </th>
                    <th className="text-right text-xs font-medium text-muted-foreground uppercase tracking-wider px-4 py-3">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredBranches.map((branch) => {
                    const branchId = getBranchId(branch);
                    const isCurrent = branchId === currentBranchId;
                    const isSwitching = switchingBranch === branchId;
                    const showPassword = showPasswords[branchId] || false;
                    const canSwitch = canSwitchBranch(branch);
                    return (
                      <tr
                        key={branchId || Math.random()}
                        className="hover:bg-muted/30 transition-colors"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <Avatar className="h-8 w-8">
                              <AvatarFallback className="bg-primary/10 text-primary text-xs">
                                {getInitials(branch.branchName)}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <div className="font-medium text-sm">
                                {branch.branchName || "Unnamed"}
                              </div>
                              {isCurrent && (
                                <Badge className="text-[10px] px-1.5 py-0.5 bg-primary text-primary-foreground">
                                  Current
                                </Badge>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant="outline"
                            className="font-mono text-xs"
                          >
                            {branch.branchCode || "N/A"}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          {branch.admin?.email ? (
                            <div className="flex items-center gap-2">
                              <span className="text-sm">
                                {branch.admin.email}
                              </span>
                              <button
                                onClick={() =>
                                  copyToClipboard(branch.admin!.email, "Email")
                                }
                                className="text-muted-foreground hover:text-primary transition-colors"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-sm text-muted-foreground">
                              —
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {branch.admin?.password ? (
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-mono">
                                {showPassword
                                  ? branch.admin.password
                                  : "••••••••"}
                              </span>
                              <button
                                onClick={() =>
                                  togglePasswordVisibility(branchId)
                                }
                                className="text-muted-foreground hover:text-primary transition-colors"
                              >
                                {showPassword ? (
                                  <EyeOff className="h-3.5 w-3.5" />
                                ) : (
                                  <Eye className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                onClick={() =>
                                  copyToClipboard(
                                    branch.admin!.password || "",
                                    "Password",
                                  )
                                }
                                className="text-muted-foreground hover:text-primary transition-colors"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-sm text-muted-foreground">
                              —
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {branch.admin?.permissions &&
                          branch.admin.permissions.length > 0 ? (
                            <Badge variant="outline" className="text-xs gap-1">
                              <ListChecks className="h-3 w-3" />
                              {branch.admin.permissions.length} permissions
                            </Badge>
                          ) : (
                            <span className="text-sm text-muted-foreground">
                              —
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <Badge className={getStatusColor(branch.isActive)}>
                            {getStatusText(branch.isActive)}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {/* 🔥 Switch - only if permission + role allows */}
                            {!isCurrent && branch.isActive && canSwitch && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleSwitchBranch(branch)}
                                disabled={
                                  !!switchingBranch ||
                                  isActionPending("handleSwitchBranch")
                                }
                                className="h-8 px-2 text-xs"
                              >
                                {isSwitching ? (
                                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <>
                                    <ArrowRight className="h-3.5 w-3.5" />
                                    Switch
                                  </>
                                )}
                              </Button>
                            )}

                            {/* 🔥 Toggle status - only if permission */}
                            {!isCurrent && canToggleBranch && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleToggleStatus(branch)}
                                className={`h-8 w-8 p-0 ${
                                  branch.isActive
                                    ? "text-red-500 hover:text-red-600"
                                    : "text-green-500 hover:text-green-600"
                                }`}
                                disabled={isActionPending("handleToggleStatus")}
                                aria-busy={isActionPending(
                                  "handleToggleStatus",
                                )}
                              >
                                {branch.isActive ? (
                                  <PowerOff className="h-4 w-4" />
                                ) : (
                                  <Power className="h-4 w-4" />
                                )}
                              </Button>
                            )}

                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-8 w-8 p-0"
                                >
                                  <MoreVertical className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-48">
                                <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                <DropdownMenuSeparator />
                                {/* 🔥 Edit - only if permission */}
                                {canEditBranch && (
                                  <DropdownMenuItem
                                    onClick={() => openEditModal(branch)}
                                  >
                                    <Edit className="h-4 w-4 mr-2" />
                                    Edit Branch
                                  </DropdownMenuItem>
                                )}
                                {branch.admin?.email && (
                                  <>
                                    <DropdownMenuItem
                                      onClick={() =>
                                        copyToClipboard(
                                          branch.admin!.email,
                                          "Email",
                                        )
                                      }
                                    >
                                      <Mail className="h-4 w-4 mr-2" />
                                      Copy Email
                                    </DropdownMenuItem>
                                    {branch.admin.password && (
                                      <DropdownMenuItem
                                        onClick={() =>
                                          copyToClipboard(
                                            branch.admin!.password || "",
                                            "Password",
                                          )
                                        }
                                      >
                                        <Key className="h-4 w-4 mr-2" />
                                        Copy Password
                                      </DropdownMenuItem>
                                    )}
                                  </>
                                )}
                                <DropdownMenuSeparator />
                                {/* 🔥 Delete - only if permission */}
                                {canDeleteBranch && (
                                  <DropdownMenuItem
                                    className="text-destructive"
                                    onClick={() => {
                                      setSelectedBranch(branch);
                                      clearActionError();
                                      setIsDeleteDialogOpen(true);
                                    }}
                                  >
                                    <Trash2 className="h-4 w-4 mr-2" />
                                    Delete Branch
                                  </DropdownMenuItem>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add Branch Modal */}
      <Dialog
        open={isAddModalOpen}
        onOpenChange={(open) => {
          if (!open) resetForm();
          setIsAddModalOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-4xl h-[85vh] flex flex-col p-0 overflow-hidden">
          <ApiErrorAlert error={actionError} />

          <DialogHeader className="p-6 pb-4 border-b flex-shrink-0">
            <DialogTitle>Add New Branch</DialogTitle>
            <DialogDescription>
              Create a new branch with standalone administrator login records.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Branch Core Info */}
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-foreground uppercase tracking-wider">
                Branch Core Data
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Branch Name *</Label>
                  <Input
                    placeholder="e.g., Downtown Branch"
                    value={formData.branchName}
                    onChange={(e) => {
                      setFormData({ ...formData, branchName: e.target.value });
                      setFormError("");
                    }}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Branch Code *</Label>
                  <Input
                    placeholder="e.g., DTB001"
                    value={formData.branchCode}
                    onChange={(e) => {
                      setFormData({
                        ...formData,
                        branchCode: e.target.value.toUpperCase(),
                      });
                      setFormError("");
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Branch Admin Details */}
            <div className="border-t pt-4 space-y-3">
              <div>
                <h4 className="text-sm font-semibold text-foreground uppercase tracking-wider">
                  Branch Manager Details
                </h4>
                <p className="text-xs text-muted-foreground mt-0.5">
                  You can configure a unique, local profile and administrative
                  password credential specifically for this individual facility.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Admin Name *</Label>
                  <Input
                    placeholder="Admin full name"
                    value={formData.adminName}
                    onChange={(e) => {
                      setFormData({ ...formData, adminName: e.target.value });
                      setFormError("");
                    }}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Admin Email *</Label>
                  <Input
                    type="email"
                    placeholder="admin@branch.com"
                    value={formData.adminEmail}
                    onChange={(e) => {
                      setFormData({ ...formData, adminEmail: e.target.value });
                      setFormError("");
                    }}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Admin Password *</Label>
                  <div className="relative">
                    <Input
                      type={showPassword ? "text" : "password"}
                      placeholder="Enter password"
                      value={formData.adminPassword}
                      onChange={(e) => {
                        setFormData({
                          ...formData,
                          adminPassword: e.target.value,
                        });
                        setFormError("");
                      }}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8 p-0"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Admin Mobile *</Label>
                  <Input
                    type="tel"
                    placeholder="9876543210"
                    maxLength={10}
                    value={formData.adminMobile}
                    onChange={(e) => {
                      const value = e.target.value
                        .replace(/\D/g, "")
                        .slice(0, 10);
                      setFormData({ ...formData, adminMobile: value });
                      setFormError("");
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Location fields (State + StateCode + Country) */}
            {renderLocationFields(false)}

            {/* 🔥 Permissions Section (checkboxes) */}
            {renderPermissionsSection(false)}

            {formError && (
              <p className="text-sm font-medium text-destructive bg-destructive/10 p-3 rounded-lg">
                {formError}
              </p>
            )}
          </div>

          <DialogFooter className="p-6 pt-4 border-t bg-muted/20 flex-shrink-0">
            <Button
              variant="outline"
              onClick={() => {
                setIsAddModalOpen(false);
                resetForm();
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={handleAddBranch}
              disabled={loading || isActionPending("handleAddBranch")}
            >
              {loading ? (
                <RefreshCw className="h-4 w-4 animate-spin mr-2" />
              ) : null}
              Add Branch
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Branch Modal */}
      <Dialog
        open={isEditModalOpen}
        onOpenChange={(open) => {
          if (!open) resetForm();
          setIsEditModalOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-4xl h-[85vh] flex flex-col p-0 overflow-hidden">
          <ApiErrorAlert error={actionError} />

          <DialogHeader className="p-6 pb-4 border-b flex-shrink-0">
            <DialogTitle>Edit Branch</DialogTitle>
            <DialogDescription>
              Modify historical baseline configurations or replace specific
              facility administrative accounts.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Branch Core Info */}
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-foreground uppercase tracking-wider">
                Branch Core Data
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Branch Name *</Label>
                  <Input
                    placeholder="Branch name"
                    value={formData.branchName}
                    onChange={(e) => {
                      setFormData({ ...formData, branchName: e.target.value });
                      setFormError("");
                    }}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Branch Code *</Label>
                  <Input
                    placeholder="Branch code"
                    value={formData.branchCode}
                    onChange={(e) => {
                      setFormData({
                        ...formData,
                        branchCode: e.target.value.toUpperCase(),
                      });
                      setFormError("");
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Branch Admin Details */}
            <div className="border-t pt-4 space-y-3">
              <div>
                <h4 className="text-sm font-semibold text-foreground uppercase tracking-wider">
                  Branch Manager Details
                </h4>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Update administrative settings. Leave the profile password
                  empty to retain the current authentication configurations.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Admin Name *</Label>
                  <Input
                    placeholder="Admin full name"
                    value={formData.adminName}
                    onChange={(e) => {
                      setFormData({ ...formData, adminName: e.target.value });
                      setFormError("");
                    }}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Admin Email *</Label>
                  <Input
                    type="email"
                    placeholder="admin@branch.com"
                    value={formData.adminEmail}
                    onChange={(e) => {
                      setFormData({ ...formData, adminEmail: e.target.value });
                      setFormError("");
                    }}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Admin Password (Leave blank to keep current)</Label>
                  <div className="relative">
                    <Input
                      type={showPassword ? "text" : "password"}
                      placeholder="Enter new password"
                      value={formData.adminPassword}
                      onChange={(e) => {
                        setFormData({
                          ...formData,
                          adminPassword: e.target.value,
                        });
                        setFormError("");
                      }}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8 p-0"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Admin Mobile *</Label>
                  <Input
                    placeholder="9876543210"
                    maxLength={10}
                    value={formData.adminMobile}
                    onChange={(e) => {
                      const value = e.target.value
                        .replace(/\D/g, "")
                        .slice(0, 10);
                      setFormData({ ...formData, adminMobile: value });
                      setFormError("");
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Location fields (State + StateCode + Country) */}
            {renderLocationFields(false)}

            {/* 🔥 Permissions Section (checkboxes) */}
            {renderPermissionsSection(false)}

            {formError && (
              <p className="text-sm font-medium text-destructive bg-destructive/10 p-3 rounded-lg">
                {formError}
              </p>
            )}
          </div>

          <DialogFooter className="p-6 pt-4 border-t bg-muted/20 flex-shrink-0">
            <Button
              variant="outline"
              onClick={() => {
                setIsEditModalOpen(false);
                resetForm();
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={handleEditBranch}
              disabled={loading || isActionPending("handleEditBranch")}
            >
              {loading ? (
                <RefreshCw className="h-4 w-4 animate-spin mr-2" />
              ) : null}
              Update Branch
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog
        open={isDeleteDialogOpen}
        onOpenChange={setIsDeleteDialogOpen}
      >
        <AlertDialogContent>
          <ApiErrorAlert error={actionError} />

          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the
              branch and all associated data.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDeleteBranch}
              disabled={isActionPending("handleDeleteBranch")}
              aria-busy={isActionPending("handleDeleteBranch")}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
