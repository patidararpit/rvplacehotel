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
import {
  create_update,
  delete_coprate,
  get_coprate_detail,
  server_post_json,
  verify_gstin,
} from "@/services/Serviceconnection";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  CalendarDays,
  Check,
  CreditCard,
  Eye,
  FileText,
  IndianRupee,
  Mail,
  MapPin,
  MoreVertical,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

export const Route = createFileRoute("/app/corporate/")({
  component: RouteComponent,
});

// ─── Types (backend ke according) ──────────────────────────────

interface Customer {
  _id: string;
  hotelId?: string;
  branchId?: string;
  name?: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  [key: string]: unknown;
}

interface Company {
  _id: string;
  name: string;
  gstin: string;
  contactPerson: string;
  phone: string;
  email: string;
  address?: string;
  legalName?: string;
  tradeName?: string;
  registrationDate?: string;
  state?: string;
  stateCode?: string;
  taxpayerType?: string;
  billingCycle: number;
  status: "ACTIVE" | "INACTIVE";
  outstanding?: number;
  deleteFlag?: string;
  createdAt?: string;
  updatedAt?: string;
  customers?: Customer[];
  hotelId?: string;
  branchId?: string;
}

interface CompanyFormData {
  name: string;
  gstin: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  legalName: string;
  tradeName: string;
  registrationDate: string;
  state: string;
  stateCode: string;
  taxpayerType: string;
  billingCycle: number | "";
}

// ─── Helpers ────────────────────────────────────────────────────

const BILLING_CYCLE_OPTIONS = [7, 15, 30];

const getBillingCycleLabel = (cycle: number): string => {
  return `${cycle} ${cycle === 1 ? "Day" : "Days"}`;
};

function RouteComponent() {
  const scheduleTimeout = useSafeTimeout();
  const showToast = useCallback(
    (message: string, type: "success" | "error" = "success") => {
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

  const navigate = useNavigate();
  // ─── State ──────────────────────────────────────────────────

  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);
  const [viewCompany, setViewCompany] = useState<Company | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [gstVerifying, setGstVerifying] = useState(false);
  const [gstVerified, setGstVerified] = useState(false);
  const [gstVerificationMessage, setGstVerificationMessage] = useState("");
  const [formData, setFormData] = useState<CompanyFormData>({
    name: "",
    gstin: "",
    contactPerson: "",
    phone: "",
    email: "",
    address: "",
    legalName: "",
    tradeName: "",
    registrationDate: "",
    state: "",
    stateCode: "",
    taxpayerType: "",
    billingCycle: 30,
  });

  const [deleteTarget, setDeleteTarget] = useState<Company | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [toast, setToast] = useState<{
    show: boolean;
    message: string;
    type: "success" | "error";
  }>({ show: false, message: "", type: "success" });

  // ─── FETCH COMPANIES ────────────────────────────────────────

  const fetchCompanies = useCallback(
    async (isRefresh: boolean = false, background = false) => {
      const request = startRequest("fetchCompanies");
      clearActionError();

      try {
        if (isRefresh && !background) setRefreshing(true);
        else if (!background) setLoading(true);

        const branchId = localStorage.getItem("branch-id");
        const hotelId = localStorage.getItem("hotel-id");

        const payload: Record<string, string> = {};
        if (branchId) payload.branch_id = branchId;
        if (hotelId) payload.hotel_id = hotelId;

        const response = await server_post_json(get_coprate_detail, payload, {
          signal: request.signal,
          cache: isRefresh ? "reload" : "default",
        });
        if (!request.isCurrent()) return;

        if (response?.data?.success) {
          const companiesData = response.data.data;
          const companiesArray = Array.isArray(companiesData)
            ? companiesData
            : [];
          setCompanies(companiesArray);
        } else {
          showToast(
            response?.data?.message || "Failed to fetch companies",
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
    fetchCompanies(false, true);
  });

  useEffect(() => {
    fetchCompanies();
  }, [fetchCompanies]);

  // ─── FILTER ─────────────────────────────────────────────────

  const filteredCompanies = companies.filter((company) => {
    const query = search.toLowerCase();
    return (
      company.name?.toLowerCase().includes(query) ||
      company.gstin?.toLowerCase().includes(query) ||
      company.contactPerson?.toLowerCase().includes(query) ||
      company.phone?.includes(query)
    );
  });

  const totalOutstanding = companies.reduce(
    (sum, company) => sum + (company.outstanding || 0),
    0,
  );

  const activeCompanies = companies.filter(
    (company) => company.status === "ACTIVE",
  ).length;

  // ─── OPEN MODALS ────────────────────────────────────────────
  const openCreateModal = () => {
    setEditingCompany(null);
    setFormData({
      name: "",
      gstin: "",
      contactPerson: "",
      phone: "",
      email: "",
      address: "",
      legalName: "",
      tradeName: "",
      registrationDate: "",
      state: "",
      stateCode: "",
      taxpayerType: "",
      billingCycle: 30,
    });
    setGstVerified(false);
    setGstVerificationMessage("");
    clearActionError();
    setShowModal(true);
  };

  const openEditModal = (company: Company) => {
    setEditingCompany(company);
    setFormData({
      name: company.name || "",
      gstin: company.gstin || "",
      contactPerson: company.contactPerson || "",
      phone: company.phone || "",
      email: company.email || "",
      address: company.address || "",
      legalName: company.legalName || "",
      tradeName: company.tradeName || "",
      registrationDate: company.registrationDate || "",
      state: company.state || "",
      stateCode: company.stateCode || "",
      taxpayerType: company.taxpayerType || "",
      billingCycle: Number(company.billingCycle) || 30,
    });
    setGstVerified(!!company.gstin);
    setGstVerificationMessage(company.gstin ? "Saved GSTIN" : "");
    clearActionError();
    setShowModal(true);
  };

  const handleVerifyGST = async () => {
    const request = startRequest("handleVerifyGST");
    clearActionError();

    const gstin = String(formData.gstin || "")
      .trim()
      .toUpperCase();

    if (!gstin) {
      setGstVerified(false);
      setGstVerificationMessage("Please enter GST number");
      showToast("Please enter GST number", "error");
      return;
    }

    const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

    if (!gstRegex.test(gstin)) {
      setGstVerified(false);
      setGstVerificationMessage("Invalid GSTIN format");
      showToast("Invalid GSTIN format", "error");
      return;
    }

    try {
      setGstVerifying(true);
      setGstVerified(false);
      setGstVerificationMessage("");

      const response = await server_post_json(
        verify_gstin,
        {
          gstin,
        },
        { signal: request.signal },
      );
      if (!request.isCurrent()) return;

      const apiResponse = response?.data;

      if (!apiResponse?.success) {
        throw new Error(apiResponse?.message || "GSTIN verification failed");
      }

      const result =
        apiResponse?.data?.data ||
        apiResponse?.data?.result ||
        apiResponse?.data ||
        apiResponse?.result ||
        {};

      const status = String(
        result?.status || result?.gstStatus || result?.gst_status || "",
      )
        .trim()
        .toUpperCase();

      const verified =
        result?.verified === true ||
        result?.isVerified === true ||
        result?.is_verified === true ||
        status === "ACTIVE";

      const invalidStatuses = [
        "CANCELLED",
        "CANCELED",
        "INACTIVE",
        "SUSPENDED",
        "REJECTED",
        "EXPIRED",
      ];

      if (invalidStatuses.includes(status)) {
        throw new Error(`GSTIN status: ${status}`);
      }

      const hasVerificationFlag =
        typeof result?.verified === "boolean" ||
        typeof result?.isVerified === "boolean" ||
        typeof result?.is_verified === "boolean";

      if (
        hasVerificationFlag &&
        !(
          result?.verified === true ||
          result?.isVerified === true ||
          result?.is_verified === true
        )
      ) {
        throw new Error(result?.message || "GSTIN verification failed");
      }

      const legalName = String(
        result?.legalName ||
          result?.legal_name ||
          result?.companyLegalName ||
          result?.company_legal_name ||
          result?.legalBusinessName ||
          result?.name ||
          "",
      ).trim();

      const tradeName = String(
        result?.tradeName ||
          result?.trade_name ||
          result?.companyTradeName ||
          result?.company_trade_name ||
          "",
      ).trim();

      const registrationDate = String(
        result?.registrationDate ||
          result?.registration_date ||
          result?.dateOfRegistration ||
          result?.date_of_registration ||
          "",
      )
        .trim()
        .slice(0, 10);

      const state = String(
        result?.state ||
          result?.stateName ||
          result?.state_name ||
          result?.principalPlaceOfBusiness?.state ||
          "",
      ).trim();

      const stateCode = String(
        result?.stateCode ||
          result?.state_code ||
          result?.gstStateCode ||
          result?.gst_state_code ||
          gstin.slice(0, 2),
      ).trim();

      const taxpayerType = String(
        result?.taxpayerType ||
          result?.taxpayer_type ||
          result?.taxpayerTypeDesc ||
          result?.taxpayer_type_desc ||
          "",
      ).trim();

      const rawAddress =
        result?.address ||
        result?.principalPlaceOfBusiness?.address ||
        result?.principalPlaceOfBusiness ||
        result?.pradr?.addr ||
        "";

      let address = "";

      if (typeof rawAddress === "string") {
        address = rawAddress.trim();
      } else if (rawAddress && typeof rawAddress === "object") {
        address = [
          rawAddress.fullAddress,
          rawAddress.address,
          rawAddress.buildingName,
          rawAddress.building_name,
          rawAddress.buildingNumber,
          rawAddress.building_number,
          rawAddress.street,
          rawAddress.streetName,
          rawAddress.street_name,
          rawAddress.locality,
          rawAddress.location,
          rawAddress.district,
          rawAddress.city,
          rawAddress.state,
          rawAddress.pincode,
          rawAddress.pinCode,
          rawAddress.zip,
        ]
          .filter(
            (value) => typeof value === "string" && value.trim().length > 0,
          )
          .filter((value, index, array) => array.indexOf(value) === index)
          .join(", ");
      }

      setFormData((prev) => ({
        ...prev,
        gstin,
        name: prev.name.trim() || tradeName || legalName || "",
        legalName,
        tradeName,
        registrationDate,
        state,
        stateCode,
        taxpayerType,
        address: prev.address.trim() ? prev.address : address,
      }));

      setGstVerified(true);

      const successMessage = legalName
        ? `Verified: ${legalName}`
        : "GSTIN verified successfully";

      setGstVerificationMessage(successMessage);
      showToast(successMessage, "success");
    } catch (error: unknown) {
      if (!request.isCurrent()) return;

      if (normalizeApiError(error).kind === "cancelled") return;
      reportActionError(error);

      logClientError("Dashboard operation failed", error);

      setGstVerified(false);

      const message = getApiErrorMessage(error, "GSTIN verification failed");

      setGstVerificationMessage(message);
      showToast(
        getApiErrorMessage(
          error,
          "Unable to complete this request. Please try again.",
        ),
        "error",
      );
    } finally {
      if (request.isCurrent()) {
        setGstVerifying(false);
      }
    }
  };

  // ─── SAVE (CREATE / UPDATE) ─────────────────────────────────

  const handleSave = async () => {
    return runAction("handleSave", async () => {
      if (!formData.name.trim()) {
        showToast("Company name is required", "error");
        return;
      }
      if (!formData.contactPerson.trim()) {
        showToast("Contact person is required", "error");
        return;
      }
      if (
        !Number.isInteger(Number(formData.billingCycle)) ||
        Number(formData.billingCycle) < 1 ||
        Number(formData.billingCycle) > 365
      ) {
        showToast("Billing cycle must be between 1 and 365 days", "error");
        return;
      }

      try {
        setIsSaving(true);

        const branchId = localStorage.getItem("branch-id");
        const hotelId = localStorage.getItem("hotel-id");

        const payload: Record<string, unknown> = {
          name: formData.name.trim(),
          gstin: formData.gstin.trim().toUpperCase(),
          contactPerson: formData.contactPerson.trim(),
          phone: formData.phone.trim(),
          email: formData.email.trim().toLowerCase(),
          address: formData.address.trim(),
          legalName: formData.legalName.trim(),
          tradeName: formData.tradeName.trim(),
          registrationDate: formData.registrationDate,
          state: formData.state.trim(),
          stateCode: formData.stateCode.trim(),
          taxpayerType: formData.taxpayerType.trim(),
          billingCycle: Number(formData.billingCycle),
        };

        if (branchId) payload.branch_id = branchId;
        if (hotelId) payload.hotel_id = hotelId;

        if (editingCompany?._id) {
          payload.company_id = editingCompany._id;
        }

        const response = await server_post_json(create_update, payload);

        if (response?.data?.success) {
          showToast(
            editingCompany
              ? "Company updated successfully"
              : "Company created successfully",
            "success",
          );
          setShowModal(false);
          fetchCompanies(true);
        } else {
          showToast(response?.data?.message || "Operation failed", "error");
        }
      } catch (error) {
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
        setIsSaving(false);
      }
    });
  };

  // ─── DELETE ─────────────────────────────────────────────────

  const openDeleteDialog = (company: Company) => {
    setDeleteTarget(company);
  };

  const confirmDelete = async () => {
    return runAction("confirmDelete", async () => {
      if (!deleteTarget) return;

      try {
        setIsDeleting(true);

        const branchId = localStorage.getItem("branch-id");
        const hotelId = localStorage.getItem("hotel-id");

        const params = new URLSearchParams();
        params.append("company_id", deleteTarget._id);
        if (branchId) params.append("branch_id", branchId);
        if (hotelId) params.append("hotel_id", hotelId);

        const response = await server_post_json(
          `${delete_coprate}?${params.toString()}`,
          {},
        );

        if (response?.data?.success) {
          showToast(`"${deleteTarget.name}" deleted successfully`, "success");
          setDeleteTarget(null);
          fetchCompanies(true);
        } else {
          showToast(
            response?.data?.message || "Failed to delete company",
            "error",
          );
        }
      } catch (error) {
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
        setIsDeleting(false);
      }
    });
  };

  const formatCurrency = (amount: number) => {
    return `₹${amount.toLocaleString("en-IN")}`;
  };
  const goToCustomers = (roomId: string) => {
    if (typeof window !== "undefined") {
      sessionStorage.setItem("lastActiveSidebarPath", "/app/customers");
    }
    navigate({ to: "/app/customers", search: { roomId } });
  };
  // ─── LOADING SKELETON ───────────────────────────────────────

  if (loading) {
    return (
      <div className="mx-auto">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-48 mb-6"></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 bg-gray-200 rounded-2xl"></div>
            ))}
          </div>
          <div className="bg-card rounded-2xl border border-border p-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-12 bg-gray-200 rounded mb-2"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ─── RENDER ─────────────────────────────────────────────────

  return (
    <div className="">
      <ApiErrorAlert error={actionError} />

      {/* Toast Notification */}
      {toast.show && (
        <div
          className={`fixed top-4 right-4 z-[60] p-4 rounded-xl shadow-xl flex items-center gap-3 min-w-[300px] border ${
            toast.type === "success"
              ? "bg-green-50 border-green-200"
              : "bg-red-50 border-red-200"
          }`}
        >
          <div
            className={`p-1 rounded-full ${
              toast.type === "success" ? "bg-green-100" : "bg-red-100"
            }`}
          >
            {toast.type === "success" ? (
              <Check className="w-5 h-5 text-green-600" />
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
      <div className="mb-7 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <Building2 size={22} />
            </div>

            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Corporate
              </h1>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Manage corporate companies and their billing accounts
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <button
            onClick={() => fetchCompanies(true)}
            disabled={refreshing}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold text-foreground shadow-sm transition-all hover:bg-gray-50 disabled:opacity-60"
          >
            <RefreshCw
              className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            onClick={openCreateModal}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:bg-primary/90 hover:shadow-md"
          >
            <Plus size={18} />
            Add Company
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Companies"
          value={companies.length}
          icon={<Building2 size={20} />}
          description="Registered corporate accounts"
          accent="primary"
        />
        <StatCard
          title="Active Companies"
          value={activeCompanies}
          icon={<Users size={20} />}
          description="Currently active accounts"
          accent="green"
        />
        <StatCard
          title="Outstanding"
          value={formatCurrency(totalOutstanding)}
          icon={<IndianRupee size={20} />}
          description="Total pending amount"
          accent="red"
        />
        <StatCard
          title="Billing Cycles"
          value="Custom"
          icon={<CalendarDays size={20} />}
          description="1–365 days supported"
          accent="yellow"
        />
      </div>

      {/* Main Card */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        {/* Toolbar */}
        <div className="flex flex-col gap-4 border-b border-border p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Corporate Companies
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {filteredCompanies.length} companies found
            </p>
          </div>

          <div className="relative w-full lg:w-80">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="text"
              placeholder="Search company, GSTIN, contact..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-10 w-full rounded-xl border border-border bg-card pl-10 pr-4 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/30"
            />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px]">
            <thead>
              <tr className="border-b border-border bg-gray-50 text-left">
                <th className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Company
                </th>
                <th className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Contact
                </th>
                <th className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Customers
                </th>
                <th className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Billing Cycle
                </th>
                <th className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Outstanding
                </th>
                <th className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Status
                </th>
                <th className="px-5 py-3.5 text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Actions
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-border">
              {filteredCompanies.length > 0 ? (
                filteredCompanies.map((company) => {
                  const outstanding = company.outstanding || 0;
                  const isActive = company.status === "ACTIVE";
                  const customerCount = company.customers?.length || 0;

                  return (
                    <tr
                      key={company._id}
                      className="transition-colors hover:bg-gray-50"
                    >
                      {/* Company */}
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                            <Building2 size={18} />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-foreground">
                              {company.name}
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">
                              GSTIN: {company.gstin || "Not Added"}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Contact */}
                      <td className="px-5 py-4">
                        <p className="text-sm font-medium text-foreground">
                          {company.contactPerson || "-"}
                        </p>
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Phone size={12} />
                          {company.phone || "No phone"}
                        </div>
                      </td>

                      {/* Customers */}
                      <td className="px-5 py-4">
                        {customerCount > 0 ? (
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-blue-500/10 px-2.5 py-1.5 text-xs font-semibold text-blue-600">
                            <Users size={13} />
                            {customerCount} Customer
                            {customerCount > 1 ? "s" : ""}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-gray-100 px-2.5 py-1.5 text-xs font-medium text-gray-500">
                            No customer added
                          </span>
                        )}
                      </td>

                      {/* Billing Cycle */}
                      <td className="px-5 py-4">
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-primary/10 px-2.5 py-1.5 text-xs font-semibold text-primary">
                          <CalendarDays size={13} />
                          {getBillingCycleLabel(company.billingCycle)}
                        </span>
                      </td>

                      {/* Outstanding */}
                      <td className="px-5 py-4">
                        <p
                          className={`text-sm font-bold ${
                            outstanding > 0 ? "text-red-600" : "text-green-600"
                          }`}
                        >
                          {formatCurrency(outstanding)}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {outstanding > 0 ? "Pending" : "Clear"}
                        </p>
                      </td>

                      {/* Status */}
                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                            isActive
                              ? "bg-green-500/10 text-green-600"
                              : "bg-gray-100 text-gray-500"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              isActive ? "bg-green-500" : "bg-gray-400"
                            }`}
                          />
                          {isActive ? "Active" : "Inactive"}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => setViewCompany(company)}
                            title="View company"
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-600 transition-all hover:bg-gray-100 hover:text-foreground"
                          >
                            <Eye size={17} />
                          </button>

                          <button
                            onClick={() => openEditModal(company)}
                            title="Edit company"
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-primary transition-all hover:bg-primary/10"
                          >
                            <Pencil size={16} />
                          </button>

                          <button
                            onClick={() => openDeleteDialog(company)}
                            title="Delete company"
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-600 transition-all hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 size={16} />
                          </button>

                          <button
                            title="More options"
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-all hover:bg-gray-100 hover:text-foreground"
                          >
                            <MoreVertical size={17} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="px-5 py-16 text-center">
                    <div className="mx-auto flex max-w-sm flex-col items-center">
                      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-gray-100 text-gray-400">
                        <Building2 size={22} />
                      </div>
                      <h3 className="font-semibold text-foreground">
                        No companies found
                      </h3>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Try another search or add a new corporate company.
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
            <ApiErrorAlert error={actionError} />

            {/* Header */}
            <div className="flex items-center justify-between border-b border-border px-6 py-5">
              <div>
                <h2 className="text-lg font-bold text-foreground">
                  {editingCompany ? "Edit Company" : "Add Corporate Company"}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Add company details for corporate billing
                </p>
              </div>
              <button
                onClick={() => setShowModal(false)}
                disabled={isSaving}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-all hover:bg-gray-100 hover:text-foreground disabled:opacity-50"
              >
                <X size={19} />
              </button>
            </div>

            {/* Body */}
            <div className="max-h-[65vh] overflow-y-auto px-6 py-6">
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <FormInput
                  label="Company Name"
                  required
                  placeholder="Enter company name"
                  value={formData.name}
                  onChange={(value) =>
                    setFormData((prev) => ({ ...prev, name: value }))
                  }
                  icon={<Building2 size={16} />}
                />

                {/* GSTIN + Verify */}
                <div>
                  <label className="mb-2 block text-sm font-semibold text-foreground">
                    GSTIN
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                        <FileText size={16} />
                      </span>
                      <input
                        type="text"
                        value={formData.gstin}
                        onChange={(e) => {
                          const value = e.target.value
                            .toUpperCase()
                            .replace(/\s/g, "")
                            .slice(0, 15);
                          setFormData((prev) => ({ ...prev, gstin: value }));
                          if (gstVerified) {
                            setGstVerified(false);
                            setGstVerificationMessage("");
                          }
                        }}
                        maxLength={15}
                        placeholder="Enter GSTIN"
                        className={`h-11 w-full rounded-xl border bg-card pl-10 pr-4 text-sm outline-none transition focus:ring-2 focus:ring-primary/30 ${
                          gstVerified
                            ? "border-green-500 bg-green-50"
                            : "border-border"
                        }`}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleVerifyGST}
                      disabled={
                        gstVerifying || formData.gstin.trim().length !== 15
                      }
                      className="h-11 shrink-0 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground flex items-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
                    >
                      {gstVerifying ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          Verifying...
                        </>
                      ) : gstVerified ? (
                        <>
                          <Check className="w-4 h-4" />
                          Verified
                        </>
                      ) : (
                        "Verify"
                      )}
                    </button>
                  </div>

                  {gstVerificationMessage ? (
                    <p
                      className={`mt-1.5 text-xs flex items-center gap-1 ${
                        gstVerified ? "text-green-600" : "text-red-500"
                      }`}
                    >
                      {gstVerified ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <AlertCircle className="w-3 h-3" />
                      )}
                      {gstVerificationMessage}
                    </p>
                  ) : (
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      Enter 15-character GSTIN and press Verify
                    </p>
                  )}
                </div>

                <FormInput
                  label="Contact Person"
                  required
                  placeholder="Enter contact person"
                  value={formData.contactPerson}
                  onChange={(value) =>
                    setFormData((prev) => ({ ...prev, contactPerson: value }))
                  }
                  icon={<Users size={16} />}
                />

                <FormInput
                  label="Mobile Number"
                  placeholder="+91 XXXXX XXXXX"
                  value={formData.phone}
                  onChange={(value) =>
                    setFormData((prev) => ({ ...prev, phone: value }))
                  }
                  icon={<Phone size={16} />}
                />

                <FormInput
                  label="Email"
                  placeholder="accounts@company.com"
                  value={formData.email}
                  onChange={(value) =>
                    setFormData((prev) => ({ ...prev, email: value }))
                  }
                  icon={<Mail size={16} />}
                />

                <FormInput
                  label="Address"
                  placeholder="Company billing address"
                  value={formData.address}
                  onChange={(value) =>
                    setFormData((prev) => ({ ...prev, address: value }))
                  }
                  icon={<MapPin size={16} />}
                />

                {/* GST verified business details */}
                <div className="md:col-span-2 rounded-xl border border-border bg-muted/20 p-4">
                  <div className="mb-3">
                    <h3 className="text-sm font-semibold text-foreground">
                      GST Business Details
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      These details are automatically populated after successful
                      GST verification and cannot be edited manually.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 opacity-40">
                    <FormInput
                      label="Legal Name"
                      placeholder="Auto-filled from GST API"
                      value={formData.legalName}
                      onChange={() => {
                        /* No additional action is required. */
                      }}
                      readOnly
                      icon={<Building2 size={16} />}
                    />

                    <FormInput
                      label="Trade Name"
                      placeholder="Auto-filled from GST API"
                      value={formData.tradeName}
                      onChange={() => {
                        /* No additional action is required. */
                      }}
                      readOnly
                      icon={<Building2 size={16} />}
                    />

                    <FormInput
                      label="Registration Date"
                      placeholder="Auto-filled from GST API"
                      value={formData.registrationDate}
                      onChange={() => {
                        /* No additional action is required. */
                      }}
                      readOnly
                      icon={<CalendarDays size={16} />}
                    />

                    <FormInput
                      label="State"
                      placeholder="Auto-filled from GST API"
                      value={formData.state}
                      onChange={() => {
                        /* No additional action is required. */
                      }}
                      readOnly
                      icon={<MapPin size={16} />}
                    />

                    <FormInput
                      label="State Code"
                      placeholder="Auto-filled from GST API"
                      value={formData.stateCode}
                      onChange={() => {
                        /* No additional action is required. */
                      }}
                      readOnly
                      icon={<FileText size={16} />}
                    />

                    <FormInput
                      label="Taxpayer Type"
                      placeholder="Auto-filled from GST API"
                      value={formData.taxpayerType}
                      onChange={() => {
                        /* No additional action is required. */
                      }}
                      readOnly
                      icon={<FileText size={16} />}
                    />
                  </div>
                </div>

                {/* Billing Cycle */}
                <div className="md:col-span-2">
                  <label className="mb-2 block text-sm font-semibold text-foreground">
                    Billing Cycle
                  </label>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {BILLING_CYCLE_OPTIONS.map((cycle) => (
                      <button
                        key={cycle}
                        type="button"
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            billingCycle: cycle,
                          }))
                        }
                        className={`rounded-xl border px-4 py-3 text-sm font-semibold transition-all ${
                          formData.billingCycle === cycle
                            ? "border-primary bg-primary text-primary-foreground shadow-sm"
                            : "border-border bg-card text-foreground hover:border-primary/40 hover:bg-primary/5"
                        }`}
                      >
                        {getBillingCycleLabel(cycle)}
                      </button>
                    ))}
                  </div>
                  <div className="mt-4">
                    <label className="mb-2 block text-sm font-semibold text-foreground">
                      Custom Billing Days
                    </label>

                    <input
                      type="number"
                      min={1}
                      max={365}
                      step={1}
                      value={formData.billingCycle ?? ""}
                      onChange={(e) => {
                        const value = e.target.value;
                        setFormData((prev) => ({
                          ...prev,
                          billingCycle: value === "" ? "" : Number(value),
                        }));
                      }}
                      onBlur={() => {
                        setFormData((prev) => {
                          const value = Number(prev.billingCycle);
                          return {
                            ...prev,
                            billingCycle:
                              prev.billingCycle === "" ||
                              !Number.isInteger(value) ||
                              value < 1 ||
                              value > 365
                                ? 30
                                : value,
                          };
                        });
                      }}
                      placeholder="Enter days (1–365)"
                      className="h-11 w-full rounded-xl border border-border bg-card px-4 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30"
                    />
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      Choose 7, 15, 30 days or enter any custom cycle from 1 to
                      365 days (including 1 day).
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-3 border-t border-border bg-gray-50 px-6 py-4">
              <button
                onClick={() => setShowModal(false)}
                disabled={isSaving}
                className="h-10 rounded-xl bg-gray-100 px-5 text-sm font-semibold text-foreground transition-all hover:bg-gray-200 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={isSaving || isActionPending("handleSave")}
                className="h-10 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:bg-primary/90 hover:shadow-md disabled:opacity-70 flex items-center justify-center gap-2 min-w-[140px]"
              >
                {isSaving ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    {editingCompany ? "Updating..." : "Saving..."}
                  </>
                ) : editingCompany ? (
                  "Update Company"
                ) : (
                  "Save Company"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View Company Modal */}
      {viewCompany && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-5 backdrop-blur-sm">
          <div className="flex w-full max-w-3xl max-h-[90vh] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
            <ApiErrorAlert error={actionError} />

            {/* Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-border bg-card px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                  Corporate Account
                </p>
                <h2 className="mt-1 truncate text-lg font-bold text-foreground sm:text-xl">
                  {viewCompany.name}
                </h2>
              </div>

              <button
                onClick={() => setViewCompany(null)}
                className="ml-3 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
              >
                <X size={19} />
              </button>
            </div>

            {/* Scrollable Content */}
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <DetailRow
                  icon={<FileText size={17} />}
                  label="GSTIN"
                  value={viewCompany.gstin || "Not Added"}
                  color="primary"
                />

                <DetailRow
                  icon={<Building2 size={17} />}
                  label="Legal Name"
                  value={viewCompany.legalName || "Not Added"}
                  color="blue"
                />

                <DetailRow
                  icon={<Building2 size={17} />}
                  label="Trade Name"
                  value={viewCompany.tradeName || "Not Added"}
                  color="green"
                />

                <DetailRow
                  icon={<CalendarDays size={17} />}
                  label="Registration Date"
                  value={viewCompany.registrationDate || "Not Added"}
                  color="yellow"
                />

                <DetailRow
                  icon={<MapPin size={17} />}
                  label="State"
                  value={viewCompany.state || "Not Added"}
                  color="red"
                />

                <DetailRow
                  icon={<FileText size={17} />}
                  label="State Code"
                  value={viewCompany.stateCode || "Not Added"}
                  color="primary"
                />

                <DetailRow
                  icon={<FileText size={17} />}
                  label="Taxpayer Type"
                  value={viewCompany.taxpayerType || "Not Added"}
                  color="blue"
                />

                <DetailRow
                  icon={<Users size={17} />}
                  label="Contact Person"
                  value={viewCompany.contactPerson || "Not Added"}
                  color="green"
                />

                <DetailRow
                  icon={<Phone size={17} />}
                  label="Mobile"
                  value={viewCompany.phone || "Not Added"}
                  color="yellow"
                />

                <DetailRow
                  icon={<Mail size={17} />}
                  label="Email"
                  value={viewCompany.email || "Not Added"}
                  color="blue"
                />

                <div className="sm:col-span-2">
                  <DetailRow
                    icon={<MapPin size={17} />}
                    label="Address"
                    value={viewCompany.address || "Not Added"}
                    color="red"
                  />
                </div>

                <div className="sm:col-span-2">
                  <DetailRow
                    icon={<CalendarDays size={17} />}
                    label="Billing Cycle"
                    value={getBillingCycleLabel(viewCompany.billingCycle)}
                    color="primary"
                  />
                </div>

                {/* Outstanding Amount */}
                <div className="rounded-xl border border-border bg-muted/40 p-4 sm:col-span-2">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-muted-foreground">
                        Outstanding Amount
                      </p>
                      <p
                        className={`mt-1 text-xl font-bold ${
                          (viewCompany.outstanding || 0) > 0
                            ? "text-red-600"
                            : "text-green-600"
                        }`}
                      >
                        {formatCurrency(viewCompany.outstanding || 0)}
                      </p>
                    </div>

                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-card text-primary shadow-sm">
                      <CreditCard size={20} />
                    </div>
                  </div>
                </div>

                {/* Customers Section */}
                <div className="sm:col-span-2 mt-2">
                  <div className="rounded-xl border border-border bg-muted/20 p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-semibold text-foreground">
                          Linked Customers
                        </h3>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Customers associated with this corporate account
                        </p>
                      </div>
                      {viewCompany.customers &&
                        viewCompany.customers.length > 0 && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/10 px-2.5 py-1 text-xs font-semibold text-blue-600">
                            <Users size={12} />
                            {viewCompany.customers.length}
                          </span>
                        )}
                    </div>

                    {viewCompany.customers &&
                    viewCompany.customers.length > 0 ? (
                      <div className="space-y-3">
                        {viewCompany.customers.map((customer, index) => (
                          <div
                            key={customer._id || index}
                            className="rounded-lg border border-border bg-card p-3.5"
                            onClick={() => goToCustomers(customer._id)}
                          >
                            <div className="flex items-start gap-3">
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600">
                                <Users size={16} />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-semibold text-foreground">
                                  {customer.name ||
                                    customer.contactPerson ||
                                    `Customer #${index + 1}`}
                                </p>
                                <div className="mt-1.5 space-y-1 text-xs text-muted-foreground">
                                  {customer._id && (
                                    <p>
                                      <span className="font-medium">ID:</span>{" "}
                                      {customer._id}
                                    </p>
                                  )}
                                  {customer.phone && (
                                    <p className="flex items-center gap-1.5">
                                      <Phone size={11} />
                                      {customer.phone}
                                    </p>
                                  )}
                                  {customer.email && (
                                    <p className="flex items-center gap-1.5">
                                      <Mail size={11} />
                                      {customer.email}
                                    </p>
                                  )}
                                  {customer.contactPerson && customer.name && (
                                    <p>Contact: {customer.contactPerson}</p>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center py-6 text-center">
                        <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-gray-100 text-gray-400">
                          <Users size={18} />
                        </div>
                        <p className="text-sm font-medium text-foreground">
                          No customer added
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          No customers are linked to this corporate company yet.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="shrink-0 border-t border-border bg-muted/30 px-5 py-3 sm:px-6">
              <button
                onClick={() => setViewCompany(null)}
                className="h-10 w-full rounded-xl bg-primary text-sm font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
            <ApiErrorAlert error={actionError} />

            <div className="p-6">
              <div className="flex items-center justify-center w-12 h-12 bg-red-100 rounded-full mx-auto mb-4">
                <AlertTriangle className="w-6 h-6 text-red-600" />
              </div>

              <h3 className="text-lg font-bold text-foreground text-center mb-2">
                Delete Company
              </h3>

              <p className="text-sm text-muted-foreground text-center mb-1">
                Are you sure you want to delete
              </p>
              <p className="text-sm font-semibold text-foreground text-center mb-6">
                "{deleteTarget.name}"?
              </p>
              <p className="text-xs text-muted-foreground text-center mb-6">
                This action cannot be undone.
              </p>

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  onClick={confirmDelete}
                  disabled={isDeleting || isActionPending("confirmDelete")}
                  className="flex-1 h-10 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white transition-all hover:bg-red-700 disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {isDeleting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Deleting...
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4" />
                      Delete Company
                    </>
                  )}
                </button>

                <button
                  onClick={() => setDeleteTarget(null)}
                  disabled={isDeleting}
                  className="flex-1 h-10 rounded-xl bg-gray-100 px-4 text-sm font-semibold text-foreground transition-all hover:bg-gray-200 disabled:opacity-60"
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

// ─── Sub Components ────────────────────────────────────────────

function StatCard({
  title,
  value,
  icon,
  description,
  accent = "primary",
}: {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  description: string;
  accent?: "primary" | "green" | "red" | "yellow" | "blue";
}) {
  const accentStyles: Record<string, string> = {
    primary: "bg-primary/10 text-primary",
    green: "bg-green-500/10 text-green-600",
    red: "bg-red-500/10 text-red-600",
    yellow: "bg-yellow-500/10 text-yellow-600",
    blue: "bg-blue-500/10 text-blue-600",
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-sm transition-all hover:shadow-md">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{title}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-foreground">
            {value}
          </p>
        </div>
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-xl ${
            accentStyles[accent] || accentStyles.primary
          }`}
        >
          {icon}
        </div>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">{description}</p>
    </div>
  );
}

function FormInput({
  label,
  required,
  placeholder,
  value,
  onChange,
  icon,
  readOnly = false,
}: {
  label: string;
  required?: boolean;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  icon: React.ReactNode;
  readOnly?: boolean;
}) {
  return (
    <div>
      <label className="mb-2 block text-sm font-semibold text-foreground">
        {label}
        {required && <span className="ml-1 text-red-500">*</span>}
      </label>
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
          {icon}
        </span>
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          readOnly={readOnly}
          className={`h-11 w-full rounded-xl border border-border bg-card pl-10 pr-4 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/30 ${
            readOnly ? "cursor-not-allowed opacity-70" : ""
          }`}
        />
      </div>
    </div>
  );
}

function DetailRow({
  icon,
  label,
  value,
  color = "primary",
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  color?: "primary" | "green" | "red" | "yellow" | "blue";
}) {
  const colorStyles: Record<string, string> = {
    primary: "bg-primary/10 text-primary",
    green: "bg-green-500/10 text-green-600",
    red: "bg-red-500/10 text-red-600",
    yellow: "bg-yellow-500/10 text-yellow-600",
    blue: "bg-blue-500/10 text-blue-600",
  };

  return (
    <div className="flex items-center gap-3 rounded-xl border border-border p-3.5 transition-all hover:bg-gray-50">
      <div
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
          colorStyles[color] || colorStyles.primary
        }`}
      >
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="mt-0.5 truncate text-sm font-semibold text-foreground">
          {value}
        </p>
      </div>
    </div>
  );
}
