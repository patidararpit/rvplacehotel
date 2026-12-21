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
import {
  create_update_addon,
  delete_addon,
  get_addon_list,
  server_post_json,
} from "@/services/Serviceconnection";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Edit,
  Eye,
  Lock,
  Package,
  Plus,
  RefreshCw,
  Search,
  Tag,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

export const Route = createFileRoute("/app/addons/")({
  component: RouteComponent,
});

// ─── Types ──────────────────────────────────────────────────────────────────

interface Addon {
  addon_id: string;
  addonName: string;
  price: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  hotel_id?: string;
  branch_id?: string;
  created_by?: string;
}

interface ToastState {
  show: boolean;
  message: string;
  type: "success" | "error" | "warning";
}

interface AddonFormData {
  addon_id?: string;
  addonName: string;
  price: string;
  isActive: boolean;
}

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

function hasPermission(permission: string): boolean {
  const role = getUserRole();
  const permissions = getUserPermissions();
  if (role === "HOTEL_HEAD" || role === "HOTEL_ADMIN") return true;
  return permissions.includes(permission);
}

// ─── Main Component ──────────────────────────────────────────────────────────

function RouteComponent() {
  const scheduleTimeout = useSafeTimeout();
  const showToast = useCallback(
    (message: string, type: "success" | "error" | "warning" = "success") => {
      setToast({ show: true, message, type });
      scheduleTimeout(
        () => setToast({ show: false, message: "", type: "success" }),
        4000,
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

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [addons, setAddons] = useState<Addon[]>([]);

  const [searchTerm, setSearchTerm] = useState<string>("");
  const [selectedAddon, setSelectedAddon] = useState<Addon | null>(null);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState<boolean>(false);
  const [modalMode, setModalMode] = useState<"create" | "edit" | "view">(
    "create",
  );
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [toast, setToast] = useState<ToastState>({
    show: false,
    message: "",
    type: "success",
  });
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [expandedAddonId, setExpandedAddonId] = useState<string | null>(null);

  // ─── Form State ────────────────────────────────────────────────────────────

  const [formData, setFormData] = useState<AddonFormData>({
    addonName: "",
    price: "",
    isActive: true,
  });

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // ─── Permissions ──────────────────────────────────────────────────────────

  const canViewAddons = hasPermission("view_addons");
  const manage = ["HOTEL_HEAD", "HOTEL_ADMIN"].includes(getUserRole());
  const canCreateAddons = manage;
  const canEditAddons = manage;
  const canDeleteAddons = manage;

  // ─── Fetch Addons ──────────────────────────────────────────────────────

  const fetchAddons = useCallback(
    async (isRefresh: boolean = false, background = false) => {
      const request = startRequest("fetchAddons");
      clearActionError();

      if (!canViewAddons) {
        setLoading(false);
        return;
      }

      try {
        if (isRefresh && !background) setRefreshing(true);
        else if (!background) setLoading(true);

        const branchId = localStorage.getItem("branch-id");
        const payload: Record<string, unknown> = { includeInactive: true };
        if (branchId) payload.branch_id = branchId;

        const response = await server_post_json(get_addon_list, payload, {
          signal: request.signal,
          cache: isRefresh ? "reload" : "default",
        });
        if (!request.isCurrent()) return;

        if (response?.data?.success) {
          const addonData = asArray(response.data.data?.addons);
          setAddons(addonData);
        } else {
          showToast("Failed to fetch addons", "error");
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
      canViewAddons,
      reportActionError,
      startRequest,
      showToast,
      clearActionError,
    ],
  );
  useReadCacheRefresh(() => {
    fetchAddons(false, true);
  });

  useEffect(() => {
    fetchAddons();
  }, [fetchAddons]);

  // ─── Filters ──────────────────────────────────────────────────────────────

  const filteredAddons = useMemo(() => {
    let filtered = addons;

    if (searchTerm) {
      const search = searchTerm.toLowerCase();
      filtered = filtered.filter(
        (addon) =>
          addon.addonName?.toLowerCase().includes(search) ||
          addon.price?.toString().includes(search),
      );
    }

    if (statusFilter !== "ALL") {
      filtered = filtered.filter((addon) =>
        statusFilter === "ACTIVE" ? addon.isActive : !addon.isActive,
      );
    }

    return filtered;
  }, [searchTerm, statusFilter, addons]);

  // ─── Modal Handlers ──────────────────────────────────────────────────────

  const openCreateModal = () => {
    if (!canCreateAddons) {
      showToast("You do not have permission to create addons", "error");
      return;
    }
    setModalMode("create");
    setFormData({
      addonName: "",
      price: "",
      isActive: true,
    });
    setFormErrors({});
    setSelectedAddon(null);
    clearActionError();
    setIsModalOpen(true);
  };

  const openEditModal = (addon: Addon) => {
    if (!canEditAddons) {
      showToast("You do not have permission to edit addons", "error");
      return;
    }
    setModalMode("edit");
    setSelectedAddon(addon);
    setFormData({
      addon_id: addon.addon_id,
      addonName: addon.addonName || "",
      price: addon.price?.toString() || "",
      isActive: addon.isActive !== undefined ? addon.isActive : true,
    });
    setFormErrors({});
    clearActionError();
    setIsModalOpen(true);
  };

  const openViewModal = (addon: Addon) => {
    if (!canViewAddons) {
      showToast("You do not have permission to view addons", "error");
      return;
    }
    setModalMode("view");
    setSelectedAddon(addon);
    clearActionError();
    setIsModalOpen(true);
  };

  const openDeleteModal = (addon: Addon) => {
    if (!canDeleteAddons) {
      showToast("You do not have permission to delete addons", "error");
      return;
    }
    setSelectedAddon(addon);
    clearActionError();
    setIsDeleteModalOpen(true);
  };

  // ─── Form Handlers ──────────────────────────────────────────────────────

  const handleInputChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >,
  ) => {
    const { name, value, type } = e.target;
    const checked = (e.target as HTMLInputElement).checked;

    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));

    if (formErrors[name]) {
      setFormErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};

    if (!formData.addonName.trim()) errors.addonName = "Addon name is required";
    if (!formData.price) errors.price = "Price is required";
    if (
      formData.price &&
      (!Number.isFinite(Number(formData.price)) || Number(formData.price) < 0)
    )
      errors.price = "Price cannot be negative";

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // ─── Submit Addon ─────────────────────────────────────────────────────

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    return runAction("handleSubmit", async () => {
      e.preventDefault();

      if (!validateForm()) return;

      setIsSubmitting(true);

      try {
        const branchId = localStorage.getItem("branch-id");
        const payload: Record<string, unknown> = {
          addonName: formData.addonName.trim(),
          price: parseFloat(formData.price),
          isActive: formData.isActive,
        };

        if (branchId) payload.branch_id = branchId;
        if (modalMode === "edit" && formData.addon_id) {
          payload.addon_id = formData.addon_id;
        }

        const response = await server_post_json(create_update_addon, payload);

        if (response?.data?.success) {
          showToast(
            modalMode === "edit"
              ? "Addon updated successfully!"
              : "Addon created successfully!",
            "success",
          );
          setIsModalOpen(false);
          await fetchAddons();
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
        showToast(
          getApiErrorMessage(
            error,
            "Unable to complete this request. Please try again.",
          ),
          "error",
        );
      } finally {
        setIsSubmitting(false);
      }
    });
  };

  // ─── Delete Addon ─────────────────────────────────────────────────────

  const handleDelete = async () => {
    return runAction("handleDelete", async () => {
      if (!selectedAddon) return;

      setIsSubmitting(true);

      try {
        const payload = {
          addon_id: selectedAddon.addon_id,
        };

        const response = await server_post_json(delete_addon, payload);

        if (response?.data?.success) {
          showToast("Addon deleted successfully!", "success");
          setIsDeleteModalOpen(false);
          await fetchAddons();
        } else {
          showToast(
            response?.data?.message || "Failed to delete addon",
            "error",
          );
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
      } finally {
        setIsSubmitting(false);
      }
    });
  };

  // ─── UI Helpers ──────────────────────────────────────────────────────────

  const formatDate = (dateString: string) => {
    if (!dateString) return "-";
    return new Date(dateString).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const formatDateTime = (dateString: string) => {
    if (!dateString) return "-";
    return new Date(dateString).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const formatCurrency = (amount: number) => {
    return `₹${amount?.toFixed(2) || "0.00"}`;
  };

  const toggleExpand = (addonId: string) => {
    setExpandedAddonId(expandedAddonId === addonId ? null : addonId);
  };

  // ─── Statistics ──────────────────────────────────────────────────────────

  const totalAddons = addons.length;
  const activeAddons = addons.filter((a) => a.isActive).length;
  const inactiveAddons = addons.filter((a) => !a.isActive).length;
  const totalPrice = addons.reduce((sum, a) => sum + (a.price || 0), 0);

  // ─── No Permission ──────────────────────────────────────────────────────

  if (!canViewAddons) {
    return (
      <div className="mx-auto">
        <div className="text-center py-12 bg-card rounded-xl shadow-sm">
          <Lock className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-600">Access Denied</h3>
          <p className="text-gray-400 text-sm mt-1">
            You don't have permission to view addons
          </p>
        </div>
      </div>
    );
  }

  // ─── Loading ─────────────────────────────────────────────────────────────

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
          <div className="bg-card rounded-xl shadow-sm border border-border overflow-hidden">
            <div className="p-4">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-12 bg-gray-200 rounded mb-2"></div>
              ))}
            </div>
          </div>
        </div>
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
          className={`fixed top-4 right-4 z-50 p-4 rounded-lg shadow-lg flex items-center gap-3 min-w-[300px] max-w-[500px] ${
            toast.type === "success"
              ? "bg-green-50 border border-green-200"
              : toast.type === "warning"
                ? "bg-yellow-50 border border-yellow-200"
                : "bg-red-50 border border-red-200"
          }`}
        >
          <div
            className={`p-1 rounded-full ${
              toast.type === "success"
                ? "bg-green-100"
                : toast.type === "warning"
                  ? "bg-yellow-100"
                  : "bg-red-100"
            }`}
          >
            {toast.type === "success" ? (
              <Check className="w-5 h-5 text-green-600" />
            ) : toast.type === "warning" ? (
              <AlertTriangle className="w-5 h-5 text-yellow-600" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-600" />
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
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Package className="w-6 h-6 text-primary" />
            Addon Management
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage hotel addons and extra services
          </p>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <button
            onClick={() => fetchAddons(true)}
            disabled={refreshing}
            className="px-3 py-2 text-gray-600 hover:text-foreground bg-card border border-border rounded-lg hover:bg-gray-50 transition-all disabled:opacity-50 flex items-center gap-2 text-sm"
          >
            <RefreshCw
              className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          {canCreateAddons && (
            <button
              onClick={openCreateModal}
              className="px-4 py-2 rounded-lg transition-all flex items-center gap-2 shadow-sm text-sm font-medium whitespace-nowrap bg-primary hover:bg-primary/90 text-primary-foreground hover:shadow-md"
            >
              <Plus className="w-4 h-4" />
              <span>Add Addon</span>
            </button>
          )}
        </div>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 md:gap-4 mb-6">
        <div className="bg-card rounded-xl shadow-sm border border-border p-3 md:p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs md:text-sm text-muted-foreground">
                Total Addons
              </p>
              <p className="text-xl md:text-2xl font-bold text-foreground">
                {totalAddons}
              </p>
            </div>
            <div className="p-2 md:p-3 bg-primary/10 rounded-lg">
              <Package className="w-5 h-5 md:w-6 md:h-6 text-primary" />
            </div>
          </div>
        </div>

        <div className="bg-card rounded-xl shadow-sm border border-border p-3 md:p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs md:text-sm text-muted-foreground">Active</p>
              <p className="text-xl md:text-2xl font-bold text-green-600">
                {activeAddons}
              </p>
            </div>
            <div className="p-2 md:p-3 bg-green-500/10 rounded-lg">
              <Check className="w-5 h-5 md:w-6 md:h-6 text-green-600" />
            </div>
          </div>
        </div>

        <div className="bg-card rounded-xl shadow-sm border border-border p-3 md:p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs md:text-sm text-muted-foreground">
                Inactive
              </p>
              <p className="text-xl md:text-2xl font-bold text-gray-600">
                {inactiveAddons}
              </p>
            </div>
            <div className="p-2 md:p-3 bg-gray-500/10 rounded-lg">
              <X className="w-5 h-5 md:w-6 md:h-6 text-gray-600" />
            </div>
          </div>
        </div>

        <div className="bg-card rounded-xl shadow-sm border border-border p-3 md:p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs md:text-sm text-muted-foreground">
                Total Value
              </p>
              <p className="text-xl md:text-2xl font-bold text-primary">
                {formatCurrency(totalPrice)}
              </p>
            </div>
            <div className="p-2 md:p-3 bg-blue-500/10 rounded-lg">
              <TrendingUp className="w-5 h-5 md:w-6 md:h-6 text-blue-600" />
            </div>
          </div>
        </div>
      </div>

      {/* Search and Filter */}
      <div className="flex flex-col md:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search addons by name..."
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
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="min-w-[160px] px-3 py-2.5 border border-border rounded-lg bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="ALL">All Status</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </select>
      </div>

      {/* Addons Grid */}
      {filteredAddons.length === 0 ? (
        <div className="text-center py-12 bg-card rounded-xl shadow-sm">
          <Package className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-600">No addons found</h3>
          <p className="text-gray-400 text-sm mt-1">
            {searchTerm
              ? "Try adjusting your search"
              : "Add your first addon to get started"}
          </p>
          {!searchTerm && canCreateAddons && (
            <button
              onClick={openCreateModal}
              className="mt-4 px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg text-sm"
            >
              Add Addon
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredAddons.map((addon) => {
            const isExpanded = expandedAddonId === addon.addon_id;

            return (
              <div
                key={addon.addon_id}
                className={`bg-card rounded-xl shadow-sm border transition-all duration-200 overflow-hidden ${
                  addon.isActive
                    ? "border-border hover:shadow-md"
                    : "border-gray-200 bg-gray-50/50 hover:shadow-sm"
                }`}
              >
                <div className="p-4 border-b border-border">
                  <div className="flex justify-between items-start">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-foreground truncate">
                        {addon.addonName}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {formatCurrency(addon.price)}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${
                        addon.isActive
                          ? "bg-green-500/10 text-green-600"
                          : "bg-gray-500/10 text-gray-600"
                      }`}
                    >
                      {addon.isActive ? (
                        <>
                          <Check className="w-3 h-3" />
                          Active
                        </>
                      ) : (
                        <>
                          <X className="w-3 h-3" />
                          Inactive
                        </>
                      )}
                    </span>
                  </div>
                </div>

                <div className="p-4 space-y-2">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Tag className="w-4 h-4" />
                    <span>ID: {addon.addon_id?.slice(0, 8)}...</span>
                  </div>

                  <button
                    onClick={() => toggleExpand(addon.addon_id)}
                    className="w-full text-xs text-muted-foreground hover:text-foreground flex items-center justify-center gap-1 py-1"
                  >
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                    {isExpanded ? "Hide Details" : "Show Details"}
                  </button>

                  {isExpanded && (
                    <div className="mt-2 pt-2 border-t border-border space-y-1 text-sm">
                      <p>
                        <span className="text-muted-foreground">Created:</span>{" "}
                        {formatDateTime(addon.createdAt)}
                      </p>
                      <p>
                        <span className="text-muted-foreground">Updated:</span>{" "}
                        {formatDateTime(addon.updatedAt)}
                      </p>
                      <p>
                        <span className="text-muted-foreground">Price:</span>{" "}
                        <span className="font-medium text-primary">
                          {formatCurrency(addon.price)}
                        </span>
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex gap-1 p-3 pt-0 border-t border-border">
                  <button
                    onClick={() => openViewModal(addon)}
                    className="flex-1 px-2 py-1.5 text-sm text-gray-600 hover:text-foreground hover:bg-gray-50 rounded-lg transition-all flex items-center justify-center gap-1"
                  >
                    <Eye className="w-4 h-4" /> View
                  </button>

                  {canEditAddons && (
                    <button
                      onClick={() => openEditModal(addon)}
                      className="flex-1 px-2 py-1.5 text-sm text-primary hover:text-primary hover:bg-primary/10 rounded-lg transition-all flex items-center justify-center gap-1"
                    >
                      <Edit className="w-4 h-4" /> Edit
                    </button>
                  )}

                  {canDeleteAddons && (
                    <button
                      onClick={() => openDeleteModal(addon)}
                      className="flex-1 px-2 py-1.5 text-sm text-red-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-all flex items-center justify-center gap-1"
                    >
                      <Trash2 className="w-4 h-4" /> Delete
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ─── CREATE / EDIT / VIEW ADDON MODAL ────────────────────────────── */}

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card rounded-xl shadow-2xl w-full max-w-md max-h-[90vh] flex flex-col">
            <ApiErrorAlert error={actionError} />

            {/* Header */}
            <div className="flex-shrink-0 bg-card border-b border-border px-6 py-4 flex justify-between items-center rounded-t-xl">
              <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
                {modalMode === "create" && (
                  <Plus className="w-5 h-5 text-primary" />
                )}
                {modalMode === "edit" && (
                  <Edit className="w-5 h-5 text-primary" />
                )}
                {modalMode === "view" && (
                  <Eye className="w-5 h-5 text-primary" />
                )}
                {modalMode === "create"
                  ? "Add Addon"
                  : modalMode === "edit"
                    ? "Edit Addon"
                    : "Addon Details"}
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 hover:bg-gray-100 rounded-lg transition-all"
              >
                <X className="w-5 h-5 text-muted-foreground" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4">
              {modalMode === "view" && selectedAddon ? (
                /* ==================== VIEW MODE ==================== */
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3">
                    <div>
                      <label className="text-sm text-muted-foreground">
                        Addon Name
                      </label>
                      <p className="font-medium text-foreground">
                        {selectedAddon.addonName}
                      </p>
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">
                        Price
                      </label>
                      <p className="font-medium text-primary text-lg">
                        {formatCurrency(selectedAddon.price)}
                      </p>
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">
                        Status
                      </label>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${
                          selectedAddon.isActive
                            ? "bg-green-500/10 text-green-600"
                            : "bg-gray-500/10 text-gray-600"
                        }`}
                      >
                        {selectedAddon.isActive ? (
                          <>
                            <Check className="w-3 h-3" />
                            Active
                          </>
                        ) : (
                          <>
                            <X className="w-3 h-3" />
                            Inactive
                          </>
                        )}
                      </span>
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">
                        Created At
                      </label>
                      <p className="text-sm text-muted-foreground">
                        {formatDateTime(selectedAddon.createdAt)}
                      </p>
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">
                        Updated At
                      </label>
                      <p className="text-sm text-muted-foreground">
                        {formatDateTime(selectedAddon.updatedAt)}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                /* ==================== CREATE / EDIT FORM ==================== */
                <form onSubmit={handleSubmit} className="space-y-4">
                  <ApiErrorAlert error={actionError} />

                  {/* Addon Name */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Addon Name *
                    </label>
                    <input
                      type="text"
                      name="addonName"
                      value={formData.addonName}
                      onChange={handleInputChange}
                      className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary ${
                        formErrors.addonName
                          ? "border-red-500"
                          : "border-border"
                      }`}
                      placeholder="Enter addon name"
                    />
                    {formErrors.addonName && (
                      <p className="text-xs text-red-500 mt-1">
                        {formErrors.addonName}
                      </p>
                    )}
                  </div>

                  {/* Price */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Price (₹) *
                    </label>
                    <input
                      type="number"
                      name="price"
                      value={formData.price}
                      onChange={handleInputChange}
                      step="0.01"
                      min="0"
                      className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary ${
                        formErrors.price ? "border-red-500" : "border-border"
                      }`}
                      placeholder="Enter price"
                    />
                    {formErrors.price && (
                      <p className="text-xs text-red-500 mt-1">
                        {formErrors.price}
                      </p>
                    )}
                  </div>

                  {/* Status */}
                  <div className="flex items-center gap-2 pt-2">
                    <input
                      type="checkbox"
                      name="isActive"
                      checked={formData.isActive}
                      onChange={handleInputChange}
                      className="w-4 h-4 rounded border-border text-primary focus:ring-primary"
                    />
                    <label className="text-sm text-gray-700">Active</label>
                  </div>
                </form>
              )}
            </div>

            {/* Footer Buttons */}
            {(modalMode === "create" || modalMode === "edit") && (
              <div className="flex-shrink-0 bg-card border-t border-border px-6 py-4 flex flex-col sm:flex-row gap-3 rounded-b-xl">
                <button
                  onClick={handleSubmit}
                  disabled={isSubmitting || isActionPending("handleSubmit")}
                  className="flex-1 px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg transition-all font-medium flex items-center justify-center gap-2 disabled:opacity-70"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      {modalMode === "edit" ? "Updating..." : "Creating..."}
                    </>
                  ) : modalMode === "edit" ? (
                    "Update Addon"
                  ) : (
                    "Create Addon"
                  )}
                </button>
                <button
                  onClick={() => setIsModalOpen(false)}
                  disabled={isSubmitting}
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

      {/* ─── DELETE CONFIRMATION MODAL ────────────────────────────────────── */}

      {isDeleteModalOpen && selectedAddon && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card rounded-xl shadow-2xl w-full max-w-md">
            <ApiErrorAlert error={actionError} />

            <div className="p-6">
              <div className="flex items-center justify-center w-12 h-12 bg-red-100 rounded-full mx-auto mb-4">
                <AlertTriangle className="w-6 h-6 text-red-600" />
              </div>
              <h3 className="text-lg font-bold text-foreground text-center mb-2">
                Delete Addon
              </h3>
              <p className="text-gray-600 text-center mb-2">
                Are you sure you want to delete this addon?
              </p>
              <div className="bg-gray-50 rounded-lg p-3 mb-4">
                <p className="text-sm text-center font-medium text-foreground">
                  {selectedAddon.addonName}
                </p>
                <p className="text-sm text-center text-muted-foreground">
                  {formatCurrency(selectedAddon.price)}
                </p>
                <p className="text-xs text-center text-muted-foreground">
                  {selectedAddon.isActive ? "Active" : "Inactive"}
                </p>
              </div>
              <p className="text-sm text-red-500 text-center mb-4">
                This action cannot be undone.
              </p>

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  onClick={handleDelete}
                  disabled={isSubmitting || isActionPending("handleDelete")}
                  className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-all font-medium flex items-center justify-center gap-2 disabled:opacity-70"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Deleting...
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4" />
                      Yes, Delete
                    </>
                  )}
                </button>
                <button
                  onClick={() => setIsDeleteModalOpen(false)}
                  disabled={isSubmitting}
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
