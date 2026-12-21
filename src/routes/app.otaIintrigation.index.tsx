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
  ota_integration_create_update,
  ota_integration_list,
  server_post_json,
} from "@/services/Serviceconnection";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle,
  Clock,
  Copy,
  Edit,
  Eye,
  Globe,
  Info,
  Loader2,
  Plug,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  Unlink,
  X,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

// ─── Types ──────────────────────────────────────────────────────────────────

interface OTAIntegration {
  id?: string;
  integration_id?: string;
  provider: string;
  provider_name?: string;
  status: "ACTIVE" | "INACTIVE" | "ERROR" | "PENDING";
  credentials?: {
    propertyId?: string;
    apiKey?: string;
    apiSecret?: string;
    webhookSecret?: string;
    webhookUrl?: string;
  };
  settings?: {
    environment: "PRODUCTION" | "SANDBOX";
    bookingSync: boolean;
    inventorySync: boolean;
    rateSync: boolean;
    availabilitySync: boolean;
    autoSync: boolean;
    syncInterval: number;
  };
  sync_status?: {
    lastSync?: string;
    status?: "SUCCESS" | "FAILED" | "RUNNING" | "IDLE";
    message?: string;
    bookingsSynced?: number;
    errors?: number;
  };
  connected_since?: string;
  last_sync?: string;
  error_message?: string;
  branch_id?: string;
  created_at?: string;
  updated_at?: string;
}

interface IntegrationFormData {
  integrationId?: string;
  provider: string;
  status: "ACTIVE" | "INACTIVE" | "ERROR" | "PENDING";
  credentials: {
    propertyId: string;
    apiKey: string;
    apiSecret: string;
    webhookSecret: string;
    webhookUrl: string;
  };
  settings: {
    environment: "PRODUCTION" | "SANDBOX";
    bookingSync: boolean;
    inventorySync: boolean;
    rateSync: boolean;
    availabilitySync: boolean;
    autoSync: boolean;
    syncInterval: number;
  };
  branch_id?: string;
}

interface ToastState {
  show: boolean;
  message: string;
  type: "success" | "error" | "warning" | "info";
}

// ─── Helper Functions ──────────────────────────────────────────────────────

const getProviderIcon = (provider: string): string => {
  const icons: Record<string, string> = {
    MAKEMYTRIP: "🏨",
    "BOOKING.COM": "🏠",
    AGODA: "🏢",
    EXPEDIA: "✈️",
    GOIBIBO: "🛏️",
  };
  return icons[provider] || "🌐";
};

const getProviderColor = (provider: string): string => {
  const colors: Record<string, string> = {
    MAKEMYTRIP: "bg-purple-500",
    "BOOKING.COM": "bg-blue-500",
    AGODA: "bg-orange-500",
    EXPEDIA: "bg-yellow-500",
    GOIBIBO: "bg-pink-500",
  };
  return colors[provider] || "bg-gray-500";
};

const getProviderDisplayName = (provider: string): string => {
  const names: Record<string, string> = {
    MAKEMYTRIP: "MakeMyTrip",
    "BOOKING.COM": "Booking.com",
    AGODA: "Agoda",
    EXPEDIA: "Expedia",
    GOIBIBO: "Goibibo",
  };
  return names[provider] || provider;
};

const getStatusBadge = (
  status?: string,
): { label: string; color: string; icon: React.ReactNode } => {
  switch (status) {
    case "ACTIVE":
      return {
        label: "Active",
        color: "bg-green-500/10 text-green-600 border-green-200",
        icon: <CheckCircle className="w-3 h-3" />,
      };
    case "INACTIVE":
      return {
        label: "Inactive",
        color: "bg-gray-500/10 text-gray-600 border-gray-200",
        icon: <XCircle className="w-3 h-3" />,
      };
    case "ERROR":
      return {
        label: "Error",
        color: "bg-red-500/10 text-red-600 border-red-200",
        icon: <AlertCircle className="w-3 h-3" />,
      };
    case "PENDING":
      return {
        label: "Pending",
        color: "bg-yellow-500/10 text-yellow-600 border-yellow-200",
        icon: <Clock className="w-3 h-3" />,
      };
    default:
      return {
        label: "Unknown",
        color: "bg-gray-500/10 text-gray-600 border-gray-200",
        icon: <AlertCircle className="w-3 h-3" />,
      };
  }
};

const formatDate = (dateString?: string): string => {
  if (!dateString) return "Never";
  try {
    return new Date(dateString).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "Invalid date";
  }
};

const formatSyncInterval = (minutes: number): string => {
  if (minutes < 60) return `${minutes} min`;
  if (minutes === 60) return "1 hour";
  if (minutes < 1440) return `${minutes / 60} hours`;
  return `${minutes / 1440} days`;
};

// ─── Route ──────────────────────────────────────────────────────────────────

export const Route = createFileRoute("/app/otaIintrigation/")({
  component: RouteComponent,
});

function RouteComponent() {
  const scheduleTimeout = useSafeTimeout();
  const showToast = useCallback(
    (
      message: string,
      type: "success" | "error" | "warning" | "info" = "success",
    ) => {
      setToast({ show: true, message, type });
      scheduleTimeout(
        () => {
          setToast({ show: false, message: "", type: "success" });
        },
        5000,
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

  const [integrations, setIntegrations] = useState<OTAIntegration[]>([]);

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [selectedIntegration, setSelectedIntegration] =
    useState<OTAIntegration | null>(null);
  const [isFormDialogOpen, setIsFormDialogOpen] = useState<boolean>(false);
  const [isDetailsDialogOpen, setIsDetailsDialogOpen] =
    useState<boolean>(false);
  const [isDisconnectDialogOpen, setIsDisconnectDialogOpen] =
    useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isDisconnecting, setIsDisconnecting] = useState<boolean>(false);
  const [formMode, setFormMode] = useState<"create" | "edit">("create");

  const [formData, setFormData] = useState<IntegrationFormData>({
    provider: "",
    status: "PENDING",
    credentials: {
      propertyId: "",
      apiKey: "",
      apiSecret: "",
      webhookSecret: "",
      webhookUrl: "",
    },
    settings: {
      environment: "SANDBOX",
      bookingSync: true,
      inventorySync: true,
      rateSync: false,
      availabilitySync: true,
      autoSync: true,
      syncInterval: 30,
    },
    branch_id: localStorage.getItem("branch-id") || "",
  });

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<ToastState>({
    show: false,
    message: "",
    type: "success",
  });

  // ─── Toast ──────────────────────────────────────────────────────────────────

  // ─── Fetch Integrations ────────────────────────────────────────────────────

  const fetchIntegrations = useCallback(
    async (isRefresh: boolean = false, background = false) => {
      const request = startRequest("fetchIntegrations");
      clearActionError();

      try {
        if (isRefresh && !background) setRefreshing(true);
        else if (!background) setLoading(true);

        const branchId = localStorage.getItem("branch-id");
        const payload: Record<string, unknown> = {};
        if (branchId) {
          payload.branch_id = branchId;
        }

        const response = await server_post_json(ota_integration_list, payload, {
          signal: request.signal,
          cache: isRefresh ? "reload" : "default",
        });
        if (!request.isCurrent()) return;

        if (response?.data?.success) {
          const integrationData = asArray(response.data.data?.integrations);
          setIntegrations(integrationData);
        } else {
          showToast(
            response?.data?.message || "Failed to fetch integrations",
            "error",
          );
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
    [reportActionError, startRequest, showToast, clearActionError],
  );
  useReadCacheRefresh(() => {
    fetchIntegrations(false, true);
  });

  // ─── Effects ──────────────────────────────────────────────────────────────

  useEffect(() => {
    fetchIntegrations();
  }, [fetchIntegrations]);

  const filteredIntegrations = useMemo(() => {
    let filtered = integrations;

    if (searchTerm) {
      const search = searchTerm.toLowerCase();
      filtered = filtered.filter(
        (i) =>
          getProviderDisplayName(i.provider).toLowerCase().includes(search) ||
          i.provider.toLowerCase().includes(search) ||
          i.credentials?.propertyId?.toLowerCase().includes(search),
      );
    }

    if (statusFilter !== "ALL") {
      filtered = filtered.filter((i) => i.status === statusFilter);
    }

    return filtered;
  }, [searchTerm, statusFilter, integrations]);

  const handleSaveIntegration = async () => {
    return runAction("handleSaveIntegration", async () => {
      // Validate form
      const errors: Record<string, string> = {};
      if (!formData.provider) errors.provider = "Provider is required";
      if (!formData.credentials.propertyId)
        errors.propertyId = "Property ID is required";
      if (!formData.credentials.apiKey) errors.apiKey = "API Key is required";
      if (!formData.credentials.apiSecret)
        errors.apiSecret = "API Secret is required";
      if (!formData.credentials.webhookSecret)
        errors.webhookSecret = "Webhook Secret is required";

      if (Object.keys(errors).length > 0) {
        setFormErrors(errors);
        return;
      }

      setIsSaving(true);

      try {
        const branchId = localStorage.getItem("branch-id");
        const payload: Record<string, unknown> = {
          provider: formData.provider,
          status: formData.status,
          credentials: {
            propertyId: formData.credentials.propertyId,
            apiKey: formData.credentials.apiKey,
            apiSecret: formData.credentials.apiSecret,
            webhookSecret: formData.credentials.webhookSecret,
            webhookUrl:
              formData.credentials.webhookUrl ||
              `https://api.hotel.com/webhooks/${formData.provider.toLowerCase()}`,
          },
          settings: {
            environment: formData.settings.environment,
            bookingSync: formData.settings.bookingSync,
            inventorySync: formData.settings.inventorySync,
            rateSync: formData.settings.rateSync,
            availabilitySync: formData.settings.availabilitySync,
            autoSync: formData.settings.autoSync,
            syncInterval: formData.settings.syncInterval,
          },
          branch_id: branchId || "",
        };

        // If editing, add integration_id
        if (formData.integrationId) {
          payload.integration_id = formData.integrationId;
        }

        const response = await server_post_json(
          ota_integration_create_update,
          payload,
        );

        if (response?.data?.success) {
          showToast(
            formMode === "edit"
              ? `✅ ${getProviderDisplayName(formData.provider)} updated successfully!`
              : `✅ ${getProviderDisplayName(formData.provider)} connected successfully!`,
            "success",
          );
          setIsFormDialogOpen(false);
          resetForm();
          await fetchIntegrations(true);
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
      } finally {
        setIsSaving(false);
      }
    });
  };

  // ─── Disconnect Integration ──────────────────────────────────────────────

  const handleDisconnectIntegration = async () => {
    return runAction("handleDisconnectIntegration", async () => {
      if (!selectedIntegration) return;

      setIsDisconnecting(true);

      try {
        const branchId = localStorage.getItem("branch-id");
        const payload: Record<string, unknown> = {
          integration_id:
            selectedIntegration.id || selectedIntegration.integration_id,
          status: "INACTIVE",
          branch_id: branchId || "",
        };

        const response = await server_post_json(
          ota_integration_create_update,
          payload,
        );

        if (response?.data?.success) {
          showToast(
            `✅ ${getProviderDisplayName(selectedIntegration.provider)} disconnected successfully`,
            "success",
          );
          setIsDisconnectDialogOpen(false);
          setSelectedIntegration(null);
          await fetchIntegrations(true);
        } else {
          showToast(response?.data?.message || "Disconnection failed", "error");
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
        setIsDisconnecting(false);
      }
    });
  };

  // ─── Form Handlers ──────────────────────────────────────────────────────

  const resetForm = () => {
    setFormData({
      provider: "",
      status: "PENDING",
      credentials: {
        propertyId: "",
        apiKey: "",
        apiSecret: "",
        webhookSecret: "",
        webhookUrl: "",
      },
      settings: {
        environment: "SANDBOX",
        bookingSync: true,
        inventorySync: true,
        rateSync: false,
        availabilitySync: true,
        autoSync: true,
        syncInterval: 30,
      },
      branch_id: localStorage.getItem("branch-id") || "",
    });
    setFormErrors({});
  };

  const handleFormInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    const { name, value, type } = e.target;

    if (type === "checkbox") {
      const checked = (e.target as HTMLInputElement).checked;

      // Handle nested settings
      if (name.startsWith("settings.")) {
        const setting = name.split(".")[1];
        setFormData((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            [setting]: checked,
          },
        }));
      } else {
        setFormData((prev) => ({
          ...prev,
          [name]: checked,
        }));
      }
    } else {
      // Handle nested credentials
      if (name.startsWith("credentials.")) {
        const cred = name.split(".")[1];
        setFormData((prev) => ({
          ...prev,
          credentials: {
            ...prev.credentials,
            [cred]: value,
          },
        }));
      } else if (name.startsWith("settings.")) {
        const setting = name.split(".")[1];
        setFormData((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            [setting]: value,
          },
        }));
      } else {
        setFormData((prev) => ({
          ...prev,
          [name]: value,
        }));
      }
    }

    if (formErrors[name]) {
      setFormErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  const openCreateDialog = () => {
    setFormMode("create");
    resetForm();
    clearActionError();
    setIsFormDialogOpen(true);
  };

  const openEditDialog = (integration: OTAIntegration) => {
    setFormMode("edit");
    setFormData({
      integrationId: integration.id || integration.integration_id,
      provider: integration.provider,
      status: integration.status || "PENDING",
      credentials: {
        propertyId: integration.credentials?.propertyId || "",
        apiKey: integration.credentials?.apiKey || "",
        apiSecret: integration.credentials?.apiSecret || "",
        webhookSecret: integration.credentials?.webhookSecret || "",
        webhookUrl: integration.credentials?.webhookUrl || "",
      },
      settings: {
        environment: integration.settings?.environment || "SANDBOX",
        bookingSync: integration.settings?.bookingSync || false,
        inventorySync: integration.settings?.inventorySync || false,
        rateSync: integration.settings?.rateSync || false,
        availabilitySync: integration.settings?.availabilitySync || false,
        autoSync: integration.settings?.autoSync || false,
        syncInterval: integration.settings?.syncInterval || 30,
      },
      branch_id: localStorage.getItem("branch-id") || "",
    });
    setFormErrors({});
    clearActionError();
    setIsFormDialogOpen(true);
  };

  const openDetailsDialog = (integration: OTAIntegration) => {
    setSelectedIntegration(integration);
    clearActionError();
    setIsDetailsDialogOpen(true);
  };

  const openDisconnectDialog = (integration: OTAIntegration) => {
    setSelectedIntegration(integration);
    clearActionError();
    setIsDisconnectDialogOpen(true);
  };

  // ─── Render Loading State ───────────────────────────────────────────────

  if (loading) {
    return (
      <div className="mx-auto">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-48 mb-2"></div>
          <div className="h-4 bg-gray-200 rounded w-96 mb-6"></div>
          <div className="flex gap-4 mb-6">
            <div className="h-10 bg-gray-200 rounded w-64"></div>
            <div className="h-10 bg-gray-200 rounded w-48"></div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="bg-card rounded-xl border border-border p-6"
              >
                <div className="h-12 w-12 bg-gray-200 rounded-lg mb-4"></div>
                <div className="h-6 bg-gray-200 rounded w-32 mb-2"></div>
                <div className="h-4 bg-gray-200 rounded w-24 mb-4"></div>
                <div className="space-y-2">
                  <div className="h-4 bg-gray-200 rounded w-full"></div>
                  <div className="h-4 bg-gray-200 rounded w-3/4"></div>
                </div>
                <div className="mt-4 flex gap-2">
                  <div className="h-8 bg-gray-200 rounded w-20"></div>
                  <div className="h-8 bg-gray-200 rounded w-20"></div>
                </div>
              </div>
            ))}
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
                : toast.type === "info"
                  ? "bg-blue-50 border border-blue-200"
                  : "bg-red-50 border border-red-200"
          }`}
        >
          <div
            className={`p-1 rounded-full ${
              toast.type === "success"
                ? "bg-green-100"
                : toast.type === "warning"
                  ? "bg-yellow-100"
                  : toast.type === "info"
                    ? "bg-blue-100"
                    : "bg-red-100"
            }`}
          >
            {toast.type === "success" && (
              <CheckCircle className="w-5 h-5 text-green-600" />
            )}
            {toast.type === "warning" && (
              <AlertTriangle className="w-5 h-5 text-yellow-600" />
            )}
            {toast.type === "info" && (
              <Info className="w-5 h-5 text-blue-600" />
            )}
            {toast.type === "error" && (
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
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Globe className="w-7 h-7 text-primary" />
            OTA Integrations
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Connect your hotel with supported Online Travel Agencies to
            automatically synchronize bookings, inventory, rates, and
            availability.
          </p>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <button
            onClick={() => fetchIntegrations(true)}
            disabled={refreshing}
            className="px-3 py-2 text-gray-600 hover:text-foreground bg-card border border-border rounded-lg hover:bg-gray-50 transition-all disabled:opacity-50 flex items-center gap-2 text-sm"
          >
            <RefreshCw
              className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            onClick={openCreateDialog}
            className="px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg transition-all flex items-center gap-2 text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            New Integration
          </button>
        </div>
      </div>

      {/* Search and Filter */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search integrations by provider or property ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-10 py-2.5 border border-border rounded-lg bg-card focus:outline-none focus:ring-2 focus:ring-primary"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm("")}
              className="absolute right-3 top-1/2 -translate-y-1/2"
            >
              <X className="w-4 h-4 text-muted-foreground hover:text-foreground" />
            </button>
          )}
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="min-w-[180px] px-3 py-2.5 border border-border rounded-lg bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="ALL">All Status</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
          <option value="ERROR">Error</option>
          <option value="PENDING">Pending</option>
        </select>
      </div>

      {/* Integration Cards */}
      {filteredIntegrations.length === 0 ? (
        <div className="text-center py-12 bg-card rounded-xl shadow-sm border border-border">
          <Globe className="w-16 h-16 text-muted-foreground/30 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-foreground">
            No integrations found
          </h3>
          <p className="text-muted-foreground text-sm mt-1">
            {searchTerm
              ? "Try adjusting your search"
              : "Connect your first OTA provider to get started"}
          </p>
          {!searchTerm && (
            <button
              onClick={openCreateDialog}
              className="mt-4 px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg text-sm font-medium transition-colors"
            >
              <Plus className="w-4 h-4 inline mr-2" />
              New Integration
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredIntegrations.map((integration) => {
            const statusInfo = getStatusBadge(integration.status);
            const isActive = integration.status === "ACTIVE";

            return (
              <div
                key={integration.id || integration.integration_id}
                className="bg-card rounded-xl border border-border shadow-sm hover:shadow-md transition-shadow overflow-hidden"
              >
                <div className="p-6">
                  {/* Header */}
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-12 h-12 rounded-lg flex items-center justify-center text-2xl ${getProviderColor(
                          integration.provider,
                        )} bg-opacity-10`}
                      >
                        {getProviderIcon(integration.provider)}
                      </div>
                      <div>
                        <h3 className="font-semibold text-foreground">
                          {getProviderDisplayName(integration.provider)}
                        </h3>
                        <div className="flex items-center gap-1.5 mt-1">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${statusInfo.color}`}
                          >
                            {statusInfo.icon}
                            {statusInfo.label}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      {isActive && (
                        <button
                          onClick={() => openEditDialog(integration)}
                          className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-gray-100 rounded-lg transition-colors"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        onClick={() => openDetailsDialog(integration)}
                        className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-gray-100 rounded-lg transition-colors"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Details */}
                  <div className="space-y-2 text-sm">
                    {isActive && (
                      <>
                        {integration.connected_since && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">
                              Connected Since
                            </span>
                            <span className="font-medium">
                              {formatDate(integration.connected_since)}
                            </span>
                          </div>
                        )}
                        {integration.last_sync && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">
                              Last Sync
                            </span>
                            <span className="font-medium">
                              {formatDate(integration.last_sync)}
                            </span>
                          </div>
                        )}
                        {integration.sync_status && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">
                              Sync Status
                            </span>
                            <span
                              className={`font-medium ${
                                integration.sync_status.status === "SUCCESS"
                                  ? "text-green-600"
                                  : integration.sync_status.status === "FAILED"
                                    ? "text-red-600"
                                    : integration.sync_status.status ===
                                        "RUNNING"
                                      ? "text-yellow-600"
                                      : "text-gray-600"
                              }`}
                            >
                              {integration.sync_status.status || "IDLE"}
                            </span>
                          </div>
                        )}
                      </>
                    )}
                    {integration.credentials?.propertyId && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">
                          Property ID
                        </span>
                        <span className="font-medium text-sm">
                          {integration.credentials.propertyId}
                        </span>
                      </div>
                    )}
                    {integration.settings && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">
                          Environment
                        </span>
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${
                            integration.settings.environment === "PRODUCTION"
                              ? "bg-green-500/10 text-green-600"
                              : "bg-yellow-500/10 text-yellow-600"
                          }`}
                        >
                          {integration.settings.environment}
                        </span>
                      </div>
                    )}
                    {!isActive && integration.status !== "PENDING" && (
                      <p className="text-muted-foreground text-sm">
                        {integration.status === "ERROR"
                          ? integration.error_message ||
                            "Connection error occurred"
                          : "Not connected. Click Edit to set up integration."}
                      </p>
                    )}
                    {integration.settings?.autoSync && isActive && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Auto Sync</span>
                        <span className="font-medium text-green-600">
                          Every{" "}
                          {formatSyncInterval(
                            integration.settings.syncInterval,
                          )}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="mt-4 pt-4 border-t border-border flex flex-wrap gap-2">
                    {!isActive && integration.status !== "PENDING" && (
                      <button
                        onClick={() => openEditDialog(integration)}
                        className="flex-1 min-w-[80px] px-3 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-1.5"
                      >
                        <Plug className="w-4 h-4" />
                        Connect
                      </button>
                    )}
                    {isActive && (
                      <>
                        <button
                          onClick={() => openEditDialog(integration)}
                          className="flex-1 min-w-[80px] px-3 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-1.5"
                        >
                          <Settings className="w-4 h-4" />
                          Configure
                        </button>
                        <button
                          onClick={() => openDisconnectDialog(integration)}
                          className="flex-1 min-w-[80px] px-3 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-1.5"
                        >
                          <Unlink className="w-4 h-4" />
                          Disconnect
                        </button>
                      </>
                    )}
                    {integration.status === "ERROR" && (
                      <button
                        onClick={() => openEditDialog(integration)}
                        className="flex-1 min-w-[80px] px-3 py-2 bg-yellow-500 hover:bg-yellow-600 text-white rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-1.5"
                      >
                        <RefreshCw className="w-4 h-4" />
                        Reconnect
                      </button>
                    )}
                    {integration.status === "PENDING" && (
                      <button
                        onClick={() => openEditDialog(integration)}
                        className="flex-1 min-w-[80px] px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-1.5"
                      >
                        <Settings className="w-4 h-4" />
                        Configure
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ─── FORM DIALOG (Create/Edit) ────────────────────────────────────── */}

      {isFormDialogOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col">
            <ApiErrorAlert error={actionError} />

            <div className="flex-shrink-0 bg-card border-b border-border px-6 py-4 flex justify-between items-center rounded-t-xl">
              <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
                <Plug className="w-5 h-5 text-primary" />
                {formMode === "create"
                  ? "Connect OTA Provider"
                  : "Configure OTA Integration"}
              </h2>
              <button
                onClick={() => {
                  setIsFormDialogOpen(false);
                  resetForm();
                }}
                className="p-1 hover:bg-gray-100 rounded-lg transition-all"
              >
                <X className="w-5 h-5 text-muted-foreground" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4">
              <div className="space-y-4">
                {/* Provider Selection */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Provider *
                  </label>
                  <select
                    name="provider"
                    value={formData.provider}
                    onChange={handleFormInputChange}
                    disabled={formMode === "edit"}
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary ${
                      formErrors.provider ? "border-red-500" : "border-border"
                    } ${formMode === "edit" ? "bg-gray-50 cursor-not-allowed" : ""}`}
                  >
                    <option value="">Select Provider</option>
                    <option value="MAKEMYTRIP">MakeMyTrip</option>
                    <option value="BOOKING.COM">Booking.com</option>
                    <option value="AGODA">Agoda</option>
                    <option value="EXPEDIA">Expedia</option>
                    <option value="GOIBIBO">Goibibo</option>
                  </select>
                  {formErrors.provider && (
                    <p className="text-xs text-red-500 mt-1">
                      {formErrors.provider}
                    </p>
                  )}
                </div>

                {/* Property ID */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Property ID *
                  </label>
                  <input
                    type="text"
                    name="credentials.propertyId"
                    value={formData.credentials.propertyId}
                    onChange={handleFormInputChange}
                    placeholder="Enter property ID from provider"
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary ${
                      formErrors.propertyId ? "border-red-500" : "border-border"
                    }`}
                  />
                  {formErrors.propertyId && (
                    <p className="text-xs text-red-500 mt-1">
                      {formErrors.propertyId}
                    </p>
                  )}
                </div>

                {/* API Key */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    API Key *
                  </label>
                  <input
                    type="text"
                    name="credentials.apiKey"
                    value={formData.credentials.apiKey}
                    onChange={handleFormInputChange}
                    placeholder="Enter API key"
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary ${
                      formErrors.apiKey ? "border-red-500" : "border-border"
                    }`}
                  />
                  {formErrors.apiKey && (
                    <p className="text-xs text-red-500 mt-1">
                      {formErrors.apiKey}
                    </p>
                  )}
                </div>

                {/* API Secret */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    API Secret *
                  </label>
                  <input
                    type="password"
                    name="credentials.apiSecret"
                    value={formData.credentials.apiSecret}
                    onChange={handleFormInputChange}
                    placeholder="Enter API secret"
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary ${
                      formErrors.apiSecret ? "border-red-500" : "border-border"
                    }`}
                  />
                  {formErrors.apiSecret && (
                    <p className="text-xs text-red-500 mt-1">
                      {formErrors.apiSecret}
                    </p>
                  )}
                </div>

                {/* Webhook Secret */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Webhook Secret *
                  </label>
                  <input
                    type="password"
                    name="credentials.webhookSecret"
                    value={formData.credentials.webhookSecret}
                    onChange={handleFormInputChange}
                    placeholder="Enter webhook secret"
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary ${
                      formErrors.webhookSecret
                        ? "border-red-500"
                        : "border-border"
                    }`}
                  />
                  {formErrors.webhookSecret && (
                    <p className="text-xs text-red-500 mt-1">
                      {formErrors.webhookSecret}
                    </p>
                  )}
                </div>

                {/* Webhook URL (Read Only) */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Webhook URL
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      name="credentials.webhookUrl"
                      value={
                        formData.credentials.webhookUrl ||
                        `https://api.hotel.com/webhooks/${formData.provider.toLowerCase() || "provider"}`
                      }
                      onChange={handleFormInputChange}
                      readOnly
                      className="w-full px-3 py-2 border border-border rounded-lg bg-gray-50 text-muted-foreground"
                    />
                    <button
                      onClick={() => {
                        const url =
                          formData.credentials.webhookUrl ||
                          `https://api.hotel.com/webhooks/${formData.provider.toLowerCase() || "provider"}`;
                        navigator.clipboard.writeText(url);
                        showToast("Webhook URL copied to clipboard", "success");
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground transition-colors"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Add this URL to your provider's webhook configuration
                  </p>
                </div>

                {/* Environment */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Environment
                  </label>
                  <select
                    name="settings.environment"
                    value={formData.settings.environment}
                    onChange={handleFormInputChange}
                    className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="SANDBOX">Sandbox (Testing)</option>
                    <option value="PRODUCTION">Production</option>
                  </select>
                </div>

                {/* Features */}
                <div className="border-t border-border pt-4">
                  <label className="block text-sm font-medium text-gray-700 mb-3">
                    Enable Features
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        name="settings.bookingSync"
                        checked={formData.settings.bookingSync}
                        onChange={handleFormInputChange}
                        className="rounded border-border text-primary focus:ring-primary"
                      />
                      Booking Sync
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        name="settings.inventorySync"
                        checked={formData.settings.inventorySync}
                        onChange={handleFormInputChange}
                        className="rounded border-border text-primary focus:ring-primary"
                      />
                      Inventory Sync
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        name="settings.rateSync"
                        checked={formData.settings.rateSync}
                        onChange={handleFormInputChange}
                        className="rounded border-border text-primary focus:ring-primary"
                      />
                      Rate Sync
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        name="settings.availabilitySync"
                        checked={formData.settings.availabilitySync}
                        onChange={handleFormInputChange}
                        className="rounded border-border text-primary focus:ring-primary"
                      />
                      Availability Sync
                    </label>
                  </div>
                </div>

                {/* Auto Sync Settings */}
                <div className="border-t border-border pt-4">
                  <div className="flex items-center gap-3 mb-3">
                    <label className="flex items-center gap-2 text-sm font-medium">
                      <input
                        type="checkbox"
                        name="settings.autoSync"
                        checked={formData.settings.autoSync}
                        onChange={handleFormInputChange}
                        className="rounded border-border text-primary focus:ring-primary"
                      />
                      Auto Sync
                    </label>
                  </div>
                  {formData.settings.autoSync && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Sync Interval (minutes)
                      </label>
                      <select
                        name="settings.syncInterval"
                        value={formData.settings.syncInterval}
                        onChange={handleFormInputChange}
                        className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                      >
                        <option value={15}>15 minutes</option>
                        <option value={30}>30 minutes</option>
                        <option value={45}>45 minutes</option>
                        <option value={60}>1 hour</option>
                        <option value={120}>2 hours</option>
                        <option value={240}>4 hours</option>
                        <option value={720}>12 hours</option>
                        <option value={1440}>24 hours</option>
                      </select>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex-shrink-0 bg-card border-t border-border px-6 py-4 flex flex-col sm:flex-row gap-3 rounded-b-xl">
              <button
                onClick={handleSaveIntegration}
                disabled={isSaving || isActionPending("handleSaveIntegration")}
                className="flex-1 px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg transition-all font-medium flex items-center justify-center gap-2 disabled:opacity-70"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    {formMode === "create"
                      ? "Connect Provider"
                      : "Update Integration"}
                  </>
                )}
              </button>
              <button
                onClick={() => {
                  setIsFormDialogOpen(false);
                  resetForm();
                }}
                disabled={isSaving}
                className="flex-1 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-all"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── DETAILS DIALOG ────────────────────────────────────────────────── */}

      {isDetailsDialogOpen && selectedIntegration && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col">
            <ApiErrorAlert error={actionError} />

            <div className="flex-shrink-0 bg-card border-b border-border px-6 py-4 flex justify-between items-center rounded-t-xl">
              <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
                <Globe className="w-5 h-5 text-primary" />
                {getProviderDisplayName(selectedIntegration.provider)} - Details
              </h2>
              <button
                onClick={() => {
                  setIsDetailsDialogOpen(false);
                  setSelectedIntegration(null);
                }}
                className="p-1 hover:bg-gray-100 rounded-lg transition-all"
              >
                <X className="w-5 h-5 text-muted-foreground" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4">
              <div className="space-y-6">
                {/* Status */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm text-muted-foreground">
                      Status
                    </label>
                    <div className="mt-1">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border ${
                          getStatusBadge(selectedIntegration.status).color
                        }`}
                      >
                        {getStatusBadge(selectedIntegration.status).icon}
                        {getStatusBadge(selectedIntegration.status).label}
                      </span>
                    </div>
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">
                      Environment
                    </label>
                    <p className="font-medium mt-1">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${
                          selectedIntegration.settings?.environment ===
                          "PRODUCTION"
                            ? "bg-green-500/10 text-green-600"
                            : "bg-yellow-500/10 text-yellow-600"
                        }`}
                      >
                        {selectedIntegration.settings?.environment || "N/A"}
                      </span>
                    </p>
                  </div>
                  {selectedIntegration.connected_since && (
                    <div>
                      <label className="text-sm text-muted-foreground">
                        Connected Since
                      </label>
                      <p className="font-medium mt-1">
                        {formatDate(selectedIntegration.connected_since)}
                      </p>
                    </div>
                  )}
                  {selectedIntegration.last_sync && (
                    <div>
                      <label className="text-sm text-muted-foreground">
                        Last Sync
                      </label>
                      <p className="font-medium mt-1">
                        {formatDate(selectedIntegration.last_sync)}
                      </p>
                    </div>
                  )}
                </div>

                {/* Configuration */}
                <div className="border-t border-border pt-4">
                  <h4 className="font-semibold text-foreground mb-3">
                    Configuration
                  </h4>
                  <div className="grid grid-cols-2 gap-4">
                    {selectedIntegration.credentials?.propertyId && (
                      <div>
                        <label className="text-sm text-muted-foreground">
                          Property ID
                        </label>
                        <p className="font-medium">
                          {selectedIntegration.credentials.propertyId}
                        </p>
                      </div>
                    )}
                    {selectedIntegration.credentials?.webhookUrl && (
                      <div className="col-span-2">
                        <label className="text-sm text-muted-foreground">
                          Webhook URL
                        </label>
                        <p className="font-medium text-sm break-all">
                          {selectedIntegration.credentials.webhookUrl}
                        </p>
                      </div>
                    )}
                    <div>
                      <label className="text-sm text-muted-foreground">
                        Auto Sync
                      </label>
                      <p className="font-medium">
                        {selectedIntegration.settings?.autoSync
                          ? "Enabled"
                          : "Disabled"}
                        {selectedIntegration.settings?.autoSync &&
                          ` (Every ${formatSyncInterval(selectedIntegration.settings.syncInterval || 30)})`}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Features */}
                {selectedIntegration.settings && (
                  <div className="border-t border-border pt-4">
                    <h4 className="font-semibold text-foreground mb-3">
                      Enabled Features
                    </h4>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="flex items-center gap-2">
                        <CheckCircle
                          className={`w-4 h-4 ${
                            selectedIntegration.settings.bookingSync
                              ? "text-green-600"
                              : "text-gray-300"
                          }`}
                        />
                        <span className="text-sm">Booking Sync</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <CheckCircle
                          className={`w-4 h-4 ${
                            selectedIntegration.settings.inventorySync
                              ? "text-green-600"
                              : "text-gray-300"
                          }`}
                        />
                        <span className="text-sm">Inventory Sync</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <CheckCircle
                          className={`w-4 h-4 ${
                            selectedIntegration.settings.rateSync
                              ? "text-green-600"
                              : "text-gray-300"
                          }`}
                        />
                        <span className="text-sm">Rate Sync</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <CheckCircle
                          className={`w-4 h-4 ${
                            selectedIntegration.settings.availabilitySync
                              ? "text-green-600"
                              : "text-gray-300"
                          }`}
                        />
                        <span className="text-sm">Availability Sync</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Sync Status */}
                {selectedIntegration.sync_status && (
                  <div className="border-t border-border pt-4">
                    <h4 className="font-semibold text-foreground mb-3">
                      Sync Status
                    </h4>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-sm text-muted-foreground">
                          Status
                        </label>
                        <p
                          className={`font-medium ${
                            selectedIntegration.sync_status.status === "SUCCESS"
                              ? "text-green-600"
                              : selectedIntegration.sync_status.status ===
                                  "FAILED"
                                ? "text-red-600"
                                : selectedIntegration.sync_status.status ===
                                    "RUNNING"
                                  ? "text-yellow-600"
                                  : "text-gray-600"
                          }`}
                        >
                          {selectedIntegration.sync_status.status || "IDLE"}
                        </p>
                      </div>
                      {selectedIntegration.sync_status.bookingsSynced !==
                        undefined && (
                        <div>
                          <label className="text-sm text-muted-foreground">
                            Bookings Synced
                          </label>
                          <p className="font-medium">
                            {selectedIntegration.sync_status.bookingsSynced}
                          </p>
                        </div>
                      )}
                      {selectedIntegration.sync_status.errors !== undefined && (
                        <div>
                          <label className="text-sm text-muted-foreground">
                            Errors
                          </label>
                          <p className="font-medium text-red-600">
                            {selectedIntegration.sync_status.errors}
                          </p>
                        </div>
                      )}
                      {selectedIntegration.sync_status.message && (
                        <div className="col-span-2">
                          <label className="text-sm text-muted-foreground">
                            Message
                          </label>
                          <p className="font-medium text-sm">
                            {selectedIntegration.sync_status.message}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Error */}
                {selectedIntegration.error_message && (
                  <div className="border-t border-border pt-4">
                    <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
                      <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                      <div>
                        <h5 className="font-medium text-red-800">Error</h5>
                        <p className="text-sm text-red-700">
                          {selectedIntegration.error_message}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Metadata */}
                <div className="border-t border-border pt-4 text-xs text-muted-foreground">
                  <div className="flex justify-between">
                    <span>
                      Created: {formatDate(selectedIntegration.created_at)}
                    </span>
                    <span>
                      Updated: {formatDate(selectedIntegration.updated_at)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex-shrink-0 bg-card border-t border-border px-6 py-4 rounded-b-xl">
              <button
                onClick={() => {
                  setIsDetailsDialogOpen(false);
                  setSelectedIntegration(null);
                }}
                className="w-full px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-all"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── DISCONNECT DIALOG ────────────────────────────────────────────── */}

      {isDisconnectDialogOpen && selectedIntegration && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card rounded-xl shadow-2xl w-full max-w-md">
            <ApiErrorAlert error={actionError} />

            <div className="p-6">
              <div className="flex items-center justify-center w-12 h-12 bg-red-100 rounded-full mx-auto mb-4">
                <Unlink className="w-6 h-6 text-red-600" />
              </div>
              <h3 className="text-lg font-bold text-foreground text-center mb-2">
                Disconnect Provider
              </h3>
              <p className="text-gray-600 text-center mb-6">
                Are you sure you want to disconnect{" "}
                {getProviderDisplayName(selectedIntegration.provider)}?
                <br />
                <span className="text-sm text-muted-foreground">
                  This will stop all synchronization and deactivate the
                  integration.
                </span>
              </p>
              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  onClick={handleDisconnectIntegration}
                  disabled={
                    isDisconnecting ||
                    isActionPending("handleDisconnectIntegration")
                  }
                  className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-all font-medium disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isDisconnecting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Disconnecting...
                    </>
                  ) : (
                    <>
                      <Unlink className="w-4 h-4" />
                      Yes, Disconnect
                    </>
                  )}
                </button>
                <button
                  onClick={() => {
                    setIsDisconnectDialogOpen(false);
                    setSelectedIntegration(null);
                  }}
                  disabled={isDisconnecting}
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
