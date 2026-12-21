import { StaffActivityPage } from "@/components/operations/StaffActivityPage";
import { SelectAllPermissions } from "@/components/SelectAllPermissions";
import { useReadCacheRefresh } from "@/hooks/useReadCacheRefresh";
import { ApiErrorAlert } from "@/components/ApiErrorAlert";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useLatestRequest } from "@/hooks/useLatestRequest";
import { useSafeTimeout } from "@/hooks/useSafeTimeout";
import {
  getApiErrorMessage,
  getApiFieldErrors,
  logClientError,
  normalizeApiError,
} from "@/lib/api-error";
import { asArray } from "@/lib/data";
// src/domains/hotel-admin/staff/index.tsx

import {
  server_post_json,
  staff_create_update,
  staff_list,
  toggle_staff_status,
} from "@/services/Serviceconnection";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertCircle,
  BarChart3,
  Bell,
  Building2,
  Calculator,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Coffee,
  Copy,
  Edit,
  Eye,
  HelpCircle,
  LayoutDashboard,
  ListChecks,
  Loader2,
  Lock,
  Lock as LockIcon,
  Mail,
  Phone,
  Plus,
  Receipt,
  RefreshCw,
  Save,
  Search,
  Shield,
  Trash2,
  Unlock,
  User,
  UserCircle,
  UserCog,
  Users,
  UtensilsCrossed,
  Wrench,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

export const Route = createFileRoute("/app/staff/")({
  component: RouteComponent,
});

// ─── Types ──────────────────────────────────────────────────────────────────

interface Staff {
  user_id: string;
  staff_id: string;
  name: string;
  email: string;
  mobile: string;
  role: "STAFF" | "HOTEL_ADMIN";
  designation: string;
  monthlySalary?: number;
  joiningDate?: string;
  permissions: string[];
  isActive: boolean;
  hotel_id?: string;
  branch_id?: string;
  hotelName?: string;
  branchName?: string;
  branchCode?: string;
  hotelAdminPassword?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface StaffFormData {
  _id?: string;
  staff_id?: string;
  name: string;
  email: string;
  mobile: string;
  password: string;
  designation: string;
  monthlySalary: number;
  joiningDate: string;
  permissions: string[];
  isActive: boolean;
}

interface ToastState {
  show: boolean;
  message: string;
  type: "success" | "error" | "info";
}

// ─── Constants ──────────────────────────────────────────────────────────────

const DESIGNATIONS = [
  { value: "MANAGER", label: "Manager", icon: UserCog },
  { value: "RECEPTIONIST", label: "Receptionist", icon: User },
  { value: "HOUSEKEEPING", label: "Housekeeping", icon: Building2 },
  { value: "MAINTENANCE", label: "Maintenance", icon: Wrench },
  { value: "SECURITY", label: "Security", icon: Shield },
  { value: "ACCOUNTANT", label: "Accountant", icon: Calculator },
  { value: "KITCHEN_STAFF", label: "Kitchen Staff", icon: UtensilsCrossed },
  { value: "WAITER", label: "Waiter", icon: Coffee },
  { value: "BELLBOY", label: "Bellboy", icon: Bell },
  { value: "CONCIERGE", label: "Concierge", icon: HelpCircle },
  { value: "OTHER", label: "Other", icon: Users },
];

// ─── PERMISSION GROUPS (Hierarchical) ────────────────────────────────────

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
    icon: UserCircle,
    color: "orange",
    permissions: [{ value: "view_kitchen", label: "Kitchen" }],
  },
  {
    id: "expenses",
    label: "Expenses",
    icon: UserCircle,
    color: "orange",
    permissions: [{ value: "view_expenses", label: "Expenses" }],
  },
  {
    id: "reports",
    label: "Reports",
    icon: BarChart3,
    color: "orange",
    permissions: [{ value: "view_report", label: "reports" }],
  },
  {
    id: "housekeeping",
    label: "Housekeeping",
    icon: UserCog,
    color: "indigo",
    permissions: [
      { value: "view_housekeeping", label: "View assigned tasks" },
      { value: "manage_housekeeping", label: "Assign and manage tasks" },
    ],
  },
  {
    id: "inventory",
    label: "Inventory",
    icon: UserCog,
    color: "indigo",
    permissions: [
      { value: "view_inventory", label: "View stock and movements" },
      { value: "manage_inventory", label: "Manage stock" },
    ],
  },
  {
    id: "laundry",
    label: "Laundry",
    icon: UserCog,
    color: "indigo",
    permissions: [
      { value: "view_laundry", label: "View laundry" },
      { value: "manage_laundry", label: "Manage laundry" },
    ],
  },
  {
    id: "compliance",
    label: "Police Guest Register",
    icon: UserCog,
    color: "indigo",
    permissions: [
      { value: "view_police_report", label: "View and export guest register" },
    ],
  },
  {
    id: "addons",
    label: "Addons / Service Prices",
    icon: UserCog,
    color: "indigo",
    permissions: [{ value: "view_addons", label: "View service prices" }],
  },
  // {
  //   id: 'addons',
  //   label: 'Addons',
  //   icon: Puzzle,
  //   color: 'purple',
  //   permissions: [
  //     { value: 'view_addons', label: 'addons' },
  //   ]
  // }
];

// ─── Flattened PERMISSIONS for backward compatibility ────────────────────

const PERMISSIONS = PERMISSION_GROUPS.flatMap((group) => group.permissions);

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

// ─── Helper: Get User Role & Permissions ──────────────────────────────────

function getUserRole(): string {
  try {
    const user = JSON.parse(localStorage.getItem("hotel-user") || "{}");
    return user.role || "STAFF";
  } catch {
    return "STAFF";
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

  // 🔥 HOTEL_HEAD and HOTEL_ADMIN have ALL permissions
  if (role === "HOTEL_HEAD" || role === "HOTEL_ADMIN") {
    return true;
  }

  // For STAFF role, check individual permissions
  return permissions.includes(permission);
}

function isStaffRole(): boolean {
  const role = getUserRole();
  return role === "STAFF";
}

// ─── Restricted Section Component ─────────────────────────────────────────

function RestrictedSection({
  permission,
  children,
}: {
  permission: string;
  children: React.ReactNode;
}) {
  // 🔥 HOTEL_HEAD and HOTEL_ADMIN always see everything
  const role = getUserRole();
  if (role === "HOTEL_HEAD" || role === "HOTEL_ADMIN") {
    return <>{children}</>;
  }

  // For STAFF, check permission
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
  const showToast = useCallback(
    (message: string, type: "success" | "error" | "info" = "success") => {
      setToast({ show: true, message, type });
      scheduleTimeout(
        () => {
          setToast({ show: false, message: "", type: "success" });
        },
        3000,
        "toast",
      );
    },
    [scheduleTimeout],
  );

  const {
    actionError,
    clearActionError,
    reportActionError,
    runAction,
    isActionPending,
  } = useAsyncAction();
  const startRequest = useLatestRequest();

  // ─── State ──────────────────────────────────────────────────────────────────

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [staffList, setStaffList] = useState<Staff[]>([]);

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedStaff, setSelectedStaff] = useState<Staff | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [statusAction, setStatusAction] = useState<
    "activate" | "deactivate" | null
  >(null);
  const [modalMode, setModalMode] = useState<"create" | "edit" | "view">(
    "create",
  );
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [designationFilter, setDesignationFilter] = useState<string>("ALL");
  const [showPassword, setShowPassword] = useState(false);
  const [expandedStaffId, setExpandedStaffId] = useState<string | null>(null);

  // ─── Permissions ──────────────────────────────────────────────────────────

  // 🔥 Role-Based: HOTEL_HEAD and HOTEL_ADMIN have all permissions
  const canViewStaff = hasPermission("view_staff");
  const canCreateStaff =
    hasPermission("manage_staff") || hasPermission("create_staff");
  const canEditStaff =
    hasPermission("manage_staff") || hasPermission("edit_staff");
  const canDeleteStaff =
    hasPermission("manage_staff") || hasPermission("delete_staff");
  const canManageStaff = hasPermission("manage_staff");
  const currentUserRole = getUserRole();

  // ─── Form State ────────────────────────────────────────────────────────────

  const [formData, setFormData] = useState<StaffFormData>({
    name: "",
    email: "",
    mobile: "",
    password: "",
    designation: "STAFF",
    monthlySalary: 0,
    joiningDate: "",
    permissions: [],
    isActive: true,
  });

  const [salaryEffectiveFrom, setSalaryEffectiveFrom] = useState(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
      new Date(),
    ),
  );
  const [salaryReason, setSalaryReason] = useState("");
  const [salaryNotes, setSalaryNotes] = useState("");
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<ToastState>({
    show: false,
    message: "",
    type: "success",
  });
  const [copiedField, setCopiedField] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // ─── Fetch Staff ──────────────────────────────────────────────────────────

  const fetchStaff = useCallback(
    async (isRefresh: boolean = false, background = false) => {
      const request = startRequest("fetchStaff");
      clearActionError();

      if (!canViewStaff) {
        setLoading(false);
        return;
      }

      try {
        if (isRefresh && !background) setRefreshing(true);
        else if (!background) setLoading(true);

        const branchId = localStorage.getItem("branch-id");
        const payload: Record<string, unknown> = {};

        if (branchId) {
          payload.branch_id = branchId;
        }

        const response = await server_post_json(staff_list, payload, {
          signal: request.signal,
          cache: isRefresh ? "reload" : "default",
        });
        if (!request.isCurrent()) return;

        if (response?.data?.success) {
          const staffData = asArray(response.data.data);
          const staffArray = Array.isArray(staffData) ? staffData : [staffData];
          setStaffList(staffArray);
        } else {
          showToast("Failed to fetch staff", "error");
        }
      } catch (error) {
        if (!request.isCurrent()) return;

        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);

        logClientError("Dashboard operation failed", error);
        showToast(
          getApiErrorMessage(
            error,
            "Unable to complete this request. Please try again.",
          ),
          "error",
        );
      } finally {
        if (request.isCurrent()) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [
      canViewStaff,
      reportActionError,
      startRequest,
      showToast,
      clearActionError,
    ],
  );
  useReadCacheRefresh(() => {
    fetchStaff(false, true);
  });

  useEffect(() => {
    fetchStaff();
  }, [fetchStaff]);

  // ─── Filters ──────────────────────────────────────────────────────────────

  const filteredStaff = useMemo(() => {
    let filtered = staffList;

    if (searchTerm) {
      const search = searchTerm.toLowerCase();
      filtered = filtered.filter(
        (staff) =>
          staff.name?.toLowerCase().includes(search) ||
          staff.email?.toLowerCase().includes(search) ||
          staff.mobile?.includes(search) ||
          staff.branchName?.toLowerCase().includes(search) ||
          staff.designation?.toLowerCase().includes(search),
      );
    }

    if (roleFilter !== "ALL") {
      filtered = filtered.filter((staff) => staff.role === roleFilter);
    }

    if (designationFilter !== "ALL") {
      filtered = filtered.filter(
        (staff) => staff.designation === designationFilter,
      );
    }

    if (statusFilter !== "ALL") {
      filtered = filtered.filter((staff) => {
        const isActive = statusFilter === "ACTIVE";
        return staff.isActive === isActive;
      });
    }

    return filtered;
  }, [searchTerm, roleFilter, designationFilter, statusFilter, staffList]);

  // ─── Copy ─────────────────────────────────────────────────────────────────

  const handleCopy = async (text: string, field: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      scheduleTimeout(() => setCopiedField(""), 2000);
    } catch (error) {
      logClientError("Dashboard operation failed", error);
    }
  };

  // ─── Form Handlers ────────────────────────────────────────────────────────

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    const { name } = e.target;
    let { value } = e.target;

    if (name === "mobile") {
      value = value.replace(/\D/g, "");
    }

    setFormData((prev) => ({ ...prev, [name]: value }));
    if (formErrors[name]) {
      setFormErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  const handlePermissionToggle = (permission: string) => {
    setFormData((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(permission)
        ? prev.permissions.filter((p) => p !== permission)
        : [...prev.permissions, permission],
    }));
  };

  const toggleExpand = (staffId: string) => {
    setExpandedStaffId(expandedStaffId === staffId ? null : staffId);
  };

  const openCreateModal = () => {
    if (!canCreateStaff && !canManageStaff) {
      showToast("You do not have permission to create staff", "error");
      return;
    }
    setModalMode("create");
    setFormData({
      name: "",
      email: "",
      mobile: "",
      password: "",
      designation: "STAFF",
      monthlySalary: 0,
      joiningDate: "",
      permissions: [],
      isActive: true,
    });
    setFormErrors({});
    setSelectedStaff(null);
    clearActionError();
    setIsModalOpen(true);
  };

  const openEditModal = (staff: Staff) => {
    if (!canEditStaff && !canManageStaff) {
      showToast("You do not have permission to edit staff", "error");
      return;
    }
    setModalMode("edit");
    setSelectedStaff(staff);
    setSalaryReason("");
    setSalaryNotes("");
    setSalaryEffectiveFrom(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date()),
    );
    setFormData({
      staff_id: staff.user_id,
      name: staff.name,
      email: staff.email,
      mobile: staff.mobile,
      password: "",
      designation: staff.designation || "STAFF",
      monthlySalary: staff.monthlySalary || 0,
      joiningDate: staff.joiningDate || "",
      permissions: asArray(staff.permissions),
      isActive: staff.isActive,
    });
    setFormErrors({});
    clearActionError();
    setIsModalOpen(true);
  };

  const openViewModal = (staff: Staff) => {
    setModalMode("view");
    setSelectedStaff(staff);
    clearActionError();
    setIsModalOpen(true);
  };

  const openDeleteModal = (staff: Staff) => {
    if (!canDeleteStaff && !canManageStaff) {
      showToast("You do not have permission to delete staff", "error");
      return;
    }
    setSelectedStaff(staff);
    clearActionError();
    setIsDeleteModalOpen(true);
  };

  const openStatusModal = (staff: Staff, action: "activate" | "deactivate") => {
    if (!canManageStaff) {
      showToast("You do not have permission to change staff status", "error");
      return;
    }
    setSelectedStaff(staff);
    setStatusAction(action);
    clearActionError();
    setIsStatusModalOpen(true);
  };

  // ─── Submit ─────────────────────────────────────────────────────────────────

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    return runAction("handleSubmit", async () => {
      e.preventDefault();

      const errors: Record<string, string> = {};
      if (!formData.name.trim()) {
        errors.name = "Name is required";
      } else if (!/^[a-zA-Z\s]+$/.test(formData.name)) {
        errors.name = "Only letters and spaces are allowed in name";
      }
      if (!formData.email.trim()) {
        errors.email = "Email is required";
      } else {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(formData.email.trim())) {
          errors.email = "Invalid email format";
        }
      }
      if (!formData.mobile.trim()) {
        errors.mobile = "Mobile is required";
      } else if (!/^[0-9]{10}$/.test(formData.mobile.trim())) {
        errors.mobile = "Mobile number must be exactly 10 digits";
      }
      if (
        !Number.isFinite(Number(formData.monthlySalary)) ||
        Number(formData.monthlySalary) < 0
      )
        errors.monthlySalary = "Salary must be zero or greater";
      if (
        modalMode === "edit" &&
        Number(formData.monthlySalary) !==
          (selectedStaff?.monthlySalary || 0) &&
        !salaryReason.trim()
      )
        errors.salaryReason = "Salary revision reason is required";
      if (!formData.designation) errors.designation = "Designation is required";
      if (modalMode === "create" && !formData.password.trim()) {
        errors.password = "Password is required";
      }

      if (Object.keys(errors).length > 0) {
        setFormErrors(errors);
        showToast(Object.values(errors)[0] as string, "error");
        return;
      }

      setSubmitting(true);

      try {
        const payload: Record<string, unknown> = {
          staff_id: formData.staff_id || formData._id || undefined,
          name: formData.name,
          email: formData.email,
          mobile: formData.mobile,
          role: modalMode === "edit" ? selectedStaff?.role || "STAFF" : "STAFF",
          designation: formData.designation,
          monthlySalary: Number(formData.monthlySalary),
          joiningDate: formData.joiningDate,
          ...(modalMode === "edit" &&
          Number(formData.monthlySalary) !== (selectedStaff?.monthlySalary || 0)
            ? {
                effectiveFrom: salaryEffectiveFrom,
                reason: salaryReason,
                notes: salaryNotes,
              }
            : {}),
          permissions: formData.permissions,
          isActive: formData.isActive,
          hotel_id: localStorage.getItem("hotel-id"),
          branch_id: localStorage.getItem("branch-id"),
        };

        if (modalMode === "create" || formData.password) {
          payload.password = formData.password;
        }

        const response = await server_post_json(staff_create_update, payload);

        if (response?.data?.success) {
          const responseData = response.data;
          const updatedStaff = responseData.data;
          const newToken = responseData.token;

          if (newToken) {
            localStorage.setItem("hotel-auth", newToken);
          }

          const currentUser = JSON.parse(
            localStorage.getItem("hotel-user") || "{}",
          );

          if (currentUser.user_id === updatedStaff?.user_id) {
            const updatedUser = {
              ...currentUser,
              permissions: formData.permissions,
              name: formData.name,
              email: formData.email,
              mobile: formData.mobile,
            };
            localStorage.setItem("hotel-user", JSON.stringify(updatedUser));

            window.dispatchEvent(new Event("localStorageUpdate"));
            window.dispatchEvent(new Event("storage"));
          }

          showToast(
            modalMode === "edit"
              ? "Staff updated successfully!"
              : "Staff created successfully!",
            "success",
          );
          setIsModalOpen(false);
          fetchStaff();
        } else {
          showToast(response?.data?.message || "Operation failed", "error");
        }
      } catch (error: unknown) {
        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);
        setFormErrors((prev) => ({
          ...prev,
          ...getApiFieldErrors(error, Object.keys(formData)),
        }));

        logClientError("Dashboard operation failed", error);
        const errorMsg = getApiErrorMessage(error, "Error saving staff");
        showToast(
          getApiErrorMessage(
            error,
            "Unable to complete this request. Please try again.",
          ),
          "error",
        );
      } finally {
        setSubmitting(false);
      }
    });
  };

  // ─── Status Change ────────────────────────────────────────────────────────

  const handleStatusChange = async () => {
    return runAction("handleStatusChange", async () => {
      if (!selectedStaff || !statusAction) return;

      try {
        const payload = {
          staff_id: selectedStaff.user_id,
          user_id: selectedStaff.user_id,
          isActive: statusAction === "activate",
          hotel_id: localStorage.getItem("hotel-id"),
          branch_id: localStorage.getItem("branch-id"),
        };

        const response = await server_post_json(toggle_staff_status, payload);

        if (response?.data?.success) {
          showToast(
            statusAction === "activate"
              ? "Staff activated successfully!"
              : "Staff deactivated successfully!",
            "success",
          );
          setIsStatusModalOpen(false);
          setSelectedStaff(null);
          setStatusAction(null);
          fetchStaff();
        } else {
          showToast(response?.data?.message || "Status update failed", "error");
        }
      } catch (error) {
        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);
        setFormErrors((prev) => ({
          ...prev,
          ...getApiFieldErrors(error, Object.keys(formData)),
        }));

        logClientError("Dashboard operation failed", error);
        showToast(
          getApiErrorMessage(
            error,
            "Unable to complete this request. Please try again.",
          ),
          "error",
        );
      }
    });
  };

  // ─── Delete ─────────────────────────────────────────────────────────────────

  const handleDelete = async () => {
    return runAction("handleDelete", async () => {
      if (!selectedStaff) return;
      if (!selectedStaff.isActive) {
        showToast("Staff is already inactive", "info");
        return;
      }

      try {
        const payload = {
          staff_id: selectedStaff.user_id,
          user_id: selectedStaff.user_id,
          isActive: false,
          hotel_id: localStorage.getItem("hotel-id"),
          branch_id: localStorage.getItem("branch-id"),
        };

        const response = await server_post_json(toggle_staff_status, payload);

        if (response?.data?.success) {
          showToast("Staff deactivated successfully!", "success");
          setIsDeleteModalOpen(false);
          setSelectedStaff(null);
          fetchStaff();
        } else {
          showToast(response?.data?.message || "Operation failed", "error");
        }
      } catch (error) {
        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);
        setFormErrors((prev) => ({
          ...prev,
          ...getApiFieldErrors(error, Object.keys(formData)),
        }));

        logClientError("Dashboard operation failed", error);
        showToast(
          getApiErrorMessage(
            error,
            "Unable to complete this request. Please try again.",
          ),
          "error",
        );
      }
    });
  };

  // ─── UI Helpers ─────────────────────────────────────────────────────────────

  const getStatusColor = (isActive: boolean) => {
    return isActive
      ? "bg-emerald-500/10 text-emerald-600 border-emerald-200"
      : "bg-red-500/10 text-red-600 border-red-200";
  };

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case "HOTEL_ADMIN":
        return "bg-purple-500/10 text-purple-600 border-purple-200";
      case "STAFF":
        return "bg-blue-500/10 text-blue-600 border-blue-200";
      default:
        return "bg-gray-500/10 text-gray-600 border-gray-200";
    }
  };

  const getDesignationBadgeColor = (designation: string) => {
    const colors: Record<string, string> = {
      MANAGER: "bg-purple-500/10 text-purple-600 border-purple-200",
      RECEPTIONIST: "bg-blue-500/10 text-blue-600 border-blue-200",
      HOUSEKEEPING: "bg-green-500/10 text-green-600 border-green-200",
      MAINTENANCE: "bg-yellow-500/10 text-yellow-600 border-yellow-200",
      SECURITY: "bg-red-500/10 text-red-600 border-red-200",
      ACCOUNTANT: "bg-indigo-500/10 text-indigo-600 border-indigo-200",
      KITCHEN_STAFF: "bg-orange-500/10 text-orange-600 border-orange-200",
      WAITER: "bg-pink-500/10 text-pink-600 border-pink-200",
      BELLBOY: "bg-cyan-500/10 text-cyan-600 border-cyan-200",
      CONCIERGE: "bg-teal-500/10 text-teal-600 border-teal-200",
      OTHER: "bg-gray-500/10 text-gray-600 border-gray-200",
      STAFF: "bg-gray-500/10 text-gray-600 border-gray-200",
    };
    return colors[designation] || colors.STAFF;
  };

  const getDesignationIcon = (designation = "STAFF") => {
    const found = DESIGNATIONS.find((d) => d.value === designation);
    return found?.icon || Users;
  };

  // ─── Statistics ────────────────────────────────────────────────────────────

  const totalStaff = staffList.length;
  const activeStaff = staffList.filter((s) => s.isActive).length;
  const inactiveStaff = staffList.filter((s) => !s.isActive).length;
  const adminCount = staffList.filter((s) => s.role === "HOTEL_ADMIN").length;
  const staffCount = staffList.filter((s) => s.role === "STAFF").length;

  // ─── Loading ───────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="mx-auto">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-48 mb-6"></div>
          <div className="flex flex-col sm:flex-row justify-between gap-4 mb-6">
            <div className="h-10 bg-gray-200 rounded w-full sm:w-64"></div>
            <div className="h-10 bg-gray-200 rounded w-32"></div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-20 bg-gray-200 rounded-lg"></div>
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="bg-card rounded-xl shadow-sm p-4">
                <div className="h-32 bg-gray-200 rounded-lg mb-4"></div>
                <div className="h-4 bg-gray-200 rounded w-3/4 mb-2"></div>
                <div className="h-4 bg-gray-200 rounded w-1/2"></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ─── No Permission ────────────────────────────────────────────────────────

  if (!canViewStaff) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <LockIcon className="h-16 w-16 text-muted-foreground/30" />
        <h2 className="mt-4 text-2xl font-semibold text-foreground">
          Access Denied
        </h2>
        <p className="text-sm text-muted-foreground">
          You don't have permission to view staff
        </p>
      </div>
    );
  }

  // ─── Render ──────────────────────────────────────────────────────────────

  return (
    <div className="mx-auto">
      <ApiErrorAlert error={actionError} />

      {/* Toast Notification */}
      {toast.show && (
        <div
          className={`fixed top-4 right-4 z-50 p-4 rounded-lg shadow-lg flex items-center gap-3 min-w-[300px] ${
            toast.type === "success"
              ? "bg-green-50 border border-green-200"
              : toast.type === "error"
                ? "bg-red-50 border border-red-200"
                : "bg-blue-50 border border-blue-200"
          }`}
        >
          <div
            className={`p-1 rounded-full ${
              toast.type === "success"
                ? "bg-green-100"
                : toast.type === "error"
                  ? "bg-red-100"
                  : "bg-blue-100"
            }`}
          >
            {toast.type === "success" ? (
              <Check className="w-5 h-5 text-green-600" />
            ) : toast.type === "error" ? (
              <AlertCircle className="w-5 h-5 text-red-600" />
            ) : (
              <AlertCircle className="w-5 h-5 text-blue-600" />
            )}
          </div>
          <span className="text-sm font-medium text-foreground flex-1">
            {toast.message}
          </span>
          <button
            onClick={() =>
              setToast({ show: false, message: "", type: "success" })
            }
          >
            <X className="w-4 h-4 text-gray-400 hover:text-gray-600" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            Staff Management
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage hotel staff, their designations and permissions
          </p>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <button
            onClick={() => fetchStaff(true)}
            disabled={refreshing}
            className="px-3 py-2 text-gray-600 hover:text-foreground bg-card border border-border rounded-lg hover:bg-gray-50 transition-all disabled:opacity-50 flex items-center gap-2 text-sm"
          >
            <RefreshCw
              className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          {/* 🔥 Only show Add Staff button if user has permission */}
          {(canCreateStaff || canManageStaff) && (
            <button
              onClick={openCreateModal}
              className="px-4 py-2 rounded-lg transition-all flex items-center gap-2 shadow-sm text-sm font-medium whitespace-nowrap bg-primary hover:bg-primary/90 text-primary-foreground hover:shadow-md"
            >
              <Plus className="w-4 h-4" />
              <span>Add Staff</span>
            </button>
          )}
        </div>
      </div>

      {/* Statistics Cards - Permission Based */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
        <RestrictedSection permission="view_staff">
          <div className="bg-card rounded-xl shadow-sm border border-border p-4 hover:shadow-md transition-all">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total Staff</p>
                <p className="text-2xl font-bold text-foreground">
                  {totalStaff}
                </p>
              </div>
              <div className="p-3 bg-primary/10 rounded-lg">
                <Users className="w-6 h-6 text-primary" />
              </div>
            </div>
          </div>
        </RestrictedSection>

        <RestrictedSection permission="view_staff">
          <div className="bg-card rounded-xl shadow-sm border border-border p-4 hover:shadow-md transition-all">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Active</p>
                <p className="text-2xl font-bold text-green-600">
                  {activeStaff}
                </p>
              </div>
              <div className="p-3 bg-green-500/10 rounded-lg">
                <Check className="w-6 h-6 text-green-600" />
              </div>
            </div>
          </div>
        </RestrictedSection>

        <RestrictedSection permission="view_staff">
          <div className="bg-card rounded-xl shadow-sm border border-border p-4 hover:shadow-md transition-all">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Admins</p>
                <p className="text-2xl font-bold text-purple-600">
                  {adminCount}
                </p>
              </div>
              <div className="p-3 bg-purple-500/10 rounded-lg">
                <Shield className="w-6 h-6 text-purple-600" />
              </div>
            </div>
          </div>
        </RestrictedSection>

        <RestrictedSection permission="view_staff">
          <div className="bg-card rounded-xl shadow-sm border border-border p-4 hover:shadow-md transition-all">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Staff</p>
                <p className="text-2xl font-bold text-blue-600">{staffCount}</p>
              </div>
              <div className="p-3 bg-blue-500/10 rounded-lg">
                <User className="w-6 h-6 text-blue-600" />
              </div>
            </div>
          </div>
        </RestrictedSection>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search staff by name, email, mobile, designation..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-10 py-2.5 border border-border rounded-lg bg-card focus:outline-none focus:ring-2 focus:ring-primary"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm("")}
              className="absolute right-3 top-1/2 -translate-y-1/2"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="min-w-[160px] px-3 py-2.5 border border-border rounded-lg bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="ALL">All Roles</option>
          <option value="HOTEL_ADMIN">Admin</option>
          <option value="STAFF">Staff</option>
        </select>

        <select
          value={designationFilter}
          onChange={(e) => setDesignationFilter(e.target.value)}
          className="min-w-[160px] px-3 py-2.5 border border-border rounded-lg bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="ALL">All Designations</option>
          {DESIGNATIONS.map((des) => (
            <option key={des.value} value={des.value}>
              {des.label}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="min-w-[160px] px-3 py-2.5 border border-border rounded-lg bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="ALL">All Status</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </select>
      </div>

      {/* Staff Grid - Nested/Expandable Cards */}
      {filteredStaff.length === 0 ? (
        <div className="text-center py-12 bg-card rounded-xl shadow-sm">
          <Users className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-600">No staff found</h3>
          <p className="text-gray-400 text-sm mt-1">
            {searchTerm
              ? "Try adjusting your search"
              : "Add your first staff member to get started"}
          </p>
          {!searchTerm && (canCreateStaff || canManageStaff) && (
            <button
              onClick={openCreateModal}
              className="mt-4 px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg text-sm"
            >
              Add Staff
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredStaff.map((staff) => {
            const isHotelAdmin = staff.role === "HOTEL_ADMIN";
            const isExpanded = expandedStaffId === staff.user_id;
            const isActive = staff.isActive;
            const DesignationIcon = getDesignationIcon(staff.designation);

            return (
              <div
                key={staff.user_id}
                className={`bg-card rounded-xl shadow-sm border border-border hover:shadow-md transition-all duration-200 overflow-hidden group ${
                  isHotelAdmin ? "opacity-50" : ""
                }`}
              >
                {/* ─── HEADER ─────────────────────────────────────────────── */}
                <div
                  className="p-4 cursor-pointer hover:bg-primary/5 transition-colors"
                  onClick={() => toggleExpand(staff.user_id)}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className="relative shrink-0">
                        <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center">
                          <User className="w-6 h-6 text-primary" />
                        </div>
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white ${
                            isActive ? "bg-green-500" : "bg-red-500"
                          }`}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-foreground truncate">
                          {staff.name}
                        </p>
                        <p className="text-sm text-muted-foreground truncate flex items-center gap-1">
                          <Building2 className="w-3 h-3" />
                          {staff.branchName || "No Branch"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${getStatusColor(isActive)}`}
                      >
                        {isActive ? "Active" : "Inactive"}
                      </span>
                      <button className="p-1 hover:bg-gray-100 rounded-lg transition-all">
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4 text-muted-foreground" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-muted-foreground" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Quick Info - Always visible */}
                  <div className="flex flex-wrap items-center gap-2 mt-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${getRoleBadgeColor(staff.role)}`}
                    >
                      {staff.role === "HOTEL_ADMIN" ? "Admin" : "Staff"}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${getDesignationBadgeColor(staff.designation)}`}
                    >
                      <DesignationIcon className="w-3 h-3 inline mr-1" />
                      {staff.designation?.replace(/_/g, " ") || "Staff"}
                    </span>
                    {["HOTEL_HEAD", "HOTEL_ADMIN", "SUPER_ADMIN"].includes(
                      currentUserRole,
                    ) && (
                      <span className="text-xs text-muted-foreground">
                        Monthly Salary: ₹
                        {Number(staff.monthlySalary || 0).toLocaleString(
                          "en-IN",
                        )}
                      </span>
                    )}
                    {staff.permissions && staff.permissions.length > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] bg-gray-100 text-gray-600 border border-gray-200">
                        <ListChecks className="w-3 h-3 inline mr-1" />
                        {staff.permissions.length} permissions
                      </span>
                    )}
                  </div>
                </div>

                {/* ─── EXPANDED CONTENT ────────────────────────────────────── */}
                {isExpanded && (
                  <div className="border-t border-border p-4 bg-gray-50/50 space-y-4">
                    {/* Contact Details */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="flex items-center gap-2 text-sm bg-white rounded-lg p-2 border border-border">
                        <Mail className="w-4 h-4 text-muted-foreground" />
                        <span className="truncate">{staff.email}</span>
                        <button
                          onClick={() =>
                            handleCopy(staff.email, `email-${staff.user_id}`)
                          }
                          className="ml-auto hover:text-blue-600"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {copiedField === `email-${staff.user_id}` && (
                          <span className="text-green-600 text-[10px]">
                            Copied
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-sm bg-white rounded-lg p-2 border border-border">
                        <Phone className="w-4 h-4 text-muted-foreground" />
                        <span>{staff.mobile}</span>
                      </div>
                    </div>

                    {/* Permissions - Show with lines connecting to parent */}
                    {staff.permissions && staff.permissions.length > 0 && (
                      <div>
                        <p className="text-xs font-medium text-muted-foreground mb-2 flex items-center gap-2">
                          <span className="w-4 h-px bg-gray-300"></span>
                          Permissions
                          <span className="flex-1 h-px bg-gray-300"></span>
                        </p>
                        <div className="flex flex-wrap gap-1 pl-4 border-l-2 border-gray-200">
                          {staff.permissions.map((perm) => (
                            <span
                              key={perm}
                              className="text-[10px] bg-white px-2 py-1 rounded-full border border-border text-gray-600"
                            >
                              {perm.replace(/_/g, " ")}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Metadata */}
                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground pt-2 border-t border-border">
                      {staff.branchName && (
                        <span className="flex items-center gap-1">
                          <Building2 className="w-3 h-3" />
                          {staff.branchName}
                        </span>
                      )}
                      {staff.hotelName && (
                        <span className="flex items-center gap-1">
                          <Building2 className="w-3 h-3" />
                          {staff.hotelName}
                        </span>
                      )}
                      {staff.createdAt && (
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {new Date(staff.createdAt).toLocaleDateString()}
                        </span>
                      )}
                    </div>

                    {/* ─── ACTION BUTTONS ──────────────────────────────────── */}
                    <div className="flex gap-2 pt-2 border-t border-border">
                      <button
                        onClick={() => openViewModal(staff)}
                        className={`flex-1 px-3 py-1.5 text-sm rounded-lg transition-all flex items-center justify-center gap-1 ${
                          isHotelAdmin
                            ? "text-gray-400 cursor-not-allowed bg-gray-50"
                            : "text-gray-600 hover:text-foreground hover:bg-gray-100"
                        }`}
                        disabled={isHotelAdmin}
                      >
                        <Eye className="w-4 h-4" />
                        View
                      </button>

                      {/* 🔥 Edit - Only if user has permission */}
                      {(canEditStaff || canManageStaff) && (
                        <button
                          onClick={() => openEditModal(staff)}
                          className={`flex-1 px-3 py-1.5 text-sm rounded-lg transition-all flex items-center justify-center gap-1 ${
                            isHotelAdmin
                              ? "text-gray-400 cursor-not-allowed bg-gray-50"
                              : "text-primary hover:text-primary hover:bg-primary/10"
                          }`}
                          disabled={isHotelAdmin}
                        >
                          <Edit className="w-4 h-4" />
                          Edit
                        </button>
                      )}

                      {/* 🔥 Status - Only if user has manage permission */}
                      {canManageStaff && (
                        <button
                          onClick={() => {
                            openStatusModal(
                              staff,
                              staff.isActive ? "deactivate" : "activate",
                            );
                          }}
                          className={`flex-1 px-3 py-1.5 text-sm rounded-lg transition-all flex items-center justify-center gap-1 ${
                            isHotelAdmin
                              ? "text-gray-400 cursor-not-allowed bg-gray-50"
                              : staff.isActive
                                ? "text-yellow-600 hover:text-yellow-700 hover:bg-yellow-50"
                                : "text-green-600 hover:text-green-700 hover:bg-green-50"
                          }`}
                          disabled={isHotelAdmin}
                        >
                          {staff.isActive ? (
                            <Lock className="w-4 h-4" />
                          ) : (
                            <Unlock className="w-4 h-4" />
                          )}
                          {staff.isActive ? "Deactivate" : "Activate"}
                        </button>
                      )}
                    </div>

                    {/* Admin Hint */}
                    {isHotelAdmin && (
                      <div className="px-3 py-1.5 bg-gray-50 rounded-lg border border-gray-200">
                        <p className="text-[10px] text-muted-foreground text-center flex items-center justify-center gap-1">
                          <Shield className="w-3 h-3" />
                          Admin role - Actions are disabled
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ─── Create/Edit/View Modal ────────────────────────────────────────── */}

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col">
            <ApiErrorAlert error={actionError} />

            <div className="flex-shrink-0 bg-card border-b border-border px-6 py-4 flex justify-between items-center rounded-t-xl">
              <h2 className="text-xl font-bold text-foreground">
                {modalMode === "create" && "Add New Staff"}
                {modalMode === "edit" && "Edit Staff"}
                {modalMode === "view" && "Staff Details"}
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 hover:bg-gray-100 rounded-lg transition-all"
              >
                <X className="w-5 h-5 text-muted-foreground" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4">
              {modalMode === "view" && selectedStaff ? (
                <div className="space-y-6">
                  <div className="flex items-center gap-4">
                    <div className="h-20 w-20 rounded-full bg-primary/10 flex items-center justify-center">
                      <User className="w-10 h-10 text-primary" />
                    </div>
                    <div>
                      <h3 className="text-xl font-bold text-foreground">
                        {selectedStaff.name}
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        {selectedStaff.email}
                      </p>
                      <div className="flex gap-2 mt-1 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-medium ${getRoleBadgeColor(selectedStaff.role)}`}
                        >
                          {selectedStaff.role === "HOTEL_ADMIN"
                            ? "Admin"
                            : "Staff"}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-medium ${getDesignationBadgeColor(selectedStaff.designation)}`}
                        >
                          {selectedStaff.designation?.replace(/_/g, " ") ||
                            "Staff"}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-medium ${getStatusColor(selectedStaff.isActive)}`}
                        >
                          {selectedStaff.isActive ? "Active" : "Inactive"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm text-muted-foreground">
                        Mobile
                      </label>
                      <p className="font-medium text-foreground">
                        {selectedStaff.mobile}
                      </p>
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">
                        Designation
                      </label>
                      <p className="font-medium text-foreground">
                        {selectedStaff.designation?.replace(/_/g, " ") ||
                          "Staff"}
                      </p>
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">
                        Branch
                      </label>
                      <p className="font-medium text-foreground">
                        {selectedStaff.branchName || "N/A"}
                      </p>
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">
                        Hotel
                      </label>
                      <p className="font-medium text-foreground">
                        {selectedStaff.hotelName || "N/A"}
                      </p>
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">
                        Joined
                      </label>
                      <p className="font-medium text-foreground">
                        {selectedStaff.joiningDate
                          ? new Date(
                              `${selectedStaff.joiningDate}T12:00:00+05:30`,
                            ).toLocaleDateString()
                          : "N/A"}
                      </p>
                    </div>
                  </div>

                  {["HOTEL_HEAD", "HOTEL_ADMIN", "SUPER_ADMIN"].includes(
                    currentUserRole,
                  ) && (
                    <StaffActivityPage
                      reportOnly
                      staffId={selectedStaff.user_id}
                    />
                  )}
                  {selectedStaff.permissions &&
                    selectedStaff.permissions.length > 0 && (
                      <div className="border-t border-border pt-4">
                        <h4 className="font-semibold text-foreground mb-3">
                          Permissions
                        </h4>
                        <div className="flex flex-wrap gap-2">
                          {selectedStaff.permissions.map((perm) => {
                            const group = PERMISSION_GROUPS.find((g) =>
                              g.permissions.some((p) => p.value === perm),
                            );
                            const Icon = group?.icon || ListChecks;
                            return (
                              <span
                                key={perm}
                                className="px-3 py-1 bg-gray-100 rounded-full text-sm text-gray-700 flex items-center gap-1.5"
                              >
                                <Icon className="w-3.5 h-3.5" />
                                {perm.replace(/_/g, " ")}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    )}
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-6">
                  <ApiErrorAlert error={actionError} />

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block text-sm font-medium">
                      Monthly salary (₹)
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={formData.monthlySalary}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            monthlySalary: Number(e.target.value),
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2"
                      />
                      {formErrors.monthlySalary && (
                        <span className="text-red-500">
                          {formErrors.monthlySalary}
                        </span>
                      )}
                    </label>
                    <label className="block text-sm font-medium">
                      Joining date
                      <input
                        type="date"
                        value={formData.joiningDate}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            joiningDate: e.target.value,
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2"
                      />
                    </label>
                  </div>
                  {modalMode === "edit" &&
                    Number(formData.monthlySalary) !==
                      (selectedStaff?.monthlySalary || 0) && (
                      <div className="grid gap-4 sm:grid-cols-2">
                        <label className="grid gap-2 text-sm">
                          Effective From
                          <input
                            className="rounded-lg border p-2"
                            type="date"
                            required
                            value={salaryEffectiveFrom}
                            onChange={(event) =>
                              setSalaryEffectiveFrom(event.target.value)
                            }
                          />
                        </label>
                        <label className="grid gap-2 text-sm">
                          Salary Revision Reason
                          <input
                            className="rounded-lg border p-2"
                            required
                            maxLength={200}
                            value={salaryReason}
                            onChange={(event) =>
                              setSalaryReason(event.target.value)
                            }
                          />
                        </label>
                        <label className="grid gap-2 text-sm">
                          Optional Notes
                          <input
                            className="rounded-lg border p-2"
                            maxLength={2000}
                            value={salaryNotes}
                            onChange={(event) =>
                              setSalaryNotes(event.target.value)
                            }
                          />
                        </label>
                      </div>
                    )}
                  {/* Basic Details */}
                  <div>
                    <h3 className="font-semibold text-foreground mb-3">
                      Basic Details
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Full Name *
                        </label>
                        <input
                          type="text"
                          name="name"
                          value={formData.name}
                          onChange={handleInputChange}
                          className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary ${
                            formErrors.name ? "border-red-500" : "border-border"
                          }`}
                          placeholder="Enter full name"
                        />
                        {formErrors.name && (
                          <p className="text-xs text-red-500 mt-1">
                            {formErrors.name}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Email *
                        </label>
                        <input
                          type="email"
                          name="email"
                          value={formData.email}
                          onChange={handleInputChange}
                          className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary ${
                            formErrors.email
                              ? "border-red-500"
                              : "border-border"
                          }`}
                          placeholder="Enter email"
                        />
                        {formErrors.email && (
                          <p className="text-xs text-red-500 mt-1">
                            {formErrors.email}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Mobile *
                        </label>
                        <input
                          type="tel"
                          name="mobile"
                          value={formData.mobile}
                          onChange={handleInputChange}
                          className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary ${
                            formErrors.mobile
                              ? "border-red-500"
                              : "border-border"
                          }`}
                          placeholder="Enter mobile number"
                        />
                        {formErrors.mobile && (
                          <p className="text-xs text-red-500 mt-1">
                            {formErrors.mobile}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Password {modalMode === "create" && "*"}
                        </label>
                        <div className="relative">
                          <input
                            type={showPassword ? "text" : "password"}
                            name="password"
                            value={formData.password}
                            onChange={handleInputChange}
                            className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary pr-10 ${
                              formErrors.password
                                ? "border-red-500"
                                : "border-border"
                            }`}
                            placeholder={
                              modalMode === "create"
                                ? "Set password"
                                : "Leave blank to keep current"
                            }
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                          >
                            {showPassword ? (
                              <Eye className="w-5 h-5" />
                            ) : (
                              <Eye className="w-5 h-5" />
                            )}
                          </button>
                        </div>
                        {formErrors.password && (
                          <p className="text-xs text-red-500 mt-1">
                            {formErrors.password}
                          </p>
                        )}
                        {modalMode === "edit" && (
                          <p className="text-xs text-muted-foreground mt-1">
                            Leave blank to keep current password
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Designation *
                        </label>
                        <select
                          name="designation"
                          value={formData.designation}
                          onChange={handleInputChange}
                          className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary ${
                            formErrors.designation
                              ? "border-red-500"
                              : "border-border"
                          } bg-card`}
                        >
                          {DESIGNATIONS.map((des) => (
                            <option key={des.value} value={des.value}>
                              {des.label}
                            </option>
                          ))}
                        </select>
                        {formErrors.designation && (
                          <p className="text-xs text-red-500 mt-1">
                            {formErrors.designation}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Role
                        </label>
                        <div className="px-3 py-2 border border-border rounded-lg bg-gray-50 text-gray-700">
                          Staff
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          Staff members have limited access based on permissions
                        </p>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Status
                        </label>
                        <select
                          value={formData.isActive ? "active" : "inactive"}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              isActive: e.target.value === "active",
                            }))
                          }
                          className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary bg-card"
                        >
                          <option value="active">Active</option>
                          <option value="inactive">Inactive</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* ─── PERMISSIONS SECTION ────────────────────────────────────── */}
                  <div className="border-t border-border pt-4">
                    <h4 className="font-semibold text-foreground mb-3 flex items-center gap-2">
                      <ListChecks className="w-4 h-4 text-primary" />
                      Permissions
                      <span className="text-xs font-normal text-muted-foreground ml-2">
                        ({formData.permissions.length} selected)
                      </span>
                    </h4>

                    <SelectAllPermissions
                      available={PERMISSION_GROUPS.flatMap((group) =>
                        group.permissions.map((permission) => permission.value),
                      )}
                      selected={formData.permissions}
                      disabled={
                        submitting ||
                        (modalMode === "create"
                          ? !canCreateStaff
                          : !canEditStaff)
                      }
                      onChange={(permissions) =>
                        setFormData((previous) => ({
                          ...previous,
                          permissions,
                        }))
                      }
                    />
                    {/* ─── Permission Groups ────────────────────────────────────── */}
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
                              <div
                                className={`w-2 h-2 rounded-full ${dotColor}`}
                              ></div>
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
                                const isChecked = formData.permissions.includes(
                                  perm.value,
                                );
                                return (
                                  <label
                                    key={perm.value}
                                    className={`flex items-center gap-1.5 text-xs py-1 px-1.5 rounded transition-colors cursor-pointer ${
                                      isChecked
                                        ? "bg-white/60"
                                        : "hover:bg-white/30"
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() =>
                                        handlePermissionToggle(perm.value)
                                      }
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
                      Select permissions for this staff member
                    </p>
                  </div>
                </form>
              )}
            </div>

            {(modalMode === "create" || modalMode === "edit") && (
              <div className="flex-shrink-0 bg-card border-t border-border px-6 py-4 flex flex-col sm:flex-row gap-3 rounded-b-xl">
                <button
                  type="submit"
                  onClick={handleSubmit}
                  disabled={submitting || isActionPending("handleSubmit")}
                  className={`flex-1 px-4 py-2 rounded-lg transition-all font-medium text-white ${
                    submitting
                      ? "bg-primary/60 cursor-not-allowed"
                      : "bg-primary hover:bg-primary/90"
                  }`}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                      {modalMode === "edit" ? "Updating..." : "Creating..."}
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4 inline mr-2" />
                      {modalMode === "edit" ? "Update Staff" : "Create Staff"}
                    </>
                  )}
                </button>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-all"
                >
                  Cancel
                </button>
              </div>
            )}

            {modalMode === "view" && (
              <div className="flex-shrink-0 bg-card border-t border-border px-6 py-4 rounded-b-xl">
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="w-full px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-all"
                >
                  Close
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── Status Change Confirmation ───────────────────────────────────── */}

      {isStatusModalOpen && selectedStaff && statusAction && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card rounded-xl shadow-2xl w-full max-w-md">
            <ApiErrorAlert error={actionError} />

            <div className="p-6">
              <div
                className={`flex items-center justify-center w-12 h-12 rounded-full mx-auto mb-4 ${
                  statusAction === "activate" ? "bg-green-100" : "bg-yellow-100"
                }`}
              >
                {statusAction === "activate" ? (
                  <Unlock className="w-6 h-6 text-green-600" />
                ) : (
                  <Lock className="w-6 h-6 text-yellow-600" />
                )}
              </div>
              <h3 className="text-lg font-bold text-foreground text-center mb-2">
                {statusAction === "activate"
                  ? "Activate Staff"
                  : "Deactivate Staff"}
              </h3>
              <p className="text-gray-600 text-center mb-6">
                {statusAction === "activate"
                  ? `Are you sure you want to activate "${selectedStaff.name}"?`
                  : `Are you sure you want to deactivate "${selectedStaff.name}"?`}
              </p>
              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  onClick={handleStatusChange}
                  className={`flex-1 px-4 py-2 rounded-lg transition-all font-medium ${
                    statusAction === "activate"
                      ? "bg-green-600 hover:bg-green-700 text-white"
                      : "bg-yellow-600 hover:bg-yellow-700 text-white"
                  }`}
                  disabled={isActionPending("handleStatusChange")}
                  aria-busy={isActionPending("handleStatusChange")}
                >
                  {statusAction === "activate" ? "Activate" : "Deactivate"}
                </button>
                <button
                  onClick={() => {
                    setIsStatusModalOpen(false);
                    setSelectedStaff(null);
                    setStatusAction(null);
                  }}
                  className="flex-1 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-all"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── Delete Confirmation ───────────────────────────────────────────── */}

      {isDeleteModalOpen && selectedStaff && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card rounded-xl shadow-2xl w-full max-w-md">
            <ApiErrorAlert error={actionError} />

            <div className="p-6">
              <div className="flex items-center justify-center w-12 h-12 bg-red-100 rounded-full mx-auto mb-4">
                <Trash2 className="w-6 h-6 text-red-600" />
              </div>
              <h3 className="text-lg font-bold text-foreground text-center mb-2">
                Deactivate Staff
              </h3>
              <p className="text-gray-600 text-center mb-6">
                Are you sure you want to deactivate "{selectedStaff.name}"?
              </p>
              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  onClick={handleDelete}
                  className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-all font-medium"
                  disabled={isActionPending("handleDelete")}
                  aria-busy={isActionPending("handleDelete")}
                >
                  Deactivate
                </button>
                <button
                  onClick={() => {
                    setIsDeleteModalOpen(false);
                    setSelectedStaff(null);
                  }}
                  className="flex-1 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-all"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
