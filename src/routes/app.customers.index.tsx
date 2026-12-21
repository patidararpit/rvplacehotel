import { useReadCacheRefresh } from "@/hooks/useReadCacheRefresh";
import { ApiErrorAlert } from "@/components/ApiErrorAlert";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useLatestRequest } from "@/hooks/useLatestRequest";
import { useSafeTimeout } from "@/hooks/useSafeTimeout";
import {
  getApiErrorMessage,
  logClientError,
  normalizeApiError,
} from "@/lib/api-error";
import { asArray } from "@/lib/data";
import { customer_delete, customer_list, server_post_json } from "@/services/Serviceconnection";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  AlertCircle,
  AlertTriangle,
  Bed,
  Briefcase,
  Calendar,
  Check,
  Copy,
  Edit,
  Eye,
  Image,
  Lock,
  Mail,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  User,
  Users,
  Utensils,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
export const Route = createFileRoute("/app/customers/")({
  component: RouteComponent,
});
// ─── Types ──────────────────────────────────────────────────────────────────
interface Company {
  _id: string;
  name: string;
  gstin?: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  address?: string;
  billingCycle?: number | number[];
  status?: string;
}
interface Customer {
  _id: string;
  customer_id: string;
  totalBookings?: string | number;
  hasBookingHistory?: boolean;
  customerId?: string;
  name: string;
  mobile: string;
  email?: string;
  gender?: string;
  address?: string;
  state?: string;
  stateCode?: string;
  idProofType?: string;
  idProofNumber?: string;
  idProofImage?: string;
  notes?: string;
  hotelId?: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
  bookings?: Booking[];
  customerType?: "INDIVIDUAL" | "TIE_UP_CORPORATE" | "CORPORATE";
  companyId?: string;
  company?: Company | null;
  gstNumber?: string;
  companyLegalName?: string;
  companyTradeName?: string;
  gstVerificationStatus?: "NOT_PROVIDED" | "VERIFIED" | "FAILED";
}
interface Booking {
  _id: string;
  bookingStatus: string;
  bookingNumber: string;
  roomId?: string;
  roomNumber: string;
  roomType: string;
  checkInDate: string;
  checkOutDate: string;
  status?: string;
  totalAmount: number;
  paidAmount: number;
  paymentStatus: string;
  foodOrders?: FoodOrder[];
}
interface FoodOrder {
  _id: string;
  itemName: string;
  quantity: number;
  price: number;
  total: number;
  orderDate: string;
  status: string;
}
interface ToastState {
  show: boolean;
  message: string;
  type: "success" | "error" | "warning";
}
const customerTypeOptions: Array<"ALL" | "INDIVIDUAL" | "TIE_UP_CORPORATE"> = [
  "ALL",
  "INDIVIDUAL",
  "TIE_UP_CORPORATE",
];
// ─── Permissions ────────────────────────────────────────────────────────────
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
  if (role === "HOTEL_HEAD" || role === "HOTEL_ADMIN") return true;
  return getUserPermissions().includes(permission);
}
function RestrictedSection({
  permission,
  children,
}: {
  permission: string;
  children: React.ReactNode;
}) {
  const role = getUserRole();
  if (role === "HOTEL_HEAD" || role === "HOTEL_ADMIN") return <>{children}</>;
  if (!hasPermission(permission)) {
    return (
      <div className="rounded-xl border bg-card p-6 shadow-sm">
        <div className="flex flex-col items-center justify-center gap-2 text-center py-6">
          <Lock className="h-8 w-8 text-muted-foreground/40" />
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
// ─── Label / color helpers ──────────────────────────────────────────────────
const getGenderLabel = (v?: string) => {
  if (!v) return "—";
  return v.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
};
const normalizeCustomerType = (type?: string) =>
  type === "CORPORATE" ? "TIE_UP_CORPORATE" : type || "INDIVIDUAL";
const getCustomerTypeBadge = (type?: string) => {
  if (normalizeCustomerType(type) === "TIE_UP_CORPORATE") {
    return "bg-purple-500/10 text-purple-700 border border-purple-200";
  }
  return "bg-blue-500/10 text-blue-700 border border-blue-200";
};
const getBookingStatusColor = (status?: string) => {
  switch (status) {
    case "CHECKED_IN":
      return "bg-green-500/10 text-green-600";
    case "BOOKED":
      return "bg-blue-500/10 text-blue-600";
    case "CHECKED_OUT":
      return "bg-gray-500/10 text-gray-600";
    case "CANCELLED":
      return "bg-red-500/10 text-red-600";
    default:
      return "bg-muted text-muted-foreground";
  }
};
const getBookingStatusLabel = (status?: string) =>
  (status || "—").replace(/_/g, " ");
const getPaymentStatusColor = (status?: string) => {
  switch (status) {
    case "PAID":
      return "bg-green-500/10 text-green-600";
    case "PARTIAL":
      return "bg-yellow-500/10 text-yellow-600";
    case "PENDING":
      return "bg-red-500/10 text-red-600";
    default:
      return "bg-muted text-muted-foreground";
  }
};
const getCustomerBookings = (customer: Customer): Booking[] =>
  Array.isArray(customer.bookings) ? customer.bookings : [];
// ─── Main ───────────────────────────────────────────────────────────────────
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
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(
    null,
  );
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [toast, setToast] = useState<ToastState>({
    show: false,
    message: "",
    type: "success",
  });
  const [customerTypeFilter, setCustomerTypeFilter] = useState<
    "ALL" | "INDIVIDUAL" | "TIE_UP_CORPORATE"
  >("ALL");

  const canView = hasPermission("view_customers");
  const canCreate = hasPermission("create_customers");
  const canEdit = hasPermission("edit_customers");
  const canDelete = hasPermission("delete_customers");
  // ─── Fetch list ───────────────────────────────────────────────────────────
  const master_get_data = useCallback(
    async (isRefresh = false, background = false) => {
      const request = startRequest("master_get_data");
      clearActionError();
      if (!canView) {
        setLoading(false);
        return;
      }
      const branchId = localStorage.getItem("branch-id");
      if (!branchId) {
        setLoading(false);
        return;
      }
      try {
        if (isRefresh && !background) setRefreshing(true);
        else if (!background) setLoading(true);
        const res = await server_post_json(
          customer_list,
          {
            branch_id: branchId,
          },
          { signal: request.signal, cache: isRefresh ? "reload" : "default" },
        );
        if (!request.isCurrent()) return;
        if (res?.data?.success) {
          const list: Customer[] = asArray(res.data.data?.customers);
          setCustomers(list);
        } else {
          showToast(res?.data?.message || "Failed to fetch customers", "error");
        }
      } catch (e) {
        if (!request.isCurrent()) return;
        if (normalizeApiError(e).kind === "cancelled") return;
        reportActionError(e);
        logClientError("Dashboard operation failed", e);
        showToast(
          getApiErrorMessage(
            e,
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
    [canView, reportActionError, startRequest, showToast, clearActionError],
  );
  useReadCacheRefresh(() => {
    master_get_data(false, true);
  });
  useEffect(() => {
    master_get_data();
  }, [master_get_data]);
  // ─── Filters ──────────────────────────────────────────────────────────────
  const filteredCustomers = useMemo(() => {
    let list = [...customers];
    if (customerTypeFilter !== "ALL") {
      list = list.filter(
        (c) => normalizeCustomerType(c.customerType) === customerTypeFilter,
      );
    }
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      list = list.filter(
        (c) =>
          c.name?.toLowerCase().includes(q) ||
          c.mobile?.toLowerCase().includes(q) ||
          c.email?.toLowerCase().includes(q) ||
          c.idProofNumber?.toLowerCase().includes(q) ||
          c.company?.name?.toLowerCase().includes(q),
      );
    }
    return list;
  }, [searchTerm, customerTypeFilter, customers]);
  const openCreatePage = () => {
    if (!canCreate) {
      showToast("You do not have permission to create customers", "error");
      return;
    }
    navigate({ to: "/app/customers/addcustomer" });
  };
  const openEditPage = (customer: Customer) => {
    if (!canEdit) {
      showToast("You do not have permission to edit customers", "error");
      return;
    }
    const id = customer._id || customer.customer_id;
    navigate({
      to: "/app/customers/addcustomer",
      search: { id },
    });
  };
  const openDetailsModal = async (
    customer: Customer,
  ) => {
    clearActionError();
  
    const customerId =
      customer._id ||
      customer.customer_id ||
      customer.customerId;
  
    if (!customerId) {
      showToast(
        "Customer ID not found",
        "error",
      );
  
      return;
    }
  
    const branchId =
      localStorage.getItem(
        "branch-id",
      );
  
    if (!branchId) {
      showToast(
        "Branch ID not found",
        "error",
      );
  
      return;
    }
  
    // ============================================================
    // OPEN MODAL IMMEDIATELY WITH BASIC CUSTOMER DATA
    // ============================================================
  
    setSelectedCustomer(
      customer,
    );
  
    setIsDetailsModalOpen(
      true,
    );
  
    // ============================================================
    // FETCH FRESH CUSTOMER DETAILS + BOOKING HISTORY
    // ============================================================
  
    const request =
      startRequest(
        `customer_details_${customerId}`,
      );
  
    try {
      const response: any =
        await server_post_json(
          customer_list,
  
          {
            branch_id:
              branchId,
  
            customer_id:
              customerId,
          },
  
          {
            signal:
              request.signal,
  
            // Important:
            // booking history should not come from stale browser cache
            cache:
              "reload",
          },
        );
  
      if (
        !request.isCurrent()
      ) {
        return;
      }
  
      console.log(
        "CUSTOMER DETAILS RESPONSE:",
        response,
      );
  
      if (
        !response?.data
          ?.success
      ) {
        const message =
          response?.data
            ?.message ||
          "Unable to fetch customer details";
  
        showToast(
          message,
          "error",
        );
  
        return;
      }
  
      const details =
        response?.data?.data;
  
      if (!details) {
        showToast(
          "Customer details not found",
          "error",
        );
  
        return;
      }
  
      // ============================================================
      // NORMALIZE BOOKINGS
      // ============================================================
  
      const bookings: Booking[] =
        Array.isArray(
          details.bookings,
        )
          ? details.bookings.filter(
              Boolean,
            )
          : [];
  
      console.log(
        "CUSTOMER BOOKING HISTORY:",
        bookings,
      );
  
      // ============================================================
      // UPDATE SELECTED CUSTOMER WITH FRESH DETAILS
      // ============================================================
  
      setSelectedCustomer(
        {
          ...customer,
          ...details,
  
          // Preserve ID compatibility
          _id:
            details._id ||
            customer._id ||
            customerId,
  
          customer_id:
            details.customer_id ||
            customer.customer_id ||
            customerId,
  
          customerId:
            details.customerId ||
            customer.customerId ||
            customerId,
  
          // Fresh booking history
          bookings,
  
          totalBookings:
            details.totalBookings ??
            bookings.length,
  
          activeBookings:
            details.activeBookings ??
            0,
        },
      );
    } catch (error: any) {
      if (
        !request.isCurrent()
      ) {
        return;
      }
  
      const normalized =
        normalizeApiError(
          error,
        );
  
      if (
        normalized.kind ===
        "cancelled"
      ) {
        return;
      }
  
      console.error(
        "CUSTOMER DETAILS ERROR:",
        error,
      );
  
      reportActionError(
        error,
      );
  
      showToast(
        getApiErrorMessage(
          error,
          "Unable to fetch customer booking history.",
        ),
        "error",
      );
    }
  };
  const openDeleteModal = (customer: Customer) => {
    if (!canDelete) {
      showToast("You do not have permission to delete customers", "error");
      return;
    }
    if (customer.hasBookingHistory || Number(customer.totalBookings || 0) > 0 || getCustomerBookings(customer).length > 0) {
      showToast("Cannot delete: customer has booking history.", "error");
      return;
    }
    setSelectedCustomer(customer);
    clearActionError();
    setIsDeleteModalOpen(true);
  };
  // ─── Delete ───────────────────────────────────────────────────────────────
  // Agar aapka delete endpoint alag hai to yahan change karo
  const handleDelete = async () => {
    return runAction("handleDelete", async () => {
      if (!selectedCustomer) return;
      try {
        const response = await server_post_json(customer_delete, { customer_id: selectedCustomer.customer_id || selectedCustomer._id, branch_id: localStorage.getItem("branch-id") });
        if (!response.data?.success) throw new Error(response.data?.message || "Unable to delete customer");
        setIsDeleteModalOpen(false);
        setIsDetailsModalOpen(false);
        setSelectedCustomer(null);
        showToast("Customer deleted successfully", "success");
        await master_get_data(true);
      } catch (error) {
        reportActionError(error);
        showToast(getApiErrorMessage(error, "Unable to delete customer"), "error");
        await master_get_data(true, true);
      }
    });
  };
  // ─── Access denied ────────────────────────────────────────────────────────
  if (!canView) {
    return (
      <div className="mx-auto">
        <div className="text-center py-12 bg-card rounded-xl shadow-sm">
          <Users className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-600">Access Denied</h3>
          <p className="text-gray-400 text-sm mt-1">
            You don't have permission to view customers
          </p>
        </div>
      </div>
    );
  }
  // ─── Loading ──────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="mx-auto animate-pulse space-y-4">
        <div className="h-8 bg-gray-200 rounded w-48" />
        <div className="h-10 bg-gray-200 rounded w-full max-w-md" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-40 bg-gray-200 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }
  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <ApiErrorAlert error={actionError} />

      {/* Toast */}
      {toast.show && (
        <div
          className={`fixed top-4 right-4 z-50 p-4 rounded-lg shadow-lg flex items-center gap-3 min-w-[280px] max-w-[90vw] ${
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
          <span className="text-sm font-medium flex-1">{toast.message}</span>
          <button
            onClick={() =>
              setToast({ show: false, message: "", type: "success" })
            }
          >
            <X className="w-4 h-4 text-gray-400" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Customers</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage guest profiles
          </p>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            onClick={() => master_get_data(true)}
            disabled={refreshing}
            className="px-3 py-2 border border-border rounded-lg bg-card text-sm flex items-center gap-2 hover:bg-muted disabled:opacity-50"
          >
            <RefreshCw
              className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
            />
            Refresh
          </button>
          {canCreate && (
            <button
              onClick={openCreatePage}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium flex items-center gap-2 shadow-sm hover:bg-primary/90"
            >
              <Plus className="w-4 h-4" />
              Add Customer
            </button>
          )}
        </div>
      </div>

      {/* Stats */}
      <RestrictedSection permission="view_customers">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-card border border-border rounded-xl p-4 flex justify-between items-center">
            <div>
              <p className="text-sm text-muted-foreground">Total</p>
              <p className="text-2xl font-bold">{customers.length}</p>
            </div>
            <div className="p-3 bg-primary/10 rounded-lg">
              <Users className="w-5 h-5 text-primary" />
            </div>
          </div>
          <div className="bg-card border border-border rounded-xl p-4 flex justify-between items-center">
            <div>
              <p className="text-sm text-muted-foreground">Individual</p>
              <p className="text-2xl font-bold text-blue-600">
                {
                  customers.filter(
                    (c) => (c.customerType || "INDIVIDUAL") === "INDIVIDUAL",
                  ).length
                }
              </p>
            </div>
            <div className="p-3 bg-blue-500/10 rounded-lg">
              <User className="w-5 h-5 text-blue-600" />
            </div>
          </div>
          <div className="bg-card border border-border rounded-xl p-4 flex justify-between items-center">
            <div>
              <p className="text-sm text-muted-foreground">Tie-up Corporate</p>
              <p className="text-2xl font-bold text-purple-600">
                {
                  customers.filter(
                    (c) =>
                      normalizeCustomerType(c.customerType) ===
                      "TIE_UP_CORPORATE",
                  ).length
                }
              </p>
            </div>
            <div className="p-3 bg-purple-500/10 rounded-lg">
              <Briefcase className="w-5 h-5 text-purple-600" />
            </div>
          </div>
          <div className="bg-card border border-border rounded-xl p-4 flex justify-between items-center">
            <div>
              <p className="text-sm text-muted-foreground">Showing</p>
              <p className="text-2xl font-bold">{filteredCustomers.length}</p>
            </div>
            <div className="p-3 bg-muted rounded-lg">
              <Search className="w-5 h-5 text-muted-foreground" />
            </div>
          </div>
        </div>
      </RestrictedSection>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search name, mobile, email, ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-10 py-2.5 border border-border rounded-lg bg-card"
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
          value={customerTypeFilter}
          onChange={(e) =>
            setCustomerTypeFilter(
              e.target.value as "ALL" | "INDIVIDUAL" | "TIE_UP_CORPORATE",
            )
          }
          className="min-w-[180px] px-3 py-2.5 border border-border rounded-lg bg-card"
        >
          {customerTypeOptions.map((t) => (
            <option key={t} value={t}>
              {t === "ALL"
                ? "All Types"
                : t === "TIE_UP_CORPORATE"
                  ? "Tie-up Corporate"
                  : "Individual"}
            </option>
          ))}
        </select>
      </div>

      {/* Grid */}
      {filteredCustomers.length === 0 ? (
        <div className="text-center py-12 bg-card rounded-xl border border-border">
          <Users className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-600">
            No customers found
          </h3>
          <p className="text-gray-400 text-sm mt-1">
            {searchTerm
              ? "Try adjusting your search"
              : "Add your first customer to get started"}
          </p>
          {!searchTerm && canCreate && (
            <button
              onClick={openCreatePage}
              className="mt-4 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm"
            >
              Add Customer
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCustomers.map((customer) => {
            const id = customer._id || customer.customer_id;
            return (
              <div
                key={id}
                className="bg-card border border-border rounded-xl shadow-sm hover:shadow-md transition-all overflow-hidden"
              >
                <div className="p-4 border-b border-border bg-primary/5 flex justify-between items-start gap-2">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-foreground truncate">
                      {customer.name}
                    </h3>
                    <p className="text-sm text-muted-foreground flex items-center gap-1 mt-0.5">
                      <Phone className="w-3.5 h-3.5" />
                      {customer.mobile}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${getCustomerTypeBadge(customer.customerType)}`}
                  >
                    {normalizeCustomerType(customer.customerType) ===
                    "TIE_UP_CORPORATE" ? (
                      <Briefcase className="w-3 h-3" />
                    ) : (
                      <User className="w-3 h-3" />
                    )}
                    {normalizeCustomerType(customer.customerType) ===
                    "TIE_UP_CORPORATE"
                      ? "Tie-up Corporate"
                      : "Individual"}
                  </span>
                </div>

                <div className="p-4 space-y-2 text-sm">
                  {customer.email && (
                    <p className="flex items-center gap-2 text-muted-foreground truncate">
                      <Mail className="w-3.5 h-3.5 shrink-0" />
                      {customer.email}
                    </p>
                  )}
                  {customer.address && (
                    <p className="flex items-start gap-2 text-muted-foreground line-clamp-2">
                      <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      {customer.address}
                    </p>
                  )}
                  {normalizeCustomerType(customer.customerType) ===
                    "TIE_UP_CORPORATE" &&
                    (customer.company?.name || customer.companyLegalName) && (
                      <p className="flex items-center gap-2 text-purple-700">
                        <Briefcase className="w-3.5 h-3.5 shrink-0" />
                        {customer.company?.name || customer.companyLegalName}
                      </p>
                    )}
                  <p className="text-xs text-muted-foreground">
                    Bookings:{" "}
                    {customer.totalBookings ??
                      getCustomerBookings(customer).length}
                  </p>
                </div>

                <div className="px-4 pb-4 flex flex-wrap gap-2 border-t border-border pt-3">
                  <button
                    onClick={() => openDetailsModal(customer)}
                    className="flex-1 min-w-[70px] px-2 py-1.5 text-sm text-gray-600 hover:bg-gray-50 rounded-lg flex items-center justify-center gap-1"
                  >
                    <Eye className="w-4 h-4" />
                    View
                  </button>
                  {canEdit && (
                    <button
                      onClick={() => openEditPage(customer)}
                      className="flex-1 min-w-[70px] px-2 py-1.5 text-sm text-primary hover:bg-primary/10 rounded-lg flex items-center justify-center gap-1"
                    >
                      <Edit className="w-4 h-4" />
                      Edit
                    </button>
                  )}
                  {canDelete && (
                    <button
                      disabled={Boolean(customer.hasBookingHistory || Number(customer.totalBookings || 0) > 0 || getCustomerBookings(customer).length)}
                      title={customer.hasBookingHistory || Number(customer.totalBookings || 0) > 0 || getCustomerBookings(customer).length ? "Cannot delete: customer has booking history." : "Delete customer"}
                      onClick={() => openDeleteModal(customer)}
                      className="flex-1 min-w-[70px] px-2 py-1.5 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg flex items-center justify-center gap-1"
                    >
                      <Trash2 className="w-4 h-4" />
                      Delete
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ─── Details Modal ─────────────────────────────────────────────────── */}

      {isDetailsModalOpen && selectedCustomer && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col">
            <ApiErrorAlert error={actionError} />

            <div className="flex-shrink-0 border-b border-border px-6 py-4 flex justify-between items-center">
              <h2 className="text-xl font-bold flex items-center gap-2">
                <User className="w-5 h-5 text-primary" />
                {selectedCustomer.name}
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${getCustomerTypeBadge(selectedCustomer.customerType)}`}
                >
                  {normalizeCustomerType(selectedCustomer.customerType) ===
                  "TIE_UP_CORPORATE"
                    ? "Tie-up Corporate"
                    : "Individual"}
                </span>
              </h2>
              <button
                onClick={() => setIsDetailsModalOpen(false)}
                className="p-1 hover:bg-gray-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6 p-4 bg-gray-50 rounded-lg">
                <div>
                  <label className="text-xs font-medium text-muted-foreground uppercase">
                    Name
                  </label>
                  <p className="text-sm font-medium">{selectedCustomer.name}</p>
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground uppercase">
                    Mobile
                  </label>
                  <p className="text-sm font-medium">
                    {selectedCustomer.mobile}
                  </p>
                </div>
                {selectedCustomer.email && (
                  <div>
                    <label className="text-xs font-medium text-muted-foreground uppercase">
                      Email
                    </label>
                    <p className="text-sm font-medium">
                      {selectedCustomer.email}
                    </p>
                  </div>
                )}
                {selectedCustomer.gender && (
                  <div>
                    <label className="text-xs font-medium text-muted-foreground uppercase">
                      Gender
                    </label>
                    <p className="text-sm font-medium">
                      {getGenderLabel(selectedCustomer.gender)}
                    </p>
                  </div>
                )}
                {selectedCustomer.address && (
                  <div>
                    <label className="text-xs font-medium text-muted-foreground uppercase">
                      Address
                    </label>
                    <p className="text-sm font-medium">
                      {selectedCustomer.address}
                    </p>
                  </div>
                )}
                {selectedCustomer.state && (
                  <div>
                    <label className="text-xs font-medium text-muted-foreground uppercase">
                      State
                    </label>
                    <p className="text-sm font-medium">
                      {selectedCustomer.state}
                      {selectedCustomer.stateCode
                        ? ` (${selectedCustomer.stateCode})`
                        : ""}
                    </p>
                  </div>
                )}
                {selectedCustomer.idProofType && (
                  <div>
                    <label className="text-xs font-medium text-muted-foreground uppercase">
                      ID Proof
                    </label>
                    <p className="text-sm font-medium">
                      {getGenderLabel(selectedCustomer.idProofType)}
                    </p>
                    {selectedCustomer.idProofNumber && (
                      <p className="text-xs text-muted-foreground">
                        {selectedCustomer.idProofNumber}
                      </p>
                    )}
                  </div>
                )}
                {selectedCustomer.idProofImage && (
                  <div>
                    <label className="text-xs font-medium text-muted-foreground uppercase">
                      ID Image
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        window.open(selectedCustomer.idProofImage, "_blank")
                      }
                      className="text-sm text-primary hover:underline flex items-center gap-1"
                    >
                      <Image className="w-4 h-4" />
                      View Image
                    </button>
                  </div>
                )}
              </div>

              {normalizeCustomerType(selectedCustomer.customerType) ===
                "TIE_UP_CORPORATE" && (
                <div className="mb-6 rounded-xl border border-purple-200 bg-purple-50/70 p-5">
                  <h3 className="mb-4 flex items-center gap-2 text-base font-semibold text-purple-900">
                    <Briefcase className="h-5 w-5" />
                    Company Details
                  </h3>

                  {selectedCustomer.company ? (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      <div>
                        <label className="text-xs font-medium uppercase text-purple-700">
                          Company ID
                        </label>
                        <div className="mt-1 flex items-center gap-2">
                          <p className="break-all text-sm font-medium text-gray-900">
                            {selectedCustomer.company._id}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              navigator.clipboard.writeText(
                                selectedCustomer.company!._id,
                              )
                            }
                            className="shrink-0 rounded p-1 text-purple-700 hover:bg-purple-100"
                            title="Copy Company ID"
                          >
                            <Copy className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-medium uppercase text-purple-700">
                          Company Name
                        </label>
                        <p className="mt-1 text-sm font-semibold text-gray-900">
                          {selectedCustomer.company.name || "—"}
                        </p>
                      </div>

                      <div>
                        <label className="text-xs font-medium uppercase text-purple-700">
                          GSTIN
                        </label>
                        <p className="mt-1 text-sm font-medium text-gray-900">
                          {selectedCustomer.company.gstin || "—"}
                        </p>
                      </div>

                      <div>
                        <label className="text-xs font-medium uppercase text-purple-700">
                          Contact Person
                        </label>
                        <p className="mt-1 text-sm font-medium text-gray-900">
                          {selectedCustomer.company.contactPerson || "—"}
                        </p>
                      </div>

                      <div>
                        <label className="text-xs font-medium uppercase text-purple-700">
                          Phone
                        </label>
                        <p className="mt-1 text-sm font-medium text-gray-900">
                          {selectedCustomer.company.phone || "—"}
                        </p>
                      </div>

                      <div>
                        <label className="text-xs font-medium uppercase text-purple-700">
                          Email
                        </label>
                        <p className="mt-1 break-all text-sm font-medium text-gray-900">
                          {selectedCustomer.company.email || "—"}
                        </p>
                      </div>

                      <div>
                        <label className="text-xs font-medium uppercase text-purple-700">
                          Address
                        </label>
                        <p className="mt-1 text-sm font-medium text-gray-900">
                          {selectedCustomer.company.address || "—"}
                        </p>
                      </div>

                      <div>
                        <label className="text-xs font-medium uppercase text-purple-700">
                          Billing Cycle
                        </label>
                        <p className="mt-1 text-sm font-medium text-gray-900">
                          {Array.isArray(selectedCustomer.company.billingCycle)
                            ? selectedCustomer.company.billingCycle
                                .map((day) => `${day} days`)
                                .join(", ")
                            : selectedCustomer.company.billingCycle
                              ? `${selectedCustomer.company.billingCycle} days`
                              : "—"}
                        </p>
                      </div>

                      <div>
                        <label className="text-xs font-medium uppercase text-purple-700">
                          Status
                        </label>
                        <span
                          className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                            selectedCustomer.company.status === "ACTIVE"
                              ? "bg-green-100 text-green-700"
                              : "bg-red-100 text-red-700"
                          }`}
                        >
                          {selectedCustomer.company.status || "—"}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-gray-600">
                      Company details not available.
                    </p>
                  )}
                </div>
              )}
              <h3 className="text-lg font-semibold flex items-center gap-2 mb-3">
                <Calendar className="w-5 h-5 text-primary" />
                Booking History
              </h3>

              {getCustomerBookings(selectedCustomer).length === 0 ? (
                <div className="text-center py-8 bg-gray-50 rounded-lg">
                  <Bed className="w-12 h-12 text-gray-300 mx-auto mb-2" />
                  <p className="text-gray-500">No bookings found</p>
                </div>
              ) : (
                getCustomerBookings(selectedCustomer).map((booking) => (
                  <div
                    key={booking._id}
                    className="border border-border rounded-lg overflow-hidden mb-3"
                  >
                    <div className="bg-gray-50 px-4 py-3 border-b flex flex-wrap justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-medium">
                          Room #{booking.roomNumber}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          #{booking.bookingNumber}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-medium ${getBookingStatusColor(booking.bookingStatus)}`}
                        >
                          {getBookingStatusLabel(booking.bookingStatus)}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-medium ${getPaymentStatusColor(booking.paymentStatus)}`}
                      >
                        {booking.paymentStatus}
                      </span>
                    </div>
                    <div className="px-4 py-3 grid grid-cols-3 gap-2 text-sm">
                      <div>
                        <span className="text-xs text-muted-foreground">
                          Total
                        </span>
                        <p className="font-medium">₹{booking.totalAmount}</p>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground">
                          Paid
                        </span>
                        <p className="font-medium">₹{booking.paidAmount}</p>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground">
                          Balance
                        </span>
                        <p className="font-medium">
                          ₹{booking.totalAmount - booking.paidAmount}
                        </p>
                      </div>
                    </div>
                    {booking.foodOrders && booking.foodOrders.length > 0 && (
                      <div className="px-4 pb-3 border-t pt-2">
                        <div className="flex items-center gap-2 mb-1 text-sm font-medium">
                          <Utensils className="w-4 h-4 text-orange-500" />
                          Food Orders
                        </div>
                        {booking.foodOrders.map((o) => (
                          <div
                            key={o._id}
                            className="flex justify-between text-sm bg-gray-50 rounded px-2 py-1 mb-1"
                          >
                            <span>
                              {o.itemName} ×{o.quantity}
                            </span>
                            <span>₹{o.total}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}

              {selectedCustomer.notes && (
                <div className="mt-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                  <label className="text-xs font-medium text-yellow-800 uppercase">
                    Notes
                  </label>
                  <p className="text-sm text-yellow-900 mt-1">
                    {selectedCustomer.notes}
                  </p>
                </div>
              )}
            </div>

            <div className="flex-shrink-0 border-t px-6 py-4">
              <button
                onClick={() => setIsDetailsModalOpen(false)}
                className="w-full px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Delete Modal ──────────────────────────────────────────────────── */}

      {isDeleteModalOpen && selectedCustomer && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card rounded-xl shadow-2xl w-full max-w-md p-6">
            <ApiErrorAlert error={actionError} />

            <div className="flex items-center justify-center w-12 h-12 bg-red-100 rounded-full mx-auto mb-4">
              <Trash2 className="w-6 h-6 text-red-600" />
            </div>
            <h3 className="text-lg font-bold text-center mb-2">
              Delete Customer
            </h3>
            <p className="text-gray-600 text-center mb-6">
              Delete &quot;{selectedCustomer.name}&quot;? This cannot be undone.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={handleDelete}
                className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium"
                disabled={isActionPending("handleDelete")}
                aria-busy={isActionPending("handleDelete")}
              >
                Delete
              </button>
              <button
                onClick={() => {
                  setIsDeleteModalOpen(false);
                  setSelectedCustomer(null);
                }}
                className="flex-1 px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
