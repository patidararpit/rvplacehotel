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
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Edit,
  Eye,
  FileText,
  Filter,
  IndianRupee,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Tag,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  create_update_expense,
  delete_expense,
  get_expense_list,
  server_post_json,
} from "@/services/Serviceconnection";

export const Route = createFileRoute("/app/expenses/")({
  component: RouteComponent,
});

// ============================================================
// TYPES
// ============================================================

interface Expense {
  _id?: string;
  expense_id?: string;
  expenseId?: string;
  title: string;
  amount: number;
  category: string;
  expenseDate: string;
  createdAt: string;
  updatedAt: string;
  hotel_id?: string;
  branch_id?: string;
  created_by?: string;
}

interface ExpenseCategorySummary {
  category: string;
  total: number;
  count: number;
}

interface ExpenseListResponse {
  count: number;
  totalExpense: number;
  categoryWise: ExpenseCategorySummary[];
  expenses: Expense[];
}

interface ToastState {
  show: boolean;
  message: string;
  type: "success" | "error" | "warning";
}

interface ExpenseFormData {
  expense_id?: string;
  title: string;
  amount: string;
  category: string;
  expenseDate: string;
}

interface ExpenseFilters {
  category: string;
  startDate: string;
  endDate: string;
}

const EXPENSE_CATEGORIES = [
  "FOOD & BEVERAGE",
  "STAFF SALARY",
  "UTILITIES",
  "MAINTENANCE",
  "CLEANING",
  "LAUNDRY",
  "MARKETING",
  "ADMINISTRATIVE",
  "TAXES",
  "INSURANCE",
  "SUPPLIES",
  "OTHER",
];

// ============================================================
// AUTH / PERMISSIONS
// ============================================================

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

// ============================================================
// HELPERS
// ============================================================

const getToday = () => new Date().toISOString().split("T")[0];

const getExpenseId = (expense?: Expense | null) =>
  expense?.expense_id || expense?.expenseId || expense?._id || "";

const money = (value: number | string | null | undefined) => {
  const amount = Number(value || 0);

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
};

const formatDate = (value: string) => {
  if (!value) return "-";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const formatDateTime = (value: string) => {
  if (!value) return "-";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const getCategoryColor = (category: string) => {
  const colors: Record<string, string> = {
    "FOOD & BEVERAGE": "bg-orange-500/10 text-orange-700 border-orange-200",
    "STAFF SALARY": "bg-blue-500/10 text-blue-700 border-blue-200",
    UTILITIES: "bg-yellow-500/10 text-yellow-700 border-yellow-200",
    MAINTENANCE: "bg-slate-500/10 text-slate-700 border-slate-200",
    CLEANING: "bg-green-500/10 text-green-700 border-green-200",
    LAUNDRY: "bg-purple-500/10 text-purple-700 border-purple-200",
    MARKETING: "bg-pink-500/10 text-pink-700 border-pink-200",
    ADMINISTRATIVE: "bg-indigo-500/10 text-indigo-700 border-indigo-200",
    TAXES: "bg-red-500/10 text-red-700 border-red-200",
    INSURANCE: "bg-teal-500/10 text-teal-700 border-teal-200",
    SUPPLIES: "bg-cyan-500/10 text-cyan-700 border-cyan-200",
    OTHER: "bg-gray-500/10 text-gray-700 border-gray-200",
  };

  return colors[category] || colors.OTHER;
};

const getCategoryIcon = (category: string) => {
  const icons: Record<string, string> = {
    "FOOD & BEVERAGE": "🍽️",
    "STAFF SALARY": "💰",
    UTILITIES: "💡",
    MAINTENANCE: "🔧",
    CLEANING: "🧹",
    LAUNDRY: "👕",
    MARKETING: "📢",
    ADMINISTRATIVE: "📋",
    TAXES: "🏛️",
    INSURANCE: "🛡️",
    SUPPLIES: "📦",
    OTHER: "📌",
  };

  return icons[category] || "📌";
};

// ============================================================
// COMPONENT
// ============================================================

function RouteComponent() {
  const scheduleTimeout = useSafeTimeout();
  const showToast = useCallback(
    (message: string, type: ToastState["type"] = "success") => {
      setToast({ show: true, message, type });

      scheduleTimeout(
        () => {
          setToast({ show: false, message: "", type: "success" });
        },
        3500,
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

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [summary, setSummary] = useState<ExpenseListResponse>({
    count: 0,
    totalExpense: 0,
    categoryWise: [],
    expenses: [],
  });

  const [searchTerm, setSearchTerm] = useState("");
  const [filters, setFilters] = useState<ExpenseFilters>({
    category: "ALL",
    startDate: "",
    endDate: "",
  });
  const [appliedFilters, setAppliedFilters] = useState<ExpenseFilters>({
    category: "ALL",
    startDate: "",
    endDate: "",
  });

  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [expandedExpenseId, setExpandedExpenseId] = useState<string | null>(
    null,
  );
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"create" | "edit" | "view">(
    "create",
  );

  const [toast, setToast] = useState<ToastState>({
    show: false,
    message: "",
    type: "success",
  });

  const [formData, setFormData] = useState<ExpenseFormData>({
    title: "",
    amount: "",
    category: "",
    expenseDate: getToday(),
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const canViewExpenses = hasPermission("view_expenses");
  const canCreateExpenses = hasPermission("create_expenses");
  const canEditExpenses = hasPermission("edit_expenses");
  const canDeleteExpenses = hasPermission("delete_expenses");

  // ==========================================================
  // FETCH
  // ==========================================================

  const fetchExpenses = useCallback(
    async (
      isRefresh = false,
      customFilters?: ExpenseFilters,
      background = false,
    ) => {
      const request = startRequest("fetchExpenses");
      clearActionError();

      if (!canViewExpenses) {
        setLoading(false);
        return;
      }

      const activeFilters = customFilters || appliedFilters;

      try {
        if (isRefresh && !background) setRefreshing(true);
        else if (!background) setLoading(true);

        const payload: Record<string, string> = {};
        const branchId = localStorage.getItem("branch-id");
        const hotelId = localStorage.getItem("hotel-id");

        if (branchId) payload.branch_id = branchId;
        if (hotelId) payload.hotelId = hotelId;

        if (activeFilters.category !== "ALL") {
          payload.category = activeFilters.category;
        }

        if (activeFilters.startDate)
          payload.startDate = activeFilters.startDate;
        if (activeFilters.endDate) payload.endDate = activeFilters.endDate;

        const response = await server_post_json(get_expense_list, payload, {
          signal: request.signal,
          cache: isRefresh ? "reload" : "default",
        });
        if (!request.isCurrent()) return;

        if (!response?.data?.success) {
          showToast(
            response?.data?.message || "Failed to fetch expenses",
            "error",
          );
          return;
        }

        const data = response.data.data || {};
        const rows: Expense[] = Array.isArray(data.expenses)
          ? data.expenses
          : [];

        setExpenses(rows);
        setSummary({
          count: Number(data.count || rows.length || 0),
          totalExpense: Number(
            data.totalExpense ??
              rows.reduce((sum, row) => sum + Number(row.amount || 0), 0),
          ),
          categoryWise: Array.isArray(data.categoryWise)
            ? data.categoryWise
            : [],
          expenses: rows,
        });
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
      appliedFilters,
      canViewExpenses,
      showToast,
      reportActionError,
      startRequest,
      clearActionError,
    ],
  );
  useReadCacheRefresh(() => {
    fetchExpenses(false, undefined, true);
  });

  useEffect(() => {
    void fetchExpenses();
  }, [fetchExpenses]);

  // ==========================================================
  // DERIVED DATA
  // ==========================================================

  const filteredExpenses = useMemo(() => {
    const search = searchTerm.trim().toLowerCase();
    if (!search) return expenses;

    return expenses.filter((expense) => {
      return (
        expense.title?.toLowerCase().includes(search) ||
        expense.category?.toLowerCase().includes(search) ||
        String(expense.amount ?? "").includes(search) ||
        formatDate(expense.expenseDate).toLowerCase().includes(search)
      );
    });
  }, [expenses, searchTerm]);

  const localTotal = useMemo(
    () =>
      filteredExpenses.reduce(
        (sum, expense) => sum + Number(expense.amount || 0),
        0,
      ),
    [filteredExpenses],
  );

  const averageExpense =
    summary.count > 0 ? summary.totalExpense / summary.count : 0;
  const topCategory = summary.categoryWise[0] || null;

  // ==========================================================
  // FILTERS
  // ==========================================================

  const applyFilters = () => {
    if (
      filters.startDate &&
      filters.endDate &&
      filters.startDate > filters.endDate
    ) {
      showToast("Start date cannot be after end date", "warning");
      return;
    }

    setAppliedFilters(filters);
    void fetchExpenses(true, filters);
  };

  const clearFilters = () => {
    const cleared: ExpenseFilters = {
      category: "ALL",
      startDate: "",
      endDate: "",
    };

    setFilters(cleared);
    setAppliedFilters(cleared);
    setSearchTerm("");
    void fetchExpenses(true, cleared);
  };

  const hasActiveFilters =
    appliedFilters.category !== "ALL" ||
    Boolean(appliedFilters.startDate) ||
    Boolean(appliedFilters.endDate) ||
    Boolean(searchTerm.trim());

  // ==========================================================
  // MODAL HANDLERS
  // ==========================================================

  const openCreateModal = () => {
    if (!canCreateExpenses) {
      showToast("You do not have permission to create expenses", "error");
      return;
    }

    setModalMode("create");
    setSelectedExpense(null);
    setFormData({
      title: "",
      amount: "",
      category: "",
      expenseDate: getToday(),
    });
    setFormErrors({});
    clearActionError();
    setIsModalOpen(true);
  };

  const openEditModal = (expense: Expense) => {
    if (!canEditExpenses) {
      showToast("You do not have permission to edit expenses", "error");
      return;
    }

    setModalMode("edit");
    setSelectedExpense(expense);
    setFormData({
      expense_id: getExpenseId(expense),
      title: expense.title || "",
      amount: String(expense.amount ?? ""),
      category: expense.category || "",
      expenseDate: expense.expenseDate?.split("T")[0] || "",
    });
    setFormErrors({});
    clearActionError();
    setIsModalOpen(true);
  };

  const openViewModal = (expense: Expense) => {
    setModalMode("view");
    setSelectedExpense(expense);
    clearActionError();
    setIsModalOpen(true);
  };

  const openDeleteModal = (expense: Expense) => {
    if (!canDeleteExpenses) {
      showToast("You do not have permission to delete expenses", "error");
      return;
    }

    setSelectedExpense(expense);
    clearActionError();
    setIsDeleteModalOpen(true);
  };

  // ==========================================================
  // FORM
  // ==========================================================

  const handleInputChange = (
    event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    const { name, value } = event.target;

    setFormData((prev) => ({ ...prev, [name]: value }));

    if (formErrors[name]) {
      setFormErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  const validateForm = () => {
    const errors: Record<string, string> = {};
    const title = formData.title.trim();
    const amount = Number(formData.amount);

    if (!title) errors.title = "Title is required";
    else if (title.length < 2) errors.title = "Title is too short";

    if (!formData.amount) errors.amount = "Amount is required";
    else if (!Number.isFinite(amount) || amount <= 0) {
      errors.amount = "Amount must be greater than 0";
    }

    if (!formData.category) errors.category = "Category is required";
    if (!formData.expenseDate) errors.expenseDate = "Date is required";

    if (formData.expenseDate && formData.expenseDate > getToday()) {
      errors.expenseDate = "Future date is not allowed";
    }

    setFormErrors(errors);

    if (Object.keys(errors).length > 0) {
      showToast(Object.values(errors)[0], "error");
      return false;
    }

    return true;
  };

  const handleSubmit = async (event?: React.FormEvent) => {
    return runAction("handleSubmit", async () => {
      event?.preventDefault();
      if (!validateForm()) return;

      setIsSubmitting(true);

      try {
        const payload: Record<string, string | number> = {
          title: formData.title.trim(),
          amount: Number(formData.amount),
          category: formData.category,
          expenseDate: formData.expenseDate,
        };

        const branchId = localStorage.getItem("branch-id");
        const hotelId = localStorage.getItem("hotel-id");

        if (branchId) payload.branch_id = branchId;
        if (hotelId) payload.hotelId = hotelId;

        if (modalMode === "edit") {
          const expenseId =
            formData.expense_id || getExpenseId(selectedExpense);
          if (expenseId) payload.expense_id = expenseId;
        }

        const response = await server_post_json(create_update_expense, payload);

        if (!response?.data?.success) {
          showToast(
            response?.data?.message || "Failed to save expense",
            "error",
          );
          return;
        }

        showToast(
          modalMode === "edit"
            ? "Expense updated successfully"
            : "Expense created successfully",
          "success",
        );

        setIsModalOpen(false);
        await fetchExpenses(true);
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

  const handleDelete = async () => {
    return runAction("handleDelete", async () => {
      if (!selectedExpense) return;

      const expenseId = getExpenseId(selectedExpense);
      if (!expenseId) {
        showToast("Expense ID not found", "error");
        return;
      }

      setIsSubmitting(true);

      try {
        const payload: Record<string, string> = {
          expense_id: expenseId,
        };

        const branchId = localStorage.getItem("branch-id");
        const hotelId = localStorage.getItem("hotel-id");

        if (branchId) payload.branch_id = branchId;
        if (hotelId) payload.hotelId = hotelId;

        const response = await server_post_json(delete_expense, payload);

        if (!response?.data?.success) {
          showToast(
            response?.data?.message || "Failed to delete expense",
            "error",
          );
          return;
        }

        showToast("Expense deleted successfully", "success");
        setIsDeleteModalOpen(false);
        setSelectedExpense(null);
        await fetchExpenses(true);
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

  const toggleExpand = (expense: Expense) => {
    const expenseId = getExpenseId(expense);
    setExpandedExpenseId((current) =>
      current === expenseId ? null : expenseId,
    );
  };

  // ==========================================================
  // ACCESS / LOADING
  // ==========================================================

  if (!canViewExpenses) {
    return (
      <div className="mx-auto">
        <div className="rounded-2xl border border-border bg-card px-5 py-14 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-muted">
            <Lock className="h-8 w-8 text-muted-foreground" />
          </div>
          <h3 className="text-lg font-semibold text-foreground">
            Access Denied
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            You don't have permission to view expenses.
          </p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="mx-auto animate-pulse space-y-6">
        <div className="h-9 w-56 rounded-lg bg-muted" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[1, 2, 3, 4].map((item) => (
            <div key={item} className="h-28 rounded-2xl bg-muted" />
          ))}
        </div>
        <div className="h-20 rounded-2xl bg-muted" />
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((item) => (
            <div key={item} className="h-52 rounded-2xl bg-muted" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto space-y-6">
      <ApiErrorAlert error={actionError} />

      {/* Toast */}
      {toast.show && (
        <div
          className={`fixed left-3 right-3 top-3 z-[70] mx-auto flex max-w-md items-center gap-3 rounded-xl border p-3.5 shadow-xl sm:left-auto sm:right-5 sm:top-5 ${
            toast.type === "success"
              ? "border-emerald-200 bg-emerald-50"
              : toast.type === "warning"
                ? "border-amber-200 bg-amber-50"
                : "border-red-200 bg-red-50"
          }`}
        >
          <div
            className={`rounded-full p-1.5 ${
              toast.type === "success"
                ? "bg-emerald-100"
                : toast.type === "warning"
                  ? "bg-amber-100"
                  : "bg-red-100"
            }`}
          >
            {toast.type === "success" ? (
              <Check className="h-4 w-4 text-emerald-600" />
            ) : toast.type === "warning" ? (
              <AlertTriangle className="h-4 w-4 text-amber-600" />
            ) : (
              <AlertCircle className="h-4 w-4 text-red-600" />
            )}
          </div>
          <span className="min-w-0 flex-1 text-sm font-medium text-foreground">
            {toast.message}
          </span>
          <button
            type="button"
            onClick={() =>
              setToast({ show: false, message: "", type: "success" })
            }
            className="rounded-md p-1 text-muted-foreground hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10">
              <IndianRupee className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                Expense Management
              </h1>
              <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
                Track, filter and manage hotel operating expenses.
              </p>
            </div>
          </div>
        </div>

        <div className="flex w-full gap-2 sm:w-auto">
          <button
            type="button"
            onClick={() => void fetchExpenses(true)}
            disabled={refreshing}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-border bg-card px-3 py-2.5 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-50 sm:flex-none"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>

          {canCreateExpenses && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90 sm:flex-none"
            >
              <Plus className="h-4 w-4" />
              Add Expense
            </button>
          )}
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">
                Total Expense
              </p>
              <p className="mt-1 truncate text-xl font-bold text-foreground sm:text-2xl">
                {money(summary.totalExpense)}
              </p>
            </div>
            <div className="rounded-xl bg-red-500/10 p-2.5">
              <IndianRupee className="h-5 w-5 text-red-600" />
            </div>
          </div>
          <p className="mt-3 text-[11px] text-muted-foreground">
            Based on applied filters
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Expenses
              </p>
              <p className="mt-1 text-xl font-bold text-foreground sm:text-2xl">
                {summary.count}
              </p>
            </div>
            <div className="rounded-xl bg-blue-500/10 p-2.5">
              <FileText className="h-5 w-5 text-blue-600" />
            </div>
          </div>
          <p className="mt-3 text-[11px] text-muted-foreground">
            {filteredExpenses.length} currently visible
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">
                Average
              </p>
              <p className="mt-1 truncate text-xl font-bold text-foreground sm:text-2xl">
                {money(averageExpense)}
              </p>
            </div>
            <div className="rounded-xl bg-violet-500/10 p-2.5">
              <TrendingUp className="h-5 w-5 text-violet-600" />
            </div>
          </div>
          <p className="mt-3 text-[11px] text-muted-foreground">
            Average per expense
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">
                Top Category
              </p>
              <p className="mt-1 truncate text-sm font-bold text-foreground sm:text-base">
                {topCategory?.category || "No data"}
              </p>
              <p className="mt-1 text-sm font-semibold text-primary">
                {topCategory ? money(topCategory.total) : money(0)}
              </p>
            </div>
            <div className="rounded-xl bg-emerald-500/10 p-2.5">
              <Tag className="h-5 w-5 text-emerald-600" />
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Filters</h2>
            <p className="text-xs text-muted-foreground">
              Filter data from backend, then search locally.
            </p>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-medium text-primary hover:underline"
            >
              Clear all
            </button>
          )}
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <div className="relative md:col-span-2">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search title, category, amount or date..."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              className="h-10 w-full rounded-lg border border-border bg-background pl-9 pr-9 text-sm outline-none transition focus:ring-2 focus:ring-primary/30"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <select
            value={filters.category}
            onChange={(event) =>
              setFilters((prev) => ({ ...prev, category: event.target.value }))
            }
            className="h-10 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/30"
          >
            <option value="ALL">All Categories</option>
            {EXPENSE_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={filters.startDate}
            max={filters.endDate || getToday()}
            onChange={(event) =>
              setFilters((prev) => ({ ...prev, startDate: event.target.value }))
            }
            className="h-10 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/30"
          />

          <div className="flex gap-2">
            <input
              type="date"
              value={filters.endDate}
              min={filters.startDate || undefined}
              max={getToday()}
              onChange={(event) =>
                setFilters((prev) => ({ ...prev, endDate: event.target.value }))
              }
              className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/30"
            />
            <button
              type="button"
              onClick={applyFilters}
              disabled={refreshing}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50"
            >
              <Filter className="h-4 w-4" />
              <span className="hidden 2xl:inline">Apply</span>
            </button>
          </div>
        </div>
      </div>

      {/* Category analysis */}
      {summary.categoryWise.length > 0 && (
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Category Breakdown
              </h2>
              <p className="text-xs text-muted-foreground">
                Expense distribution for current filters.
              </p>
            </div>
            <span className="text-xs font-medium text-muted-foreground">
              {summary.categoryWise.length} categories
            </span>
          </div>

          <div className="grid gap-3 lg:grid-cols-2">
            {summary.categoryWise.slice(0, 8).map((item) => {
              const percentage = summary.totalExpense
                ? Math.min((item.total / summary.totalExpense) * 100, 100)
                : 0;

              return (
                <div
                  key={item.category}
                  className="rounded-xl border border-border/70 p-3"
                >
                  <div className="mb-2 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span>{getCategoryIcon(item.category)}</span>
                        <span className="truncate text-sm font-medium text-foreground">
                          {item.category}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {item.count} expense{item.count === 1 ? "" : "s"}
                      </p>
                    </div>
                    <span className="whitespace-nowrap text-sm font-bold text-foreground">
                      {money(item.total)}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Search result mini summary */}
      {searchTerm && (
        <div className="flex flex-col gap-1 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-foreground">
            <span className="font-semibold">{filteredExpenses.length}</span>{" "}
            matching expenses
          </p>
          <p className="text-sm font-semibold text-primary">
            {money(localTotal)}
          </p>
        </div>
      )}

      {/* Expenses */}
      {filteredExpenses.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card px-5 py-14 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-muted">
            <IndianRupee className="h-8 w-8 text-muted-foreground/50" />
          </div>
          <h3 className="text-lg font-semibold text-foreground">
            No expenses found
          </h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            {hasActiveFilters
              ? "Try changing or clearing your current search and filters."
              : "Add your first hotel expense to start tracking operating costs."}
          </p>
          {canCreateExpenses && !hasActiveFilters && (
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
            >
              <Plus className="h-4 w-4" />
              Add Expense
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredExpenses.map((expense) => {
            const expenseId = getExpenseId(expense);
            const isExpanded = expandedExpenseId === expenseId;

            return (
              <article
                key={expenseId}
                className="group overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-sm font-semibold text-foreground sm:text-base">
                        {expense.title}
                      </h3>
                      <span
                        className={`mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-semibold ${getCategoryColor(
                          expense.category,
                        )}`}
                      >
                        <span>{getCategoryIcon(expense.category)}</span>
                        <span className="truncate">
                          {expense.category || "Uncategorized"}
                        </span>
                      </span>
                    </div>

                    <div className="text-right">
                      <p className="whitespace-nowrap text-lg font-bold text-primary">
                        {money(expense.amount)}
                      </p>
                      <p className="mt-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                        Expense
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between rounded-xl bg-muted/40 px-3 py-2.5">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Calendar className="h-3.5 w-3.5" />
                      {formatDate(expense.expenseDate)}
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleExpand(expense)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary"
                    >
                      {isExpanded ? "Less" : "Details"}
                      {isExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="mt-3 space-y-2 rounded-xl border border-border bg-background p-3 text-xs">
                      <div className="flex justify-between gap-3">
                        <span className="text-muted-foreground">Created</span>
                        <span className="text-right font-medium text-foreground">
                          {formatDateTime(expense.createdAt)}
                        </span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-muted-foreground">Updated</span>
                        <span className="text-right font-medium text-foreground">
                          {formatDateTime(expense.updatedAt)}
                        </span>
                      </div>
                      {expenseId && (
                        <div className="flex justify-between gap-3">
                          <span className="text-muted-foreground">ID</span>
                          <span className="max-w-[70%] truncate font-mono text-[10px] text-foreground">
                            {expenseId}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-3 border-t border-border bg-muted/20 p-2">
                  <button
                    type="button"
                    onClick={() => openViewModal(expense)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium text-muted-foreground transition hover:bg-background hover:text-foreground"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    View
                  </button>

                  <button
                    type="button"
                    disabled={!canEditExpenses}
                    onClick={() => openEditModal(expense)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium text-primary transition hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Edit className="h-3.5 w-3.5" />
                    Edit
                  </button>

                  <button
                    type="button"
                    disabled={!canDeleteExpenses}
                    onClick={() => openDeleteModal(expense)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit / View Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="flex max-h-[94vh] w-full flex-col overflow-hidden rounded-t-2xl border border-border bg-card shadow-2xl sm:max-w-lg sm:rounded-2xl">
            <ApiErrorAlert error={actionError} />

            <div className="flex items-center justify-between border-b border-border px-4 py-4 sm:px-5">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10">
                  {modalMode === "create" ? (
                    <Plus className="h-4 w-4 text-primary" />
                  ) : modalMode === "edit" ? (
                    <Edit className="h-4 w-4 text-primary" />
                  ) : (
                    <Eye className="h-4 w-4 text-primary" />
                  )}
                </div>
                <div>
                  <h2 className="text-base font-bold text-foreground sm:text-lg">
                    {modalMode === "create"
                      ? "Add Expense"
                      : modalMode === "edit"
                        ? "Edit Expense"
                        : "Expense Details"}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {modalMode === "view"
                      ? "Expense information"
                      : "Enter the expense information below"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => !isSubmitting && setIsModalOpen(false)}
                className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              {modalMode === "view" && selectedExpense ? (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 text-center">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Amount
                    </p>
                    <p className="mt-1 text-3xl font-bold text-primary">
                      {money(selectedExpense.amount)}
                    </p>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-border p-3">
                      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                        Title
                      </p>
                      <p className="mt-1 text-sm font-semibold text-foreground">
                        {selectedExpense.title}
                      </p>
                    </div>

                    <div className="rounded-xl border border-border p-3">
                      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                        Category
                      </p>
                      <span
                        className={`mt-1.5 inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-semibold ${getCategoryColor(
                          selectedExpense.category,
                        )}`}
                      >
                        {getCategoryIcon(selectedExpense.category)}{" "}
                        {selectedExpense.category}
                      </span>
                    </div>

                    <div className="rounded-xl border border-border p-3">
                      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                        Expense Date
                      </p>
                      <p className="mt-1 text-sm font-semibold text-foreground">
                        {formatDate(selectedExpense.expenseDate)}
                      </p>
                    </div>

                    <div className="rounded-xl border border-border p-3">
                      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                        Expense ID
                      </p>
                      <p className="mt-1 truncate font-mono text-xs text-foreground">
                        {getExpenseId(selectedExpense)}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-border bg-muted/30 p-3 text-xs">
                    <div className="flex justify-between gap-3 py-1">
                      <span className="text-muted-foreground">Created</span>
                      <span className="text-right font-medium text-foreground">
                        {formatDateTime(selectedExpense.createdAt)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3 py-1">
                      <span className="text-muted-foreground">
                        Last Updated
                      </span>
                      <span className="text-right font-medium text-foreground">
                        {formatDateTime(selectedExpense.updatedAt)}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <ApiErrorAlert error={actionError} />

                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-foreground">
                      Title <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      name="title"
                      value={formData.title}
                      onChange={handleInputChange}
                      placeholder="e.g. Room 101 AC repair"
                      className={`h-11 w-full rounded-lg border bg-background px-3 text-sm outline-none transition focus:ring-2 focus:ring-primary/30 ${
                        formErrors.title ? "border-red-500" : "border-border"
                      }`}
                    />
                    {formErrors.title && (
                      <p className="mt-1 text-xs text-red-500">
                        {formErrors.title}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-foreground">
                      Amount <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <IndianRupee className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <input
                        type="number"
                        name="amount"
                        value={formData.amount}
                        onChange={handleInputChange}
                        step="0.01"
                        min="0.01"
                        inputMode="decimal"
                        placeholder="0.00"
                        className={`h-11 w-full rounded-lg border bg-background pl-9 pr-3 text-sm outline-none transition focus:ring-2 focus:ring-primary/30 ${
                          formErrors.amount ? "border-red-500" : "border-border"
                        }`}
                      />
                    </div>
                    {formErrors.amount && (
                      <p className="mt-1 text-xs text-red-500">
                        {formErrors.amount}
                      </p>
                    )}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-foreground">
                        Category <span className="text-red-500">*</span>
                      </label>
                      <select
                        name="category"
                        value={formData.category}
                        onChange={handleInputChange}
                        className={`h-11 w-full rounded-lg border bg-background px-3 text-sm outline-none transition focus:ring-2 focus:ring-primary/30 ${
                          formErrors.category
                            ? "border-red-500"
                            : "border-border"
                        }`}
                      >
                        <option value="">Select category</option>
                        {EXPENSE_CATEGORIES.map((category) => (
                          <option key={category} value={category}>
                            {category}
                          </option>
                        ))}
                      </select>
                      {formErrors.category && (
                        <p className="mt-1 text-xs text-red-500">
                          {formErrors.category}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-foreground">
                        Expense Date <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="date"
                        name="expenseDate"
                        value={formData.expenseDate}
                        onChange={handleInputChange}
                        max={getToday()}
                        className={`h-11 w-full rounded-lg border bg-background px-3 text-sm outline-none transition focus:ring-2 focus:ring-primary/30 ${
                          formErrors.expenseDate
                            ? "border-red-500"
                            : "border-border"
                        }`}
                      />
                      {formErrors.expenseDate && (
                        <p className="mt-1 text-xs text-red-500">
                          {formErrors.expenseDate}
                        </p>
                      )}
                    </div>
                  </div>
                </form>
              )}
            </div>

            <div className="border-t border-border bg-muted/20 p-4 sm:px-5">
              {modalMode === "view" ? (
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="w-full rounded-lg border border-border bg-background px-4 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
                >
                  Close
                </button>
              ) : (
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    disabled={isSubmitting}
                    className="rounded-lg border border-border bg-background px-4 py-2.5 text-sm font-medium text-foreground transition hover:bg-muted disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSubmit()}
                    disabled={isSubmitting || isActionPending("handleSubmit")}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-60"
                  >
                    {isSubmitting && (
                      <RefreshCw className="h-4 w-4 animate-spin" />
                    )}
                    {isSubmitting
                      ? modalMode === "edit"
                        ? "Updating..."
                        : "Creating..."
                      : modalMode === "edit"
                        ? "Update Expense"
                        : "Create Expense"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Modal */}
      {isDeleteModalOpen && selectedExpense && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="w-full rounded-t-2xl border border-border bg-card p-5 shadow-2xl sm:max-w-md sm:rounded-2xl sm:p-6">
            <ApiErrorAlert error={actionError} />

            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100">
              <AlertTriangle className="h-6 w-6 text-red-600" />
            </div>

            <h3 className="mt-4 text-center text-lg font-bold text-foreground">
              Delete Expense
            </h3>
            <p className="mt-1 text-center text-sm text-muted-foreground">
              This will remove the expense from active records.
            </p>

            <div className="mt-4 rounded-xl border border-border bg-muted/30 p-4 text-center">
              <p className="font-semibold text-foreground">
                {selectedExpense.title}
              </p>
              <p className="mt-1 text-lg font-bold text-red-600">
                {money(selectedExpense.amount)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {selectedExpense.category} •{" "}
                {formatDate(selectedExpense.expenseDate)}
              </p>
            </div>

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                disabled={isSubmitting}
                className="flex-1 rounded-lg border border-border bg-background px-4 py-2.5 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleDelete()}
                disabled={isSubmitting || isActionPending("handleDelete")}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {isSubmitting ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                {isSubmitting ? "Deleting..." : "Delete Expense"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
