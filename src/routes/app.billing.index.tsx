import { useReadCacheRefresh } from "@/hooks/useReadCacheRefresh";
import { ApiErrorAlert } from "@/components/ApiErrorAlert";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useLatestRequest } from "@/hooks/useLatestRequest";
import {
  getApiErrorMessage,
  logClientError,
  normalizeApiError,
} from "@/lib/api-error";
// src/routes/app/billing/index.tsx
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  bill_create_update,
  bill_get_list,
  server_post_json,
} from "@/services/Serviceconnection";
import { createFileRoute } from "@tanstack/react-router";
import {
  differenceInDays,
  format,
  formatDistanceToNow,
  isToday,
  isYesterday,
} from "date-fns";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Briefcase,
  Building2,
  Calendar,
  CalendarClock,
  CreditCard as CardIcon,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Filter,
  Gift,
  Hash,
  Home,
  IndianRupee,
  Landmark,
  Loader2,
  Mail,
  MapPin,
  Minus,
  MoreVertical,
  Package,
  Phone,
  Receipt,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Tag,
  Timer,
  TrendingDown,
  TrendingUp,
  User,
  UserCircle,
  Utensils,
  Wallet,
  XCircle as XCircleIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import * as XLSX from "xlsx";

export const Route = createFileRoute("/app/billing/")({
  component: RouteComponent,
});

// ========================================================
// TYPES - MATCHING BACKEND RESPONSE
// ========================================================

interface PaymentDetail {
  mode: string;
  amount: number;
  transactionId: string;
  date: string;
}

interface Customer {
  _id: string;
  name: string;
  mobile: string;
  email: string;
  address?: string;
  city?: string;
  state?: string;
  stateCode?: string;
  gstin?: string;
  customerType?: "INDIVIDUAL" | "CORPORATE" | "TIE_UP_CORPORATE";
  companyId?: string;
}

interface Room {
  _id: string;
  roomNumber: string;
  roomType: string;
  rentPerNight: number;
  hourlyRate?: number;
}

interface Company {
  _id: string;
  name?: string;
  companyName?: string;
  legalName?: string;
  tradeName?: string;
  gstin?: string;
  state?: string;
  stateCode?: string;
  billingCycle?: number;
  email?: string;
  mobile?: string;
}

interface Booking {
  _id: string;
  checkIn: string;
  checkOut: string;
  actualCheckIn?: string;
  actualCheckOut?: string;
  bookingType?: string;
  totalAmount: number;
  paidAmount: number;
  pendingAmount: number;
  paymentStatus: string;
  companyId?: Company | string;
}

interface Bill {
  _id?: string;
  bill_id: string;
  billId: string;
  billNumber: string;
  hotelId?: string;
  branchId?: string;
  hotel_id?: string;
  branch_id?: string;

  // References
  bookingId?: Booking | string;
  customerId?: Customer | string;
  roomId?: Room | string;
  booking_id?: string;
  customer_id?: string;
  room_id?: string;

  // Populated objects
  customer: Customer;
  room: Room;
  booking: Booking;
  company?: Company;

  // Billing Mode
  billingMode: "INDIVIDUAL" | "CORPORATE" | "TIE_UP" | "URP";
  billingType: "INDIVIDUAL" | "CORPORATE" | "TIE_UP";
  customerBillingType: string;

  // Amounts
  roomAmount: number;
  foodAmount: number;
  extraAmount: number;
  discount: number;
  discountType: "PERCENTAGE" | "FIXED";
  discountAmount: number;
  subTotal: number;
  // Derived payment summary from API
  grossTotalAmount?: number;
  advancePaidAmount?: number;
  totalPayableAmount?: number;
  settlementPaidAmount?: number;
  currentBalanceAmount?: number;
  // GST
  isGstInvoice: boolean;
  gstType: "CGST_SGST" | "IGST" | "NONE";
  gstPercent: number;
  gstAmount: number;

  // Component-wise GST
  roomGstPercent: number;
  roomGstAmount: number;
  foodGstPercent: number;
  foodGstAmount: number;
  extraGstPercent: number;
  extraGstAmount: number;

  // CGST/SGST/IGST
  cgstPercent: number;
  cgstAmount: number;
  sgstPercent: number;
  sgstAmount: number;
  igstPercent: number;
  igstAmount: number;

  // Company/Supplier GST details
  companyGstin: string;
  companyLegalName: string;
  companyTradeName: string;
  companyState: string;
  companyStateCode: string;
  gstVerificationStatus: "NOT_PROVIDED" | "VERIFIED" | "FAILED";

  // Place of Supply
  placeOfSupply?: string;
  placeOfSupplyStateCode?: string;

  // Totals
  grandTotal: number;
  paidAmount: number;
  pendingAmount: number;

  // Payment
  paymentMode: string;
  paymentDetails: PaymentDetail[];
  paymentStatus: "PAID" | "PARTIAL" | "PENDING";

  // Status
  billStatus: "GENERATED" | "PAID" | "CANCELLED";

  // Corporate Settlement
  companyBillingCycle: number | null;
  billingDueDate: string | null;
  settlementStatus: "NOT_APPLICABLE" | "PENDING" | "PARTIAL" | "RECEIVED";

  // Booking Dates
  checkIn?: string;
  checkOut?: string;
  actualCheckIn?: string;
  actualCheckOut?: string;

  // Flags
  isPaid: boolean;
  isPartial: boolean;
  isPending: boolean;

  // Extras
  extras: Array<{ name: string; amount: number; description?: string }>;

  // Metadata
  notes: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface BillSummary {
  totalBills: number;
  totalAmount: number;
  totalPaid: number;
  totalPending: number;
  paidBills: number;
  partialBills: number;
  pendingBills: number;
  companyBills: number;
  individualBills: number;
  urpBills: number;
}

interface BillListResponse {
  summary: BillSummary;
  count: number;
  bills: Bill[];
}

// ========================================================
// STATISTICS CARD COMPONENT
// ========================================================

interface StatCardProps {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  trend?: number;
  trendLabel?: string;
  color?: "blue" | "green" | "red" | "amber" | "purple" | "indigo";
  subtitle?: string;
}

const StatCard = ({
  title,
  value,
  icon,
  trend,
  trendLabel,
  color = "blue",
  subtitle,
}: StatCardProps) => {
  const iconColors = {
    blue: "bg-blue-100 text-blue-600",
    green: "bg-green-100 text-green-600",
    red: "bg-red-100 text-red-600",
    amber: "bg-amber-100 text-amber-600",
    purple: "bg-purple-100 text-purple-600",
    indigo: "bg-indigo-100 text-indigo-600",
  };

  return (
    <Card className="border border-gray-100 shadow-sm hover:shadow-md transition-shadow duration-200">
      <CardContent className="p-6">
        <div className="flex items-start justify-between">
          <div className="space-y-1">
            <p className="text-sm font-medium text-muted-foreground">{title}</p>
            <p className="text-2xl font-bold tracking-tight">{value}</p>
            {subtitle && (
              <p className="text-xs text-muted-foreground">{subtitle}</p>
            )}
            {trend !== undefined && (
              <div className="flex items-center gap-1 mt-1">
                {trend > 0 ? (
                  <TrendingUp className="h-3 w-3 text-green-600" />
                ) : trend < 0 ? (
                  <TrendingDown className="h-3 w-3 text-red-600" />
                ) : (
                  <Minus className="h-3 w-3 text-gray-400" />
                )}
                <span
                  className={`text-xs font-medium ${trend > 0 ? "text-green-600" : trend < 0 ? "text-red-600" : "text-gray-400"}`}
                >
                  {trend > 0 ? "+" : ""}
                  {trend}%
                </span>
                {trendLabel && (
                  <span className="text-xs text-muted-foreground">
                    {trendLabel}
                  </span>
                )}
              </div>
            )}
          </div>
          <div className={`rounded-full p-3 ${iconColors[color]}`}>{icon}</div>
        </div>
      </CardContent>
    </Card>
  );
};

// ========================================================
// BILLING MODE BADGE COMPONENT
// ========================================================
const BillingModeBadge = ({ mode }: { mode: string }) => {
  const normalizedMode = String(mode || "INDIVIDUAL").toUpperCase();

  const config: Record<
    string,
    { label: string; className: string; icon: React.ReactNode }
  > = {
    INDIVIDUAL: {
      label: "Individual",
      className: "bg-slate-100 text-slate-700 border-slate-200",
      icon: <UserCircle className="h-3 w-3" />,
    },
    CORPORATE: {
      label: "Corporate",
      className: "bg-blue-100 text-blue-700 border-blue-200",
      icon: <Building2 className="h-3 w-3" />,
    },
    TIE_UP: {
      label: "Tie-Up",
      className: "bg-indigo-100 text-indigo-700 border-indigo-200",
      icon: <Briefcase className="h-3 w-3" />,
    },
    URP: {
      label: "URP",
      className: "bg-purple-100 text-purple-700 border-purple-200",
      icon: <User className="h-3 w-3" />,
    },
  };

  const c = config[normalizedMode] || config.INDIVIDUAL;

  return (
    <Badge
      variant="outline"
      className={`${c.className} flex items-center gap-1 font-medium`}
    >
      {c.icon}
      {c.label}
    </Badge>
  );
};
// ========================================================
// SETTLEMENT STATUS BADGE
// ========================================================

const SettlementStatusBadge = ({ status }: { status: string }) => {
  const config: Record<
    string,
    { label: string; className: string; icon: React.ReactNode }
  > = {
    NOT_APPLICABLE: {
      label: "N/A",
      className: "bg-gray-100 text-gray-600",
      icon: <Minus className="h-3 w-3" />,
    },
    PENDING: {
      label: "Pending",
      className: "bg-red-100 text-red-700",
      icon: <Clock className="h-3 w-3" />,
    },
    PARTIAL: {
      label: "Partial",
      className: "bg-amber-100 text-amber-700",
      icon: <AlertCircle className="h-3 w-3" />,
    },
    RECEIVED: {
      label: "Received",
      className: "bg-green-100 text-green-700",
      icon: <CheckCircle className="h-3 w-3" />,
    },
  };

  const c = config[status] || config.NOT_APPLICABLE;

  return (
    <Badge className={`${c.className} flex items-center gap-1`}>
      {c.icon}
      {c.label}
    </Badge>
  );
};

// ========================================================
// GST VERIFICATION BADGE
// ========================================================

const GstVerificationBadge = ({ status }: { status: string }) => {
  const config: Record<
    string,
    { label: string; className: string; icon: React.ReactNode }
  > = {
    NOT_PROVIDED: {
      label: "Not Provided",
      className: "bg-gray-100 text-gray-600",
      icon: <XCircleIcon className="h-3 w-3" />,
    },
    VERIFIED: {
      label: "Verified",
      className: "bg-green-100 text-green-700",
      icon: <ShieldCheck className="h-3 w-3" />,
    },
    FAILED: {
      label: "Failed",
      className: "bg-red-100 text-red-700",
      icon: <ShieldAlert className="h-3 w-3" />,
    },
  };

  const c = config[status] || config.NOT_PROVIDED;

  return (
    <Badge className={`${c.className} flex items-center gap-1`}>
      {c.icon}
      {c.label}
    </Badge>
  );
};

// ========================================================
// MAIN COMPONENT
// ========================================================

function RouteComponent() {
  const {
    actionError,
    clearActionError,
    reportActionError,
    runAction,
    isActionPending,
  } = useAsyncAction();
  const startRequest = useLatestRequest();

  // ========================================================
  // STATE
  // ========================================================

  const [bills, setBills] = useState<Bill[]>([]);
  const [summary, setSummary] = useState<BillSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedBill, setSelectedBill] = useState<Bill | null>(null);
  const [isViewDialogOpen, setIsViewDialogOpen] = useState(false);
  const [isPaymentDialogOpen, setIsPaymentDialogOpen] = useState(false);
  const [newPaymentAmount, setNewPaymentAmount] = useState("");
  const [newPaymentMode, setNewPaymentMode] = useState("CASH");
  const [newPaymentTxnId, setNewPaymentTxnId] = useState("");
  const [isUpdatingPayment, setIsUpdatingPayment] = useState(false);

  const [paymentFilter, setPaymentFilter] = useState("ALL");
  const [billingModeFilter, setBillingModeFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [dateRange, setDateRange] = useState<
    "today" | "week" | "month" | "all"
  >("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10);
  const [sortBy, setSortBy] = useState<"date" | "amount" | "pending">("date");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [activeTab, setActiveTab] = useState("all");

  // ========================================================
  // FETCH BILLS
  // ========================================================

  const fetchBills = useCallback(
    async (isRefresh = false, background = false) => {
      const request = startRequest("fetchBills");
      clearActionError();

      if (isRefresh && !background) setRefreshing(true);
      else if (!background) setLoading(true);

      try {
        const response = await server_post_json(
          bill_get_list,
          {},
          { signal: request.signal, cache: isRefresh ? "reload" : "default" },
        );
        if (!request.isCurrent()) return;

        if (response?.data?.data) {
          const responseData = response.data.data;

          // Handle the new response structure with summary
          if (responseData.bills && Array.isArray(responseData.bills)) {
            setBills(responseData.bills);
            if (responseData.summary) {
              setSummary(responseData.summary);
            }
          } else if (Array.isArray(responseData)) {
            setBills(responseData);
          } else if (responseData._id) {
            // Single bill response
            setBills([responseData]);
          } else {
            setBills([]);
          }
        } else {
          setBills([]);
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
          {
            description: "Please try again later",
          },
        );
        setBills([]);
      } finally {
        if (request.isCurrent()) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [reportActionError, startRequest, clearActionError],
  );
  useReadCacheRefresh(() => {
    fetchBills(false, true);
  });

  useEffect(() => {
    fetchBills();
  }, [fetchBills]);

  // ========================================================
  // TAB-BASED FILTERING
  // ========================================================

  const tabFilteredBills = useMemo(() => {
    let filtered = [...bills];

    switch (activeTab) {
      case "tie_up":
        filtered = filtered.filter((b) => b.billingMode === "TIE_UP");
        break;
      case "corporate":
        filtered = filtered.filter((b) => b.billingMode === "CORPORATE");
        break;
      case "individual":
        filtered = filtered.filter((b) => b.billingMode === "INDIVIDUAL");
        break;
      case "urp":
        filtered = filtered.filter((b) => b.billingMode === "URP");
        break;
      case "pending":
        filtered = filtered.filter((b) => Number(b.pendingAmount || 0) > 0);
        break;
      case "overdue":
        filtered = filtered.filter((b) => {
          if (b.billingMode !== "TIE_UP" || !b.billingDueDate) return false;
          return (
            new Date(b.billingDueDate) < new Date() &&
            Number(b.pendingAmount || 0) > 0
          );
        });
        break;
      default:
        break;
    }

    return filtered;
  }, [bills, activeTab]);

  // ========================================================
  // FILTERS & SORTING
  // ========================================================

  const filteredBills = useMemo(() => {
    let filtered = [...tabFilteredBills];

    // Search filter
    if (searchTerm) {
      const search = searchTerm.toLowerCase();
      filtered = filtered.filter(
        (bill) =>
          bill.billNumber?.toLowerCase().includes(search) ||
          bill.customer?.name?.toLowerCase().includes(search) ||
          bill.customer?.mobile?.includes(search) ||
          bill.customer?.email?.toLowerCase().includes(search) ||
          bill.room?.roomNumber?.toLowerCase().includes(search) ||
          bill.room?.roomType?.toLowerCase().includes(search) ||
          bill.companyLegalName?.toLowerCase().includes(search) ||
          bill.companyTradeName?.toLowerCase().includes(search) ||
          bill.companyGstin?.toLowerCase().includes(search) ||
          bill.company?.name?.toLowerCase().includes(search),
      );
    }

    // Payment status filter
    if (paymentFilter !== "ALL") {
      filtered = filtered.filter(
        (bill) => bill.paymentStatus === paymentFilter,
      );
    }
    // Billing mode filter
    if (billingModeFilter !== "ALL") {
      filtered = filtered.filter(
        (bill) => bill.billingMode === billingModeFilter,
      );
    }
    // Bill status filter
    if (statusFilter !== "ALL") {
      filtered = filtered.filter((bill) => bill.billStatus === statusFilter);
    }

    // Date range filter
    if (dateRange !== "all") {
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

      filtered = filtered.filter((bill) => {
        const billDate = new Date(bill.createdAt);
        const billDay = new Date(
          billDate.getFullYear(),
          billDate.getMonth(),
          billDate.getDate(),
        );
        const diffDays = differenceInDays(today, billDay);

        if (dateRange === "today") return diffDays === 0;
        if (dateRange === "week") return diffDays <= 7;
        if (dateRange === "month") return diffDays <= 30;
        return true;
      });
    }

    // Sorting
    filtered.sort((a, b) => {
      let compareA: number, compareB: number;
      switch (sortBy) {
        case "date":
          compareA = new Date(a.createdAt).getTime();
          compareB = new Date(b.createdAt).getTime();
          break;
        case "amount":
          compareA = a.grandTotal;
          compareB = b.grandTotal;
          break;
        case "pending":
          compareA = a.pendingAmount;
          compareB = b.pendingAmount;
          break;
        default:
          compareA = new Date(a.createdAt).getTime();
          compareB = new Date(b.createdAt).getTime();
      }
      return sortOrder === "asc" ? compareA - compareB : compareB - compareA;
    });

    return filtered;
  }, [
    tabFilteredBills,
    searchTerm,
    paymentFilter,
    billingModeFilter,
    statusFilter,
    dateRange,
    sortBy,
    sortOrder,
  ]);

  // ========================================================
  // PAGINATION
  // ========================================================

  const paginatedBills = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    return filteredBills.slice(startIndex, endIndex);
  }, [filteredBills, currentPage, itemsPerPage]);

  const totalPages = Math.ceil(filteredBills.length / itemsPerPage);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchTerm,
    paymentFilter,
    billingModeFilter,
    statusFilter,
    dateRange,
    activeTab,
  ]);

  // ========================================================
  // STATISTICS (Using backend summary when available)
  // ========================================================
  const statistics = useMemo(() => {
    const totalBills = summary?.totalBills ?? bills.length;
    const totalRevenue =
      summary?.totalAmount ??
      bills.reduce((sum, bill) => sum + Number(bill.grandTotal || 0), 0);
    const totalPaid =
      summary?.totalPaid ??
      bills.reduce((sum, bill) => sum + Number(bill.paidAmount || 0), 0);
    const totalPending =
      summary?.totalPending ??
      bills.reduce((sum, bill) => sum + Number(bill.pendingAmount || 0), 0);

    const paidCount =
      summary?.paidBills ??
      bills.filter((b) => b.paymentStatus === "PAID").length;
    const partialCount =
      summary?.partialBills ??
      bills.filter((b) => b.paymentStatus === "PARTIAL").length;
    const pendingCount =
      summary?.pendingBills ??
      bills.filter((b) => b.paymentStatus === "PENDING").length;

    const tieUpBills = bills.filter((b) => b.billingMode === "TIE_UP").length;
    const companyBills = bills.filter(
      (b) => b.billingMode === "CORPORATE",
    ).length;
    const individualBills = bills.filter(
      (b) => b.billingMode === "INDIVIDUAL",
    ).length;
    const urpBills = bills.filter((b) => b.billingMode === "URP").length;

    const avgBillValue = totalBills > 0 ? totalRevenue / totalBills : 0;
    const collectionRate =
      totalRevenue > 0 ? (totalPaid / totalRevenue) * 100 : 0;

    return {
      totalBills,
      totalRevenue,
      totalPaid,
      totalPending,
      paidCount,
      partialCount,
      pendingCount,
      companyBills,
      tieUpBills,
      individualBills,
      urpBills,
      avgBillValue,
      collectionRate,
      revenueTrend: 0,
    };
  }, [bills, summary]);
  // ========================================================
  // UTILITY FUNCTIONS
  // ========================================================

  const formatCurrency = (amount: number) => {
    const value = Number(amount || 0);
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(value);
  };

  const formatDate = (date: string) => {
    if (!date) return "N/A";
    return format(new Date(date), "dd MMM yyyy, hh:mm a");
  };

  const formatDateShort = (date: string) => {
    if (!date) return "N/A";
    return format(new Date(date), "dd MMM yyyy");
  };

  const formatRelativeDate = (date: string) => {
    if (!date) return "N/A";
    const d = new Date(date);
    if (isToday(d)) return "Today, " + format(d, "hh:mm a");
    if (isYesterday(d)) return "Yesterday, " + format(d, "hh:mm a");
    return formatDistanceToNow(d, { addSuffix: true });
  };

  const isOverdue = (bill: Bill) => {
    if (bill.billingMode !== "TIE_UP" || !bill.billingDueDate) return false;
    return new Date(bill.billingDueDate) < new Date() && bill.pendingAmount > 0;
  };

  const getDaysUntilDue = (dueDate: string) => {
    if (!dueDate) return null;
    const days = differenceInDays(new Date(dueDate), new Date());
    return days;
  };

  // ========================================================
  // BADGE COMPONENTS
  // ========================================================

  const getPaymentStatusBadge = (status: string) => {
    const statusMap: Record<
      string,
      {
        variant: "default" | "success" | "warning" | "destructive" | "outline";
        label: string;
        icon: React.ReactNode;
      }
    > = {
      PAID: {
        variant: "success",
        label: "Paid",
        icon: <CheckCircle className="h-3 w-3 mr-1" />,
      },
      PARTIAL: {
        variant: "warning",
        label: "Partial",
        icon: <AlertCircle className="h-3 w-3 mr-1" />,
      },
      PENDING: {
        variant: "destructive",
        label: "Pending",
        icon: <Clock className="h-3 w-3 mr-1" />,
      },
    };
    const config = statusMap[status] || statusMap.PENDING;
    return (
      <Badge variant={config.variant} className="flex items-center gap-1">
        {config.icon}
        {config.label}
      </Badge>
    );
  };

  const getBillStatusBadge = (status: string) => {
    const statusMap: Record<
      string,
      {
        variant: "default" | "success" | "secondary" | "destructive";
        label: string;
      }
    > = {
      GENERATED: { variant: "secondary", label: "Generated" },
      PAID: { variant: "success", label: "Paid" },
      CANCELLED: { variant: "destructive", label: "Cancelled" },
    };
    const config = statusMap[status] || statusMap.GENERATED;
    return <Badge variant={config.variant}>{config.label}</Badge>;
  };

  const getGstTypeBadge = (type: string) => {
    const typeMap: Record<string, { label: string; color: string }> = {
      CGST_SGST: {
        label: "CGST+SGST",
        color: "bg-blue-100 text-blue-700 border-blue-200",
      },
      IGST: {
        label: "IGST",
        color: "bg-purple-100 text-purple-700 border-purple-200",
      },
      NONE: {
        label: "No GST",
        color: "bg-gray-100 text-gray-600 border-gray-200",
      },
    };
    const config = typeMap[type] || typeMap.NONE;
    return (
      <Badge variant="outline" className={config.color}>
        {config.label}
      </Badge>
    );
  };

  const getPaymentModeIcon = (mode: string) => {
    const modeMap: Record<string, React.ReactNode> = {
      CASH: <Banknote className="h-4 w-4" />,
      UPI: <Smartphone className="h-4 w-4" />,
      CARD: <CardIcon className="h-4 w-4" />,
      ONLINE: <Landmark className="h-4 w-4" />,
      BANK_TRANSFER: <Landmark className="h-4 w-4" />,
      SPLIT: <Wallet className="h-4 w-4" />,
      ADVANCE: <Wallet className="h-4 w-4" />,
    };
    return modeMap[mode] || <Banknote className="h-4 w-4" />;
  };

  // ========================================================
  // ACTION HANDLERS
  // ========================================================

  const handleViewBill = (bill: Bill) => {
    setSelectedBill(bill);
    clearActionError();
    setIsViewDialogOpen(true);
  };

  const handlePrintBill = (bill: Bill) => {
    const printWindow = window.open("", "_blank", "width=800,height=600");
    if (printWindow) {
      const billHTML = generateBillHTML(bill);
      printWindow.document.write(billHTML);
      printWindow.document.close();
      printWindow.focus();
      printWindow.print();
    }
  };

  const openPaymentDialog = (bill: Bill) => {
    if (bill.billingMode !== "TIE_UP") {
      toast.error("Settlement payments are only available for Tie-Up bills");
      return;
    }
    const pending = Math.max(0, Number(bill.pendingAmount || 0));
    if (pending <= 0) {
      toast.info("This bill has no pending settlement");
      return;
    }
    setSelectedBill(bill);
    setNewPaymentAmount(String(pending));
    setNewPaymentMode("CASH");
    setNewPaymentTxnId("");
    clearActionError();
    setIsPaymentDialogOpen(true);
  };

  const submitPaymentUpdate = async () => {
    return runAction("submitPaymentUpdate", async () => {
      if (!selectedBill) return;
      if (selectedBill.billingMode !== "TIE_UP") {
        toast.error("Only Tie-Up bills can be settled after checkout");
        return;
      }

      const amount = Number(newPaymentAmount);
      if (!Number.isFinite(amount) || amount <= 0) {
        toast.error("Please enter a valid amount greater than 0");
        return;
      }

      const pending = Math.max(0, Number(selectedBill.pendingAmount || 0));
      if (amount > pending) {
        toast.error("Amount cannot exceed the pending balance");
        return;
      }

      const billId =
        selectedBill.bill_id || selectedBill.billId || selectedBill._id;
      const bookingId =
        typeof selectedBill.bookingId === "object"
          ? selectedBill.bookingId?._id
          : selectedBill.bookingId || selectedBill.booking_id;

      if (!billId) {
        toast.error("Bill ID is missing");
        return;
      }
      if (!bookingId) {
        toast.error("Booking ID is missing");
        return;
      }

      try {
        setIsUpdatingPayment(true);
        const newPayment = {
          mode: newPaymentMode,
          amount,
          transactionId: newPaymentTxnId.trim(),
          date: new Date().toISOString(),
        };
        const existingDetails = Array.isArray(selectedBill.paymentDetails)
          ? selectedBill.paymentDetails
          : [];
        const updatedPaymentDetails = [...existingDetails, newPayment];

        const response = await server_post_json(bill_create_update, {
          bill_id: billId,
          booking_id: bookingId,
          billingMode: "TIE_UP",
          paymentDetails: updatedPaymentDetails,
          companyGstin: selectedBill.companyGstin || "",
          companyLegalName: selectedBill.companyLegalName || "",
          companyTradeName: selectedBill.companyTradeName || "",
          companyState: selectedBill.companyState || "",
          companyStateCode: selectedBill.companyStateCode || "",
          gstVerificationStatus:
            selectedBill.gstVerificationStatus || "VERIFIED",
          isGstInvoice: true,
          companyBillingCycle: selectedBill.companyBillingCycle,
          billingDueDate: selectedBill.billingDueDate,
        });

        if (response?.data?.success) {
          const newRemaining = Math.max(
            0,
            Math.round((pending - amount) * 100) / 100,
          );
          toast.success(
            newRemaining <= 0
              ? "Tie-Up bill settled successfully"
              : "Settlement payment recorded successfully",
            {
              description:
                newRemaining > 0
                  ? `Remaining balance: ${formatCurrency(newRemaining)}`
                  : "No pending balance remaining",
            },
          );
          setIsPaymentDialogOpen(false);
          setNewPaymentAmount("");
          setNewPaymentTxnId("");
          await fetchBills();
        } else {
          toast.error(response?.data?.message || "Failed to update payment");
        }
      } catch (err: unknown) {
        if (normalizeApiError(err).kind === "cancelled") return;
        reportActionError(err);

        logClientError("Dashboard operation failed", err);
        toast.error(
          getApiErrorMessage(
            err,
            "Unable to complete this request. Please try again.",
          ),
          {
            description: getApiErrorMessage(err, "Please try again"),
          },
        );
      } finally {
        setIsUpdatingPayment(false);
      }
    });
  };

  const generateBillHTML = (bill: Bill) => {
    const hotelGst = localStorage.getItem("hotel-gst") || "";
    const hotelName =
      localStorage.getItem("hotel-hotelName") ||
      localStorage.getItem("hotel-name") ||
      "Hotel";

    const hasHotelGst = Boolean(hotelGst.trim());
    const hasCompany = Boolean(bill.companyGstin);

    const hotelEmail = localStorage.getItem("hotel-email") || "";
    const hotelLogo =
      localStorage.getItem("hotel-logo") ||
      "https://previews.123rf.com/images/yupiramos/yupiramos1807/yupiramos180705581/104524263-hotel-building-facade-with-trees-vector-illustration-black-and-white.jpg";
    const hotelCity = localStorage.getItem("hotel-city") || "";
    const hotelState = localStorage.getItem("hotel-state") || "";
    const hotelCountry = localStorage.getItem("hotel-country") || "";
    const hotelPhone = localStorage.getItem("hotel-phone") || "";
    const hotelAddress = localStorage.getItem("hotel-address") || "";

    const hotelLocation = [hotelCity, hotelState, hotelCountry]
      .filter(Boolean)
      .join(", ");

    const fullAddress = [hotelAddress, hotelLocation]
      .filter(Boolean)
      .join(", ");

    const money = (value: number) => formatCurrency(Number(value) || 0);

    // Payment status color
    const paymentStatusColor =
      {
        PAID: "#16a34a",
        PARTIAL: "#d97706",
        PENDING: "#dc2626",
      }[bill.paymentStatus] || "#6b7280";

    const paymentStatusLabel =
      {
        PAID: "✅ Paid",
        PARTIAL: "⚠️ Partial",
        PENDING: "⏳ Pending",
      }[bill.paymentStatus] || bill.paymentStatus;

    // Billing mode label
    const billingModeLabel =
      {
        INDIVIDUAL: "Individual",
        CORPORATE: "Corporate",
        TIE_UP: "Tie-Up",
        URP: "URP",
      }[bill.billingMode] || bill.billingMode;

    return `
      <!DOCTYPE html>
      <html lang="en">
        <head>
          <meta charset="UTF-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <title>Invoice ${bill.billNumber || ""}</title>
          <style>
            * { margin: 0; padding: 0; box-sizing: border-box; }
            body {
              font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
              background: #f0f2f5;
              color: #111827;
              padding: 30px 20px;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            .invoice-container {
              max-width: 880px;
              margin: 0 auto;
              background: #ffffff;
              border-radius: 20px;
              overflow: hidden;
              box-shadow: 0 20px 60px rgba(0, 0, 0, 0.08);
            }
            .invoice-header {
              background: linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f172a 100%);
              padding: 35px 45px;
              display: flex;
              justify-content: space-between;
              align-items: center;
              gap: 30px;
              border-bottom: 4px solid #3b82f6;
            }
            .brand-section { display: flex; align-items: center; gap: 18px; }
            .hotel-logo {
              width: 64px; height: 64px; border-radius: 14px; object-fit: cover;
              background: #ffffff; padding: 4px; border: 2px solid rgba(255, 255, 255, 0.15);
            }
            .brand-info .hotel-name { font-size: 24px; font-weight: 700; color: #ffffff; }
            .brand-info .hotel-address { font-size: 12px; color: #94a3b8; margin-top: 4px; }
            .brand-info .hotel-contact { font-size: 11px; color: #64748b; margin-top: 2px; }
            .invoice-meta { text-align: right; flex-shrink: 0; }
            .invoice-meta .meta-label { font-size: 10px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 2.5px; }
            .invoice-meta .invoice-number { font-size: 26px; font-weight: 800; color: #ffffff; margin-top: 4px; }
            .invoice-meta .invoice-date { font-size: 12px; color: #94a3b8; margin-top: 4px; }
            .invoice-meta .invoice-status {
              display: inline-block; margin-top: 8px; padding: 4px 16px; border-radius: 20px;
              font-size: 11px; font-weight: 700; text-transform: uppercase;
              background: ${paymentStatusColor}22; color: ${paymentStatusColor}; border: 1px solid ${paymentStatusColor}44;
            }
            .gst-strip {
              background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%);
              border: 1px solid #86efac; border-radius: 12px; padding: 14px 22px;
              display: flex; justify-content: space-between; align-items: center;
              margin: 0 40px 28px 40px; margin-top: -14px; position: relative;
            }
            .gst-strip .gst-label { font-size: 11px; font-weight: 700; color: #166534; text-transform: uppercase; letter-spacing: 1.2px; }
            .gst-strip .gst-number { font-size: 15px; font-weight: 700; color: #14532d; background: #ffffff; padding: 5px 18px; border-radius: 8px; border: 1px solid #86efac; }
            .invoice-body { padding: 10px 40px 30px 40px; }
            .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 30px; }
            .info-card { border: 1px solid #e5e7eb; border-radius: 14px; padding: 20px 22px; background: #fafbfc; }
            .info-card.highlight { background: #f8fafc; border-color: #d1d5db; }
            .info-card .card-title { font-size: 10px; font-weight: 700; color: #9ca3af; text-transform: uppercase; letter-spacing: 1.5px; margin-bottom: 12px; }
            .info-card .name { font-size: 18px; font-weight: 700; color: #111827; margin-bottom: 8px; }
            .info-card .detail { display: flex; align-items: center; gap: 10px; font-size: 13px; color: #4b5563; padding: 4px 0; line-height: 1.5; }
            .info-card .detail .icon { width: 18px; text-align: center; flex-shrink: 0; font-size: 14px; }
            .info-card .detail .dlabel { color: #9ca3af; min-width: 55px; font-size: 12px; }
            .info-card .detail .dvalue { font-weight: 500; color: #111827; }
            .gst-badge { display: inline-block; background: #dbeafe; color: #1d4ed8; font-size: 11px; font-weight: 700; padding: 4px 14px; border-radius: 6px; margin-top: 4px; border: 1px solid #bfdbfe; }
            .billing-mode-badge { display: inline-block; background: #f3e8ff; color: #7c3aed; font-size: 11px; font-weight: 600; padding: 3px 12px; border-radius: 6px; margin-left: 8px; }
            .company-divider { border-top: 1px solid #e5e7eb; margin: 8px 0 6px 0; padding-top: 6px; }
            .table-wrapper { margin: 24px 0 18px 0; border: 1px solid #e5e7eb; border-radius: 14px; overflow: hidden; }
            .table-header-bar { display: flex; justify-content: space-between; align-items: center; padding: 14px 20px; background: #f8fafc; border-bottom: 1px solid #e5e7eb; }
            .table-header-bar .table-title { font-size: 14px; font-weight: 700; color: #111827; }
            .table-header-bar .table-badge { font-size: 11px; color: #6b7280; background: #f3f4f6; padding: 4px 14px; border-radius: 20px; font-weight: 500; }
            .bill-table { width: 100%; border-collapse: collapse; }
            .bill-table thead { background: #f9fafb; }
            .bill-table th { font-size: 10px; font-weight: 700; color: #6b7280; text-transform: uppercase; letter-spacing: 1px; padding: 12px 20px; text-align: left; border-bottom: 1px solid #e5e7eb; }
            .bill-table th:last-child { text-align: right; }
            .bill-table td { padding: 12px 20px; font-size: 13px; color: #374151; border-bottom: 1px solid #f3f4f6; }
            .bill-table td:last-child { text-align: right; font-weight: 600; }
            .bill-table tbody tr:last-child td { border-bottom: none; }
            .bill-table .highlight-row td { background: #f8fafc; font-weight: 700; color: #111827; }
            .bill-table .discount-row td { color: #dc2626; }
            .bill-table .gst-row td { color: #6b7280; }
            .bill-table .total-row td { font-weight: 700; font-size: 16px; color: #111827; border-top: 2px solid #e5e7eb; background: #fafbfc; }
            .bill-table .total-row td:last-child { font-size: 18px; }
            .summary-wrapper { display: flex; justify-content: flex-end; margin-top: 6px; }
            .summary-box { width: 340px; background: #f8fafc; border-radius: 14px; padding: 18px 22px; border: 1px solid #e5e7eb; }
            .summary-row { display: flex; justify-content: space-between; padding: 5px 0; font-size: 13px; color: #4b5563; }
            .summary-row .strong { font-weight: 600; color: #111827; }
            .summary-divider { border-top: 1px solid #e5e7eb; margin: 8px 0; }
            .grand-total-row { display: flex; justify-content: space-between; align-items: center; padding: 10px 0 2px 0; }
            .grand-total-row .label { font-size: 16px; font-weight: 700; color: #111827; }
            .grand-total-row .value { font-size: 26px; font-weight: 800; color: #111827; letter-spacing: -0.5px; }
            .paid-amount { color: #16a34a !important; }
            .pending-amount { color: #dc2626 !important; }
            .payment-grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 16px; margin-top: 24px; }
            .payment-card { border: 1px solid #e5e7eb; border-radius: 12px; padding: 16px 18px; background: #fafbfc; }
            .payment-card .plabel { font-size: 10px; font-weight: 700; color: #9ca3af; text-transform: uppercase; letter-spacing: 1.2px; }
            .payment-card .pvalue { font-size: 15px; font-weight: 700; color: #111827; margin-top: 4px; }
            .payment-status-badge { display: inline-block; padding: 4px 16px; border-radius: 20px; font-size: 12px; font-weight: 700; }
            .payment-status-badge.paid { background: #dcfce7; color: #15803d; }
            .payment-status-badge.partial { background: #fef3c7; color: #d97706; }
            .payment-status-badge.pending { background: #fee2e2; color: #dc2626; }
            .notes-box { margin-top: 22px; padding: 16px 22px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 12px; border-left: 4px solid #f59e0b; }
            .notes-box .notes-title { font-size: 11px; font-weight: 700; color: #92400e; text-transform: uppercase; letter-spacing: 0.8px; margin-bottom: 4px; }
            .notes-box .notes-text { font-size: 13px; color: #78350f; line-height: 1.7; white-space: pre-wrap; }
            .corporate-strip { background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 10px; padding: 12px 18px; margin-top: 16px; display: flex; gap: 30px; flex-wrap: wrap; }
            .invoice-footer { border-top: 2px solid #e5e7eb; padding: 22px 40px; text-align: center; background: #fafbfc; }
            .invoice-footer .thank-you { font-size: 16px; font-weight: 700; color: #111827; }
            .invoice-footer .sub-text { font-size: 11px; color: #9ca3af; margin-top: 6px; }
            .invoice-footer .footer-divider { width: 60px; height: 2px; background: #3b82f6; margin: 8px auto 0; border-radius: 2px; }
            @media (max-width: 768px) {
              .invoice-header { flex-direction: column; align-items: flex-start; padding: 24px 28px; }
              .invoice-meta { text-align: left; width: 100%; }
              .info-grid, .payment-grid { grid-template-columns: 1fr; }
              .summary-wrapper { justify-content: stretch; }
              .summary-box { width: 100%; }
              .invoice-body { padding: 10px 20px 24px 20px; }
            }
            @media print {
              body { background: #ffffff; padding: 0; }
              .invoice-container { max-width: 100%; border-radius: 0; box-shadow: none; }
              @page { size: A4; margin: 8mm; }
            }
          </style>
        </head>
        <body>
          <div class="invoice-container">
            <header class="invoice-header">
              <div class="brand-section">
                ${
                  hotelLogo
                    ? `<img src="${hotelLogo}" class="hotel-logo" alt="${hotelName}" />`
                    : `
                  <div style="width:64px;height:64px;border-radius:14px;background:#3b82f6;display:flex;align-items:center;justify-content:center;font-size:28px;color:#fff;font-weight:700;flex-shrink:0;">
                    ${hotelName.charAt(0).toUpperCase()}
                  </div>
                `
                }
                <div class="brand-info">
                  <div class="hotel-name">${hotelName}</div>
                  ${fullAddress ? `<div class="hotel-address">📍 ${fullAddress}</div>` : ""}
                  ${hotelPhone ? `<div class="hotel-contact">📞 ${hotelPhone}</div>` : ""}
                  ${hotelEmail ? `<div class="hotel-contact">✉️ ${hotelEmail}</div>` : ""}
                </div>
              </div>
              <div class="invoice-meta">
                <div class="meta-label">${bill.isGstInvoice ? "Tax Invoice" : "Invoice"}</div>
                <div class="invoice-number">${bill.billNumber || "N/A"}</div>
                <div class="invoice-date">${formatDate(bill.createdAt)}</div>
                <div class="invoice-status">${paymentStatusLabel}</div>
              </div>
            </header>

            ${
              hasHotelGst
                ? `
              <div class="gst-strip">
                <span class="gst-label">✓ GST Registered Business</span>
                <span class="gst-number">GSTIN: ${hotelGst}</span>
              </div>
            `
                : ""
            }

            <div class="invoice-body">
              <div class="info-grid">
                <!-- Hotel / Supplier Info -->
                <div class="info-card highlight">
                  <div class="card-title">🏨 Hotel / Supplier</div>
                  <div class="name">${hotelName}</div>
                  ${fullAddress ? `<div class="detail"><span class="icon">📍</span><span class="dvalue">${fullAddress}</span></div>` : ""}
                  ${hotelPhone ? `<div class="detail"><span class="icon">📞</span><span class="dvalue">${hotelPhone}</span></div>` : ""}
                  ${hasHotelGst ? `<div class="detail"><span class="icon">🔑</span><span class="dvalue"><strong>GST:</strong> ${hotelGst}</span></div>` : ""}
                </div>

                <!-- Customer / Company Info -->
                <div class="info-card ${hasCompany ? "highlight" : ""}">
                  <div class="card-title">
                    ${hasCompany ? "🏢 Company / Customer" : "👤 Customer"}
                    <span class="billing-mode-badge">${billingModeLabel}</span>
                  </div>

                  ${
                    hasCompany
                      ? `
                    <div class="name">${bill.companyLegalName || bill.companyTradeName || "Company"}</div>
                    <div class="gst-badge">GSTIN: ${bill.companyGstin}</div>
                    ${
                      bill.companyTradeName &&
                      bill.companyTradeName !== bill.companyLegalName
                        ? `
                      <div class="detail"><span class="icon">🏷️</span><span class="dlabel">Trade</span><span class="dvalue">${bill.companyTradeName}</span></div>
                    `
                        : ""
                    }
                    ${
                      bill.companyState
                        ? `
                      <div class="detail"><span class="icon">📍</span><span class="dlabel">State</span><span class="dvalue">${bill.companyState} ${bill.companyStateCode ? `(${bill.companyStateCode})` : ""}</span></div>
                    `
                        : ""
                    }
                    <div class="company-divider"></div>
                  `
                      : ""
                  }

                  <div class="detail">
                    <span class="icon">👤</span>
                    <span class="dlabel">${hasCompany ? "Contact" : "Name"}</span>
                    <span class="dvalue">${bill.customer?.name || "N/A"}</span>
                  </div>

                  <div class="detail">
                    <span class="icon">📱</span>
                    <span class="dlabel">Mobile</span>
                    <span class="dvalue">${bill.customer?.mobile || "N/A"}</span>
                  </div>

                  ${
                    bill.customer?.email
                      ? `
                    <div class="detail"><span class="icon">✉️</span><span class="dlabel">Email</span><span class="dvalue">${bill.customer.email}</span></div>
                  `
                      : ""
                  }

                  <div class="company-divider"></div>

                  <div class="detail">
                    <span class="icon">🛏️</span>
                    <span class="dlabel">Room</span>
                    <span class="dvalue">
                      #${bill.room?.roomNumber || "N/A"}
                      ${bill.room?.roomType ? `· ${bill.room.roomType}` : ""}
                      ${bill.room?.rentPerNight ? `· ₹${bill.room.rentPerNight}/night` : ""}
                    </span>
                  </div>

                  ${
                    bill.checkIn
                      ? `
                    <div class="detail"><span class="icon">📅</span><span class="dlabel">Check-in</span><span class="dvalue">${formatDate(bill.checkIn)}</span></div>
                  `
                      : ""
                  }

                  ${
                    bill.checkOut
                      ? `
                    <div class="detail"><span class="icon">📅</span><span class="dlabel">Check-out</span><span class="dvalue">${formatDate(bill.checkOut)}</span></div>
                  `
                      : ""
                  }
                </div>
              </div>

              <!-- BILL TABLE -->
              <div class="table-wrapper">
                <div class="table-header-bar">
                  <span class="table-title">📋 Bill Details</span>
                  <span class="table-badge">${bill.paymentStatus || "N/A"}</span>
                </div>

                <table class="bill-table">
                  <thead>
                    <tr>
                      <th>Description</th>
                      <th>Amount (INR)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>🛏️ Room Charges ${bill.roomGstPercent ? `<span style="color:#9ca3af;font-size:11px;">(GST ${bill.roomGstPercent}%)</span>` : ""}</td>
                      <td>${money(bill.roomAmount)}</td>
                    </tr>
                    ${
                      Number(bill.foodAmount) > 0
                        ? `
                      <tr>
                        <td>🍽️ Food Charges ${bill.foodGstPercent ? `<span style="color:#9ca3af;font-size:11px;">(GST ${bill.foodGstPercent}%)</span>` : ""}</td>
                        <td>${money(bill.foodAmount)}</td>
                      </tr>
                    `
                        : ""
                    }
                    ${
                      Number(bill.extraAmount) > 0
                        ? `
                      <tr>
                        <td>📦 Extra Charges ${bill.extraGstPercent ? `<span style="color:#9ca3af;font-size:11px;">(GST ${bill.extraGstPercent}%)</span>` : ""}</td>
                        <td>${money(bill.extraAmount)}</td>
                      </tr>
                    `
                        : ""
                    }
                    <tr class="highlight-row">
                      <td>Sub Total</td>
                      <td>${money(bill.subTotal)}</td>
                    </tr>
                    ${
                      Number(bill.gstAmount) > 0
                        ? `
                      <tr class="gst-row">
                        <td>🧾 GST ${bill.gstType ? `· ${bill.gstType.replace("_", " + ")}` : ""}</td>
                        <td>${money(bill.gstAmount)}</td>
                      </tr>
                    `
                        : ""
                    }
                    ${
                      Number(bill.discountAmount) > 0
                        ? `
                      <tr class="discount-row">
                        <td>🎯 Discount ${bill.discountType === "PERCENTAGE" ? `(${bill.discount || 0}%)` : ""}</td>
                        <td>-${money(bill.discountAmount)}</td>
                      </tr>
                    `
                        : ""
                    }
                    <tr class="total-row">
                      <td>Grand Total</td>
                      <td>${money(bill.grandTotal)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <!-- SUMMARY -->
              <div class="summary-wrapper">
                <div class="summary-box">
                  <div class="summary-row">
                    <span>Sub Total</span>
                    <span class="strong">${money(bill.subTotal)}</span>
                  </div>
                  ${
                    Number(bill.gstAmount) > 0
                      ? `
                    <div class="summary-row">
                      <span>GST</span>
                      <span class="strong">${money(bill.gstAmount)}</span>
                    </div>
                  `
                      : ""
                  }
                  ${
                    Number(bill.discountAmount) > 0
                      ? `
                    <div class="summary-row">
                      <span>Discount</span>
                      <span class="strong pending-amount">-${money(bill.discountAmount)}</span>
                    </div>
                  `
                      : ""
                  }
                  <div class="summary-divider"></div>
                  <div class="grand-total-row">
                    <span class="label">Total Amount</span>
                    <span class="value">${money(bill.grandTotal)}</span>
                  </div>
                  <div class="summary-divider"></div>
                  <div class="summary-row">
                    <span>Paid Amount</span>
                    <span class="strong paid-amount">${money(bill.paidAmount)}</span>
                  </div>
                  <div class="summary-row">
                    <span>Net Payable</span>
                    <span class="strong pending-amount">${money(bill.pendingAmount)}</span>
                  </div>
                </div>
              </div>

              <!-- PAYMENT DETAILS -->
              <div class="payment-grid">
                <div class="payment-card">
                  <div class="plabel">💳 Payment Mode</div>
                  <div class="pvalue">${bill.paymentMode || "N/A"}</div>
                </div>
                <div class="payment-card">
                  <div class="plabel">📊 Payment Status</div>
                  <div class="pvalue">
                    <span class="payment-status-badge ${(bill.paymentStatus || "").toLowerCase()}">
                      ${bill.paymentStatus || "N/A"}
                    </span>
                  </div>
                </div>
                <div class="payment-card">
                  <div class="plabel">🏷️ Bill Status</div>
                  <div class="pvalue">${bill.billStatus || "N/A"}</div>
                </div>
              </div>

              <!-- GST SPLIT DETAILS -->
              ${
                bill.gstType === "CGST_SGST" && Number(bill.gstAmount) > 0
                  ? `
                <div style="margin-top: 16px; padding: 12px 18px; background: #eff6ff; border-radius: 10px; border: 1px solid #bfdbfe; display: flex; gap: 30px; flex-wrap: wrap;">
                  <div><span style="color: #6b7280; font-size: 12px;">CGST (${bill.cgstPercent || 0}%)</span> <strong>${money(bill.cgstAmount)}</strong></div>
                  <div><span style="color: #6b7280; font-size: 12px;">SGST (${bill.sgstPercent || 0}%)</span> <strong>${money(bill.sgstAmount)}</strong></div>
                  <div><span style="color: #6b7280; font-size: 12px;">Total GST</span> <strong>${money(bill.gstAmount)}</strong></div>
                </div>
              `
                  : ""
              }

              ${
                bill.gstType === "IGST" && Number(bill.gstAmount) > 0
                  ? `
                <div style="margin-top: 16px; padding: 12px 18px; background: #faf5ff; border-radius: 10px; border: 1px solid #e9d5ff; display: flex; gap: 30px; flex-wrap: wrap;">
                  <div><span style="color: #6b7280; font-size: 12px;">IGST (${bill.igstPercent || 0}%)</span> <strong>${money(bill.igstAmount)}</strong></div>
                  <div><span style="color: #6b7280; font-size: 12px;">Total GST</span> <strong>${money(bill.gstAmount)}</strong></div>
                </div>
              `
                  : ""
              }

              <!-- CORPORATE SETTLEMENT INFO -->
              ${
                bill.billingMode === "TIE_UP" && bill.billingDueDate
                  ? `
                <div class="corporate-strip">
                  <div><span style="color: #6b7280; font-size: 12px;">Billing Cycle</span> <strong>${bill.companyBillingCycle || 30} days</strong></div>
                  <div><span style="color: #6b7280; font-size: 12px;">Due Date</span> <strong>${formatDateShort(bill.billingDueDate)}</strong></div>
                  <div><span style="color: #6b7280; font-size: 12px;">Settlement</span> <strong>${bill.settlementStatus || "PENDING"}</strong></div>
                </div>
              `
                  : ""
              }

              <!-- NOTES -->
              ${
                bill.notes
                  ? `
                <div class="notes-box">
                  <div class="notes-title">📝 Notes</div>
                  <div class="notes-text">${bill.notes}</div>
                </div>
              `
                  : ""
              }
            </div>

            <footer class="invoice-footer">
              <div class="thank-you">✨ Thank you for choosing ${hotelName}!</div>
              <div class="sub-text">This is a computer-generated invoice and does not require a physical signature.</div>
              <div class="sub-text">Generated on ${formatDate(new Date().toISOString())}</div>
              <div class="footer-divider"></div>
            </footer>
          </div>
        </body>
      </html>
    `;
  };

  const handleDownloadPDF = (bill: Bill) => {
    try {
      const doc = new jsPDF("p", "mm", "a4");
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();

      // Header
      doc.setFillColor(26, 26, 46);
      doc.rect(0, 0, pageWidth, 40, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(22);
      doc.text("Hotel Bill", pageWidth / 2, 20, { align: "center" });
      doc.setFontSize(13);
      doc.text(String(bill.billNumber || ""), pageWidth / 2, 31, {
        align: "center",
      });
      doc.setTextColor(0, 0, 0);

      // Customer / Room Information
      doc.setFontSize(10);
      doc.text(`Customer: ${bill.customer?.name || "N/A"}`, 20, 55);
      doc.text(`Mobile: ${bill.customer?.mobile || "N/A"}`, 20, 62);
      doc.text(
        `Room: ${bill.room?.roomNumber || "N/A"} (${bill.room?.roomType || "N/A"})`,
        20,
        69,
      );
      doc.text(`Date: ${formatDate(bill.createdAt)}`, 20, 76);
      doc.text(`Payment Status: ${bill.paymentStatus || "N/A"}`, 20, 83);

      // GST Details
      let startY = 90;
      if (bill.companyGstin) {
        doc.setFontSize(9);
        doc.text(`GSTIN: ${bill.companyGstin}`, 20, startY);
        doc.text(`Company: ${bill.companyLegalName || "N/A"}`, 20, startY + 7);
        doc.text(`State: ${bill.companyState || "N/A"}`, 20, startY + 14);
        startY += 25;
      }

      // Bill Table
      const tableData: string[][] = [
        ["Description", "Amount (INR)"],
        ["Room Charges", Math.round(Number(bill.roomAmount) || 0).toString()],
      ];

      if (Number(bill.foodAmount) > 0) {
        tableData.push([
          "Food Charges",
          Math.round(Number(bill.foodAmount) || 0).toString(),
        ]);
      }
      if (Number(bill.extraAmount) > 0) {
        tableData.push([
          "Extra Charges",
          Math.round(Number(bill.extraAmount) || 0).toString(),
        ]);
      }

      tableData.push([
        "Sub Total",
        Math.round(Number(bill.subTotal) || 0).toString(),
      ]);

      if (Number(bill.gstAmount) > 0) {
        tableData.push([
          `GST (${bill.gstPercent || 0}%)`,
          Math.round(Number(bill.gstAmount) || 0).toString(),
        ]);
      }
      if (Number(bill.discountAmount) > 0) {
        tableData.push([
          bill.discountType === "PERCENTAGE"
            ? `Discount (${bill.discount || 0}%)`
            : "Discount",
          `-${Math.round(Number(bill.discountAmount) || 0)}`,
        ]);
      }

      tableData.push([
        "Gross Total",
        Number(bill.grossTotalAmount ?? bill.grandTotal ?? 0).toFixed(2),
      ]);

      tableData.push([
        "Advance Paid",
        Number(bill.advancePaidAmount ?? 0).toFixed(2),
      ]);

      tableData.push([
        "Total Payable",
        Number(
          bill.totalPayableAmount ??
            Math.max(
              0,
              Number(bill.grandTotal || 0) -
                Number(bill.advancePaidAmount || 0),
            ),
        ).toFixed(2),
      ]);

      tableData.push([
        "Settlement Paid",
        Number(bill.settlementPaidAmount ?? 0).toFixed(2),
      ]);

      tableData.push([
        "Current Balance",
        Number(bill.currentBalanceAmount ?? bill.pendingAmount ?? 0).toFixed(2),
      ]);
      autoTable(doc, {
        startY,
        head: [tableData[0]],
        body: tableData.slice(1),
        theme: "striped",
        styles: { fontSize: 10, cellPadding: 3 },
        headStyles: { fillColor: [26, 26, 46], textColor: [255, 255, 255] },
        columnStyles: {
          0: { cellWidth: "auto" },
          1: { cellWidth: 40, halign: "right" },
        },
        margin: { left: 20, right: 20 },
      });

      // Notes
      if (bill.notes) {
        const finalY =
          (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable
            ?.finalY || 180;
        doc.setFontSize(9);
        doc.setTextColor(60, 60, 60);
        const noteLines = doc.splitTextToSize(
          String(bill.notes),
          pageWidth - 40,
        );
        doc.text("Notes:", 20, finalY + 10);
        doc.text(noteLines, 20, finalY + 17);
        doc.setTextColor(0, 0, 0);
      }

      // Footer
      const footerY = pageHeight - 15;
      doc.setFontSize(9);
      doc.setTextColor(136, 136, 136);
      doc.text("Thank you for your visit!", pageWidth / 2, footerY, {
        align: "center",
      });
      doc.text(
        `Generated on ${formatDate(new Date().toISOString())}`,
        pageWidth / 2,
        footerY + 6,
        { align: "center" },
      );

      const fileName = `Bill-${bill.billNumber || "Invoice"}.pdf`;
      doc.save(fileName);

      toast.success("PDF downloaded successfully", {
        description: `Bill ${bill.billNumber || ""} has been downloaded`,
      });
    } catch (error) {
      logClientError("Dashboard operation failed", error);
      toast.error("Failed to download PDF", {
        description:
          error instanceof Error
            ? getApiErrorMessage(error)
            : "Please try again later",
      });
    }
  };

  const handleExportExcel = () => {
    try {
      const exportData = filteredBills.map((bill) => ({
        "Bill Number": bill.billNumber,
        Date: formatDate(bill.createdAt),
        "Billing Mode": bill.billingMode || "INDIVIDUAL",
        "Customer Name": bill.customer?.name || "N/A",
        Mobile: bill.customer?.mobile || "N/A",
        Email: bill.customer?.email || "N/A",
        "Room Number": bill.room?.roomNumber || "N/A",
        "Room Type": bill.room?.roomType || "N/A",
        "Room Amount": bill.roomAmount || 0,
        "Food Amount": bill.foodAmount || 0,
        "Extra Amount": bill.extraAmount || 0,
        "Sub Total": bill.subTotal || 0,
        "GST Type": bill.gstType || "NONE",
        "GST %": bill.gstPercent || 0,
        "CGST Amount": bill.cgstAmount || 0,
        "SGST Amount": bill.sgstAmount || 0,
        "IGST Amount": bill.igstAmount || 0,
        "Total GST Amount": bill.gstAmount || 0,
        Discount: bill.discount || 0,
        "Discount Amount": bill.discountAmount || 0,
        "Grand Total": bill.grandTotal || 0,
        "Paid Amount": bill.paidAmount || 0,
        "Pending Amount": bill.pendingAmount || 0,
        "Payment Mode": bill.paymentMode || "N/A",
        "Payment Status": bill.paymentStatus || "N/A",
        "Bill Status": bill.billStatus || "N/A",
        "Company GSTIN": bill.companyGstin || "N/A",
        "Company Name": bill.companyLegalName || "N/A",
        "Company Trade Name": bill.companyTradeName || "N/A",
        "Company State": bill.companyState || "N/A",
        "GST Verification": bill.gstVerificationStatus || "NOT_PROVIDED",
        "Settlement Status": bill.settlementStatus || "N/A",
        "Billing Due Date": bill.billingDueDate
          ? formatDateShort(bill.billingDueDate)
          : "N/A",
        Notes: bill.notes || "",
      }));

      const ws = XLSX.utils.json_to_sheet(exportData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Bills");
      XLSX.writeFile(wb, `Bills_${format(new Date(), "ddMMyyyy_HHmm")}.xlsx`);

      toast.success("Excel file downloaded successfully", {
        description: `${filteredBills.length} bills exported`,
      });
    } catch (error) {
      logClientError("Dashboard operation failed", error);
      toast.error("Failed to export Excel", {
        description: "Please try again later",
      });
    }
  };

  const handleRefresh = () => {
    fetchBills(true);
    toast.info("Refreshing bills...");
  };

  // ========================================================
  // LOADING STATE
  // ========================================================

  if (loading) {
    return (
      <div className="space-y-6 p-0">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-4 w-64 mt-2" />
          </div>
          <Skeleton className="h-10 w-32" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
        <div className="flex flex-col md:flex-row gap-4">
          <Skeleton className="h-10 flex-1" />
          <Skeleton className="h-10 w-40" />
          <Skeleton className="h-10 w-40" />
        </div>
        <Card>
          <CardContent className="p-0">
            <div className="space-y-4 p-4">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ========================================================
  // MAIN RENDER
  // ========================================================

  return (
    <div className="space-y-6 p-4">
      <ApiErrorAlert error={actionError} />

      {/* ====================================================
      HEADER
      ==================================================== */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight flex items-center gap-2">
            <Receipt className="h-8 w-8 text-primary" />
            Billing Dashboard
          </h1>
          <p className="text-muted-foreground text-sm">
            Manage and track all customer bills, payments, and corporate
            settlements
          </p>
        </div>
        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="flex-1 sm:flex-none"
            disabled={filteredBills.length === 0}
          >
            <FileSpreadsheet className="h-4 w-4 mr-2" />
            Export
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            className="flex-1 sm:flex-none"
            disabled={refreshing}
          >
            {refreshing ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4 mr-2" />
            )}
            Refresh
          </Button>
        </div>
      </div>

      {/* SUMMARY CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Gross Billing"
          value={formatCurrency(statistics.totalRevenue)}
          icon={<Receipt className="h-5 w-5" />}
          color="blue"
          subtitle={`${statistics.totalBills} bill${statistics.totalBills === 1 ? "" : "s"}`}
        />
        <StatCard
          title="Collected"
          value={formatCurrency(statistics.totalPaid)}
          icon={<Wallet className="h-5 w-5" />}
          color="green"
          subtitle={`${statistics.collectionRate.toFixed(1)}% collection`}
        />
        <StatCard
          title="Outstanding"
          value={formatCurrency(statistics.totalPending)}
          icon={<Clock className="h-5 w-5" />}
          color={statistics.totalPending > 0 ? "amber" : "green"}
          subtitle={`${statistics.partialCount + statistics.pendingCount} open bill${statistics.partialCount + statistics.pendingCount === 1 ? "" : "s"}`}
        />
        <StatCard
          title="Tie-Up Bills"
          value={statistics.tieUpBills}
          icon={<Briefcase className="h-5 w-5" />}
          color="indigo"
          subtitle={`${statistics.companyBills} corporate • ${statistics.individualBills} individual`}
        />
      </div>

      {/* ====================================================
      TABS & FILTERS
      ==================================================== */}
      <Card className="border border-gray-100 shadow-sm">
        <CardContent className="p-4 space-y-4">
          {/* Tabs */}
          <Tabs
            value={activeTab}
            onValueChange={setActiveTab}
            className="w-full"
          >
            <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 h-auto">
              <TabsTrigger value="all" className="text-xs sm:text-sm py-2">
                All Bills
              </TabsTrigger>
              <TabsTrigger value="tie_up" className="text-xs sm:text-sm py-2">
                Tie-Up
              </TabsTrigger>
              <TabsTrigger
                value="corporate"
                className="text-xs sm:text-sm py-2"
              >
                Corporate
              </TabsTrigger>
              <TabsTrigger
                value="individual"
                className="text-xs sm:text-sm py-2"
              >
                Individual
              </TabsTrigger>
              <TabsTrigger value="urp" className="text-xs sm:text-sm py-2">
                URP
              </TabsTrigger>
              <TabsTrigger value="pending" className="text-xs sm:text-sm py-2">
                Pending
              </TabsTrigger>
              <TabsTrigger value="overdue" className="text-xs sm:text-sm py-2">
                Overdue
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {/* Search & Filters */}
          <div className="flex flex-col lg:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by bill #, customer, room, GSTIN, company..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 pr-4"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Select value={paymentFilter} onValueChange={setPaymentFilter}>
                <SelectTrigger className="w-full sm:w-[140px]">
                  <Filter className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Payment" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Payments</SelectItem>
                  <SelectItem value="PAID">✅ Paid</SelectItem>
                  <SelectItem value="PARTIAL">⚡ Partial</SelectItem>
                  <SelectItem value="PENDING">⏳ Pending</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={billingModeFilter}
                onValueChange={setBillingModeFilter}
              >
                <SelectTrigger className="w-full sm:w-[150px]">
                  <Building2 className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Mode" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Modes</SelectItem>
                  <SelectItem value="INDIVIDUAL">👤 Individual</SelectItem>
                  <SelectItem value="CORPORATE">🏢 Corporate</SelectItem>
                  <SelectItem value="TIE_UP">🤝 Tie-Up</SelectItem>
                  <SelectItem value="URP">📋 URP</SelectItem>
                </SelectContent>
              </Select>

              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-full sm:w-[140px]">
                  <Tag className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Status</SelectItem>
                  <SelectItem value="GENERATED">📄 Generated</SelectItem>
                  <SelectItem value="PAID">✅ Paid</SelectItem>
                  <SelectItem value="CANCELLED">❌ Cancelled</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={dateRange}
                onValueChange={(v) => setDateRange(v as typeof dateRange)}
              >
                <SelectTrigger className="w-full sm:w-[140px]">
                  <Calendar className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Date" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="today">Today</SelectItem>
                  <SelectItem value="week">This Week</SelectItem>
                  <SelectItem value="month">This Month</SelectItem>
                  <SelectItem value="all">All Time</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Results count & sort */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm text-muted-foreground">
              Showing{" "}
              <span className="font-medium text-foreground">
                {filteredBills.length}
              </span>{" "}
              bills
              {activeTab !== "all" && ` in "${activeTab}"`}
              {searchTerm && ` matching "${searchTerm}"`}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Sort by:</span>
              <Select
                value={sortBy}
                onValueChange={(v) => setSortBy(v as typeof sortBy)}
              >
                <SelectTrigger className="w-[120px] h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="date">Date</SelectItem>
                  <SelectItem value="amount">Amount</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                </SelectContent>
              </Select>
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  setSortOrder(sortOrder === "asc" ? "desc" : "asc")
                }
                className="h-8 px-2"
              >
                {sortOrder === "asc" ? (
                  <ArrowUpRight className="h-4 w-4" />
                ) : (
                  <ArrowDownRight className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Corporate Overdue Alert */}
      {tabFilteredBills.some((b) => isOverdue(b)) && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg p-4 flex items-start gap-3 shadow-sm mb-4">
          <AlertTriangle className="h-5 w-5 text-red-600 mt-0.5 shrink-0" />
          <div className="flex-1">
            <h4 className="text-sm font-semibold text-red-900">
              Overdue Tie-Up Bills Detected
            </h4>
            <p className="text-sm mt-1 text-red-700">
              There are Tie-Up bills that have exceeded their settlement due
              date. Please review the outstanding balance.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="bg-white border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
            onClick={() => setActiveTab("overdue")}
          >
            View Overdue
          </Button>
        </div>
      )}

      {/* ====================================================
    BILLS TABLE
    ==================================================== */}
      <Card className="border border-gray-100 shadow-sm overflow-hidden">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="min-w-[140px] font-semibold">
                    Bill #
                  </TableHead>

                  <TableHead className="min-w-[100px] font-semibold">
                    Mode
                  </TableHead>

                  <TableHead className="min-w-[160px] font-semibold">
                    Customer / Company
                  </TableHead>

                  <TableHead className="min-w-[100px] font-semibold">
                    Room
                  </TableHead>

                  <TableHead className="min-w-[120px] font-semibold text-right">
                    Gross Total
                  </TableHead>

                  <TableHead className="min-w-[120px] font-semibold text-right">
                    Advance
                  </TableHead>

                  <TableHead className="min-w-[130px] font-semibold text-right">
                    Total Payable
                  </TableHead>

                  <TableHead className="min-w-[120px] font-semibold text-right">
                    Balance
                  </TableHead>

                  <TableHead className="min-w-[130px] font-semibold">
                    Payment
                  </TableHead>

                  <TableHead className="min-w-[110px] font-semibold">
                    Bill Status
                  </TableHead>

                  <TableHead className="min-w-[120px] font-semibold">
                    GST Type
                  </TableHead>

                  <TableHead className="min-w-[130px] font-semibold">
                    Settlement
                  </TableHead>

                  <TableHead className="min-w-[150px] font-semibold">
                    Date
                  </TableHead>

                  <TableHead className="w-[80px] text-right font-semibold">
                    Actions
                  </TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {paginatedBills.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={14} className="text-center py-12">
                      <div className="flex flex-col items-center gap-2 text-muted-foreground">
                        <Receipt className="h-12 w-12 opacity-20" />

                        <p className="text-lg font-medium">No bills found</p>

                        <p className="text-sm">Try adjusting your filters</p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedBills.map((bill) => {
                    const overdue = isOverdue(bill);

                    const grossTotal = Number(
                      bill.grossTotalAmount ?? bill.grandTotal ?? 0,
                    );

                    const advancePaid = Number(bill.advancePaidAmount ?? 0);

                    const totalPayable = Number(
                      bill.totalPayableAmount ??
                        Math.max(0, grossTotal - advancePaid),
                    );

                    const settlementPaid = Number(
                      bill.settlementPaidAmount ?? 0,
                    );

                    const currentBalance = Number(
                      bill.currentBalanceAmount ?? bill.pendingAmount ?? 0,
                    );

                    return (
                      <TableRow
                        key={bill._id || bill.bill_id || bill.billId}
                        className={`hover:bg-muted/30 transition-colors ${
                          overdue ? "bg-red-50/50" : ""
                        }`}
                      >
                        {/* Bill */}
                        <TableCell>
                          <div className="font-semibold text-primary">
                            {bill.billNumber}
                          </div>

                          <div className="text-xs text-muted-foreground">
                            {formatRelativeDate(bill.createdAt)}
                          </div>

                          {overdue && (
                            <div className="text-xs text-red-600 flex items-center gap-1 mt-0.5">
                              <AlertTriangle className="h-3 w-3" />
                              Overdue
                            </div>
                          )}
                        </TableCell>

                        {/* Mode */}
                        <TableCell>
                          <BillingModeBadge
                            mode={bill.billingMode || "INDIVIDUAL"}
                          />
                        </TableCell>

                        {/* Customer / Company */}
                        <TableCell>
                          <div className="font-medium">
                            {(bill.billingMode === "CORPORATE" ||
                              bill.billingMode === "TIE_UP") &&
                            bill.companyLegalName
                              ? bill.companyLegalName
                              : bill.customer?.name || "N/A"}
                          </div>

                          {(bill.billingMode === "CORPORATE" ||
                            bill.billingMode === "TIE_UP") &&
                            bill.companyGstin && (
                              <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                                <Building2 className="h-3 w-3" />

                                {bill.companyGstin}
                              </div>
                            )}

                          <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                            <Phone className="h-3 w-3" />

                            {bill.customer?.mobile || "N/A"}
                          </div>
                        </TableCell>

                        {/* Room */}
                        <TableCell>
                          <div className="font-medium">
                            #{bill.room?.roomNumber || "N/A"}
                          </div>

                          <div className="text-xs text-muted-foreground">
                            {bill.room?.roomType || "N/A"}
                          </div>
                        </TableCell>

                        {/* Gross Total */}
                        <TableCell className="text-right">
                          <div className="font-semibold text-foreground">
                            {formatCurrency(grossTotal)}
                          </div>

                          <div className="text-[10px] text-muted-foreground mt-0.5">
                            Invoice
                          </div>
                        </TableCell>

                        {/* Advance */}
                        <TableCell className="text-right">
                          <div
                            className={`font-semibold ${
                              advancePaid > 0
                                ? "text-amber-600"
                                : "text-muted-foreground"
                            }`}
                          >
                            {formatCurrency(advancePaid)}
                          </div>

                          <div className="text-[10px] text-muted-foreground mt-0.5">
                            Before settlement
                          </div>
                        </TableCell>

                        {/* Actual Total Payable */}
                        <TableCell className="text-right">
                          <div className="font-bold text-indigo-600">
                            {formatCurrency(totalPayable)}
                          </div>

                          <div className="text-[10px] text-muted-foreground mt-0.5">
                            After advance
                          </div>
                        </TableCell>

                        {/* Current Balance */}
                        <TableCell className="text-right">
                          <div
                            className={`font-bold ${
                              currentBalance > 0
                                ? "text-red-600"
                                : "text-emerald-600"
                            }`}
                          >
                            {formatCurrency(currentBalance)}
                          </div>

                          <div className="text-[10px] text-muted-foreground mt-0.5">
                            {currentBalance > 0
                              ? `${formatCurrency(settlementPaid)} settled`
                              : "Settled"}
                          </div>
                        </TableCell>

                        {/* Payment Status */}
                        <TableCell>
                          {getPaymentStatusBadge(bill.paymentStatus)}
                        </TableCell>

                        {/* Bill Status */}
                        <TableCell>
                          {getBillStatusBadge(bill.billStatus)}
                        </TableCell>

                        {/* GST */}
                        <TableCell>
                          <div className="flex items-center gap-1">
                            {getGstTypeBadge(bill.gstType)}

                            {bill.isGstInvoice && (
                              <Badge
                                variant="outline"
                                className="text-xs bg-blue-50 text-blue-700 border-blue-200"
                              >
                                <ShieldCheck className="h-3 w-3 mr-0.5" />
                                GST
                              </Badge>
                            )}
                          </div>
                        </TableCell>

                        {/* Settlement */}
                        <TableCell>
                          <SettlementStatusBadge
                            status={bill.settlementStatus || "NOT_APPLICABLE"}
                          />

                          {bill.billingDueDate &&
                            bill.billingMode === "TIE_UP" && (
                              <div
                                className={`text-xs mt-1 flex items-center gap-1 ${
                                  overdue
                                    ? "text-red-600 font-medium"
                                    : "text-muted-foreground"
                                }`}
                              >
                                <CalendarClock className="h-3 w-3" />
                                Due: {formatDateShort(bill.billingDueDate)}
                              </div>
                            )}
                        </TableCell>

                        {/* Date */}
                        <TableCell>
                          <div className="text-sm">
                            {format(new Date(bill.createdAt), "dd MMM yyyy")}
                          </div>

                          <div className="text-xs text-muted-foreground">
                            {format(new Date(bill.createdAt), "hh:mm a")}
                          </div>
                        </TableCell>

                        {/* Actions */}
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                              >
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>

                            <DropdownMenuContent align="end" className="w-48">
                              <DropdownMenuItem
                                onClick={() => handleViewBill(bill)}
                              >
                                <Eye className="h-4 w-4 mr-2" />
                                View Details
                              </DropdownMenuItem>

                              <DropdownMenuItem
                                onClick={() => handleDownloadPDF(bill)}
                              >
                                <Download className="h-4 w-4 mr-2" />
                                Download PDF
                              </DropdownMenuItem>

                              {bill.billingMode === "TIE_UP" &&
                                currentBalance > 0 && (
                                  <>
                                    <div className="h-px bg-border my-1" />

                                    <DropdownMenuItem
                                      onClick={() => openPaymentDialog(bill)}
                                      className="text-amber-600 focus:text-amber-700 focus:bg-amber-50"
                                    >
                                      <CircleDollarSign className="h-4 w-4 mr-2" />
                                      Record Settlement
                                    </DropdownMenuItem>
                                  </>
                                )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* ====================================================
      PAGINATION
      ==================================================== */}
      {filteredBills.length > 0 && (
        <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
          <div className="text-sm text-muted-foreground">
            Showing {(currentPage - 1) * itemsPerPage + 1} to{" "}
            {Math.min(currentPage * itemsPerPage, filteredBills.length)} of{" "}
            {filteredBills.length} entries
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
              disabled={currentPage === 1}
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>
            <div className="flex items-center gap-1">
              {[...Array(Math.min(totalPages, 5))].map((_, i) => {
                let pageNum = i + 1;
                if (totalPages > 5) {
                  if (currentPage > 3) {
                    pageNum = currentPage - 2 + i;
                    if (pageNum > totalPages) return null;
                  }
                }
                return (
                  <Button
                    key={pageNum}
                    variant={currentPage === pageNum ? "default" : "outline"}
                    size="sm"
                    onClick={() => setCurrentPage(pageNum)}
                    className="w-8 h-8 p-0"
                  >
                    {pageNum}
                  </Button>
                );
              })}
              {totalPages > 5 && currentPage < totalPages - 2 && (
                <>
                  <span className="text-sm">...</span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(totalPages)}
                    className="w-8 h-8 p-0"
                  >
                    {totalPages}
                  </Button>
                </>
              )}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setCurrentPage((prev) => Math.min(prev + 1, totalPages))
              }
              disabled={currentPage === totalPages}
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* ====================================================
      VIEW BILL DIALOG
      ==================================================== */}
      <Dialog open={isViewDialogOpen} onOpenChange={setIsViewDialogOpen}>
        <DialogContent className="max-w-5xl h-[90vh] flex flex-col p-0 overflow-hidden">
          <ApiErrorAlert error={actionError} />

          {/* Fixed Header */}
          <DialogHeader className="px-6 py-4 border-b bg-background sticky top-0 z-10">
            <div className="flex items-center justify-between">
              <div>
                <DialogTitle className="text-xl flex items-center gap-2">
                  <Receipt className="h-5 w-5 text-primary" />
                  Bill Details
                </DialogTitle>
                <DialogDescription className="text-sm">
                  Complete bill information with GST and payment details
                </DialogDescription>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {selectedBill && (
                  <>
                    <BillingModeBadge
                      mode={selectedBill.billingMode || "INDIVIDUAL"}
                    />
                    {getPaymentStatusBadge(selectedBill.paymentStatus)}
                    {getBillStatusBadge(selectedBill.billStatus)}
                    {getGstTypeBadge(selectedBill.gstType)}
                  </>
                )}
              </div>
            </div>
          </DialogHeader>

          {/* Scrollable Body */}
          {selectedBill && (
            <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scroll">
              {/* Bill Header */}
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 p-4 bg-gradient-to-r from-primary/5 to-primary/10 rounded-lg border border-primary/20">
                <div>
                  <div className="text-sm text-muted-foreground">
                    Bill Number
                  </div>
                  <div className="text-2xl font-bold text-primary">
                    {selectedBill.billNumber}
                  </div>
                </div>
                <div className="flex flex-wrap gap-4">
                  <div>
                    <div className="text-sm text-muted-foreground">
                      Generated
                    </div>
                    <div className="font-medium">
                      {formatDate(selectedBill.createdAt)}
                    </div>
                  </div>
                  <div>
                    <div className="text-sm text-muted-foreground">
                      Last Updated
                    </div>
                    <div className="font-medium">
                      {formatRelativeDate(selectedBill.updatedAt)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Overdue Alert */}
              {isOverdue(selectedBill) && (
                <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
                  <AlertTriangle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-red-800">
                      Payment Overdue
                    </div>
                    <div className="text-sm text-red-700">
                      This Tie-Up bill was due on{" "}
                      {formatDateShort(selectedBill.billingDueDate!)} and has a
                      pending amount of{" "}
                      {formatCurrency(selectedBill.pendingAmount)}.
                    </div>
                  </div>
                </div>
              )}

              {/* Customer & Room Info */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2">
                      <User className="h-4 w-4 text-primary" />
                      Customer Details
                      {(selectedBill.billingMode === "CORPORATE" ||
                        selectedBill.billingMode === "TIE_UP") && (
                        <Badge
                          variant="outline"
                          className="ml-2 bg-blue-50 text-blue-700"
                        >
                          <Building2 className="h-3 w-3 mr-1" />
                          B2B
                        </Badge>
                      )}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-1">
                    {/* Company Info */}
                    {(selectedBill.billingMode === "CORPORATE" ||
                      selectedBill.billingMode === "TIE_UP") &&
                      selectedBill.companyGstin && (
                        <div className="p-3 bg-blue-50 rounded-lg mb-3 space-y-1">
                          <div className="font-semibold text-blue-800">
                            {selectedBill.companyLegalName ||
                              selectedBill.companyTradeName ||
                              "Company"}
                          </div>
                          {selectedBill.companyTradeName &&
                            selectedBill.companyTradeName !==
                              selectedBill.companyLegalName && (
                              <div className="text-sm text-blue-600">
                                Trade Name: {selectedBill.companyTradeName}
                              </div>
                            )}
                          <div className="flex items-center gap-2 text-sm text-blue-700">
                            <Hash className="h-3 w-3" />
                            GSTIN: {selectedBill.companyGstin}
                          </div>
                          {selectedBill.companyState && (
                            <div className="flex items-center gap-2 text-sm text-blue-600">
                              <MapPin className="h-3 w-3" />
                              {selectedBill.companyState}{" "}
                              {selectedBill.companyStateCode &&
                                `(${selectedBill.companyStateCode})`}
                            </div>
                          )}
                          <div className="flex items-center gap-2 mt-1">
                            <GstVerificationBadge
                              status={selectedBill.gstVerificationStatus}
                            />
                          </div>
                        </div>
                      )}

                    {/* Contact Person */}
                    <div className="font-medium text-lg">
                      {selectedBill.customer?.name || "N/A"}
                    </div>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Phone className="h-3 w-3" />
                      {selectedBill.customer?.mobile || "N/A"}
                    </div>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Mail className="h-3 w-3" />
                      {selectedBill.customer?.email || "N/A"}
                    </div>
                    {selectedBill.customer?.address && (
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <MapPin className="h-3 w-3" />
                        {selectedBill.customer.address}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2">
                      <Home className="h-4 w-4 text-primary" />
                      Room & Booking Details
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-1">
                    <div className="font-medium text-lg">
                      Room #{selectedBill.room?.roomNumber || "N/A"}
                    </div>
                    <div className="text-sm text-muted-foreground">
                      {selectedBill.room?.roomType || "N/A"}
                    </div>
                    <div className="text-sm text-muted-foreground">
                      Rent:{" "}
                      {formatCurrency(selectedBill.room?.rentPerNight || 0)} /
                      night
                    </div>
                    {(selectedBill.checkIn || selectedBill.checkOut) && (
                      <>
                        <div className="border-t my-2" />
                        {selectedBill.checkIn && (
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Calendar className="h-3 w-3" />
                            Check-in: {formatDate(selectedBill.checkIn)}
                          </div>
                        )}
                        {selectedBill.checkOut && (
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Calendar className="h-3 w-3" />
                            Check-out: {formatDate(selectedBill.checkOut)}
                          </div>
                        )}
                        {selectedBill.actualCheckIn && (
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Clock className="h-3 w-3" />
                            Actual Check-in:{" "}
                            {formatDate(selectedBill.actualCheckIn)}
                          </div>
                        )}
                        {selectedBill.actualCheckOut && (
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Clock className="h-3 w-3" />
                            Actual Check-out:{" "}
                            {formatDate(selectedBill.actualCheckOut)}
                          </div>
                        )}
                      </>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Tie-Up Settlement Info */}
              {selectedBill.billingMode === "TIE_UP" && (
                <Card className="border-indigo-200 bg-indigo-50/50">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2 text-indigo-800">
                      <Briefcase className="h-4 w-4" />
                      Tie-Up Settlement Details
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <div className="text-xs text-muted-foreground">
                          Billing Cycle
                        </div>
                        <div className="font-medium flex items-center gap-1">
                          <Timer className="h-4 w-4 text-blue-600" />
                          {selectedBill.companyBillingCycle || 30} days
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-muted-foreground">
                          Due Date
                        </div>
                        <div
                          className={`font-medium flex items-center gap-1 ${
                            isOverdue(selectedBill) ? "text-red-600" : ""
                          }`}
                        >
                          <CalendarClock className="h-4 w-4" />
                          {selectedBill.billingDueDate
                            ? formatDateShort(selectedBill.billingDueDate)
                            : "N/A"}
                          {isOverdue(selectedBill) && (
                            <Badge
                              variant="destructive"
                              className="ml-2 text-xs"
                            >
                              Overdue
                            </Badge>
                          )}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-muted-foreground">
                          Settlement Status
                        </div>
                        <SettlementStatusBadge
                          status={selectedBill.settlementStatus || "PENDING"}
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Financial Breakdown */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <IndianRupee className="h-4 w-4 text-primary" />
                    Financial Breakdown
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <div className="flex justify-between items-center p-3 bg-blue-50 rounded-lg">
                      <span className="text-sm text-muted-foreground flex items-center gap-1">
                        <Home className="h-4 w-4" /> Room
                        {selectedBill.roomGstPercent > 0 && (
                          <span className="text-xs text-blue-600">
                            ({selectedBill.roomGstPercent}% GST)
                          </span>
                        )}
                      </span>
                      <span className="font-semibold">
                        {formatCurrency(selectedBill.roomAmount)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center p-3 bg-amber-50 rounded-lg">
                      <span className="text-sm text-muted-foreground flex items-center gap-1">
                        <Utensils className="h-4 w-4" /> Food
                        {selectedBill.foodGstPercent > 0 && (
                          <span className="text-xs text-amber-600">
                            ({selectedBill.foodGstPercent}% GST)
                          </span>
                        )}
                      </span>
                      <span className="font-semibold">
                        {formatCurrency(selectedBill.foodAmount)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center p-3 bg-purple-50 rounded-lg">
                      <span className="text-sm text-muted-foreground flex items-center gap-1">
                        <Package className="h-4 w-4" /> Extra
                        {selectedBill.extraGstPercent > 0 && (
                          <span className="text-xs text-purple-600">
                            ({selectedBill.extraGstPercent}% GST)
                          </span>
                        )}
                      </span>
                      <span className="font-semibold">
                        {formatCurrency(selectedBill.extraAmount)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                      <span className="text-sm text-muted-foreground">
                        Sub Total
                      </span>
                      <span className="font-semibold">
                        {formatCurrency(selectedBill.subTotal)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center p-3 bg-indigo-50 rounded-lg">
                      <span className="text-sm text-muted-foreground flex items-center gap-1">
                        <Receipt className="h-4 w-4" /> Total GST
                      </span>
                      <span className="font-semibold">
                        {formatCurrency(selectedBill.gstAmount)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center p-3 bg-red-50 rounded-lg">
                      <span className="text-sm text-muted-foreground flex items-center gap-1">
                        <Gift className="h-4 w-4" /> Discount
                      </span>
                      <span className="font-semibold text-red-600">
                        -{formatCurrency(selectedBill.discountAmount)}
                      </span>
                    </div>
                  </div>

                  {/* Component-wise GST Breakdown */}
                  {selectedBill.isGstInvoice && selectedBill.gstAmount > 0 && (
                    <div className="mt-4 p-4 bg-indigo-50/50 rounded-lg">
                      <div className="text-xs font-semibold text-indigo-800 uppercase tracking-wide mb-3">
                        GST Breakdown
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                        {selectedBill.roomGstAmount > 0 && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">
                              Room GST
                            </span>
                            <span className="font-medium">
                              {formatCurrency(selectedBill.roomGstAmount)}
                            </span>
                          </div>
                        )}
                        {selectedBill.foodGstAmount > 0 && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">
                              Food GST
                            </span>
                            <span className="font-medium">
                              {formatCurrency(selectedBill.foodGstAmount)}
                            </span>
                          </div>
                        )}
                        {selectedBill.extraGstAmount > 0 && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">
                              Extra GST
                            </span>
                            <span className="font-medium">
                              {formatCurrency(selectedBill.extraGstAmount)}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* CGST/SGST/IGST Split */}
                      <Separator className="my-3 bg-indigo-200" />
                      {selectedBill.gstType === "CGST_SGST" ? (
                        <div className="grid grid-cols-3 gap-3 text-sm">
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">
                              CGST ({selectedBill.cgstPercent}%)
                            </span>
                            <span className="font-medium">
                              {formatCurrency(selectedBill.cgstAmount)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">
                              SGST ({selectedBill.sgstPercent}%)
                            </span>
                            <span className="font-medium">
                              {formatCurrency(selectedBill.sgstAmount)}
                            </span>
                          </div>
                          <div className="flex justify-between border-t pt-2 border-indigo-200 col-span-3 sm:col-span-1">
                            <span className="font-medium">Total GST</span>
                            <span className="font-bold">
                              {formatCurrency(selectedBill.gstAmount)}
                            </span>
                          </div>
                        </div>
                      ) : selectedBill.gstType === "IGST" ? (
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground">
                            IGST ({selectedBill.igstPercent}%)
                          </span>
                          <span className="font-medium">
                            {formatCurrency(selectedBill.igstAmount)}
                          </span>
                        </div>
                      ) : null}

                      {/* Place of Supply */}
                      {selectedBill.placeOfSupply && (
                        <div className="mt-2 text-xs text-indigo-600">
                          Place of Supply: {selectedBill.placeOfSupply}{" "}
                          {selectedBill.placeOfSupplyStateCode &&
                            `(${selectedBill.placeOfSupplyStateCode})`}
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Totals Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {/* Gross Total */}
                <div className="rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50 via-white to-blue-50 p-5 shadow-sm">
                  <div className="flex items-center justify-between mb-2">
                    <div className="text-sm font-medium text-muted-foreground">
                      Gross Total
                    </div>

                    <div className="rounded-lg bg-blue-100 p-2">
                      <Receipt className="h-4 w-4 text-blue-600" />
                    </div>
                  </div>

                  <div className="text-3xl font-bold text-blue-600">
                    {formatCurrency(
                      selectedBill.grossTotalAmount ?? selectedBill.grandTotal,
                    )}
                  </div>

                  <div className="text-xs text-muted-foreground mt-1">
                    Complete invoice amount
                  </div>
                </div>

                {/* Advance Paid */}
                <div className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 via-white to-amber-50 p-5 shadow-sm">
                  <div className="flex items-center justify-between mb-2">
                    <div className="text-sm font-medium text-muted-foreground">
                      Advance Paid
                    </div>

                    <div className="rounded-lg bg-amber-100 p-2">
                      <Wallet className="h-4 w-4 text-amber-600" />
                    </div>
                  </div>

                  <div className="text-3xl font-bold text-amber-600">
                    {formatCurrency(selectedBill.advancePaidAmount ?? 0)}
                  </div>

                  <div className="text-xs text-muted-foreground mt-1">
                    Paid before settlement
                  </div>
                </div>

                {/* Total Payable */}
                <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50 via-white to-indigo-50 p-5 shadow-sm">
                  <div className="flex items-center justify-between mb-2">
                    <div className="text-sm font-medium text-muted-foreground">
                      Total Payable
                    </div>

                    <div className="rounded-lg bg-indigo-100 p-2">
                      <IndianRupee className="h-4 w-4 text-indigo-600" />
                    </div>
                  </div>

                  <div className="text-3xl font-bold text-indigo-600">
                    {formatCurrency(
                      selectedBill.totalPayableAmount ??
                        Math.max(
                          0,
                          Number(selectedBill.grandTotal || 0) -
                            Number(selectedBill.advancePaidAmount || 0),
                        ),
                    )}
                  </div>

                  <div className="text-xs text-muted-foreground mt-1">
                    Gross total minus advance
                  </div>
                </div>

                {/* Current Balance */}
                <div
                  className={`rounded-2xl border p-5 shadow-sm ${
                    Number(
                      selectedBill.currentBalanceAmount ??
                        selectedBill.pendingAmount ??
                        0,
                    ) > 0
                      ? "border-red-200 bg-gradient-to-br from-red-50 via-white to-red-50"
                      : "border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-emerald-50"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="text-sm font-medium text-muted-foreground">
                      Current Balance
                    </div>

                    <div
                      className={`rounded-lg p-2 ${
                        Number(
                          selectedBill.currentBalanceAmount ??
                            selectedBill.pendingAmount ??
                            0,
                        ) > 0
                          ? "bg-red-100"
                          : "bg-emerald-100"
                      }`}
                    >
                      {Number(
                        selectedBill.currentBalanceAmount ??
                          selectedBill.pendingAmount ??
                          0,
                      ) > 0 ? (
                        <Clock className="h-4 w-4 text-red-600" />
                      ) : (
                        <CheckCircle className="h-4 w-4 text-emerald-600" />
                      )}
                    </div>
                  </div>

                  <div
                    className={`text-3xl font-bold ${
                      Number(
                        selectedBill.currentBalanceAmount ??
                          selectedBill.pendingAmount ??
                          0,
                      ) > 0
                        ? "text-red-600"
                        : "text-emerald-600"
                    }`}
                  >
                    {formatCurrency(
                      selectedBill.currentBalanceAmount ??
                        selectedBill.pendingAmount ??
                        0,
                    )}
                  </div>

                  <div className="text-xs text-muted-foreground mt-1">
                    {Number(
                      selectedBill.currentBalanceAmount ??
                        selectedBill.pendingAmount ??
                        0,
                    ) > 0
                      ? `${formatCurrency(
                          selectedBill.settlementPaidAmount ?? 0,
                        )} settled so far`
                      : "Fully settled"}
                  </div>
                </div>
              </div>

              {/* Payment Details */}
              {selectedBill.paymentDetails &&
                selectedBill.paymentDetails.length > 0 && (
                  <Card className="border border-border shadow-sm overflow-hidden">
                    <CardHeader className="pb-3 bg-muted/20 border-b border-border">
                      <CardTitle className="text-sm font-semibold flex items-center gap-2">
                        <div className="p-1.5 rounded-lg bg-primary/10">
                          <Wallet className="h-4 w-4 text-primary" />
                        </div>
                        Payment Details
                      </CardTitle>
                    </CardHeader>

                    <CardContent className="p-4">
                      <div className="space-y-2">
                        {selectedBill.paymentDetails.map((payment, index) => {
                          const isAdvance =
                            String(payment.mode || "").toUpperCase() ===
                              "ADVANCE" ||
                            String(
                              payment.transactionId || "",
                            ).toUpperCase() === "PREVIOUS_ADVANCE";

                          return (
                            <div
                              key={index}
                              className={`flex justify-between items-center p-3 rounded-xl border ${
                                isAdvance
                                  ? "bg-amber-50/60 border-amber-200"
                                  : "bg-muted/40 border-border"
                              }`}
                            >
                              <div className="flex items-center gap-3">
                                <div
                                  className={`rounded-full p-2 ${
                                    isAdvance ? "bg-amber-100" : "bg-primary/10"
                                  }`}
                                >
                                  {getPaymentModeIcon(payment.mode)}
                                </div>

                                <div>
                                  <div className="flex items-center gap-2">
                                    <div className="font-medium">
                                      {payment.mode}
                                    </div>

                                    {isAdvance && (
                                      <Badge
                                        variant="outline"
                                        className="text-[10px] bg-amber-50 text-amber-700 border-amber-200"
                                      >
                                        Advance
                                      </Badge>
                                    )}
                                  </div>

                                  {payment.transactionId && (
                                    <div className="text-xs text-muted-foreground mt-0.5">
                                      Txn: {payment.transactionId}
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div className="text-right">
                                <div
                                  className={`font-semibold ${
                                    isAdvance
                                      ? "text-amber-700"
                                      : "text-green-600"
                                  }`}
                                >
                                  {formatCurrency(payment.amount)}
                                </div>

                                <div className="text-xs text-muted-foreground mt-0.5">
                                  {formatDate(payment.date)}
                                </div>
                              </div>
                            </div>
                          );
                        })}

                        {/* Payment Summary */}
                        <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/40 overflow-hidden">
                          {/* Advance */}
                          {Number(selectedBill.advancePaidAmount || 0) > 0 && (
                            <div className="flex justify-between items-center px-4 py-2.5 border-b border-indigo-100">
                              <span className="text-sm text-muted-foreground">
                                Advance Paid
                              </span>

                              <span className="font-semibold text-amber-600">
                                {formatCurrency(
                                  selectedBill.advancePaidAmount || 0,
                                )}
                              </span>
                            </div>
                          )}

                          {/* Settlement Paid */}
                          <div className="flex justify-between items-center px-4 py-2.5 border-b border-indigo-100">
                            <span className="text-sm text-muted-foreground">
                              Settlement Paid
                            </span>

                            <span className="font-semibold text-green-600">
                              {formatCurrency(
                                selectedBill.settlementPaidAmount || 0,
                              )}
                            </span>
                          </div>

                          {/* Actual bill payable after advance */}
                          <div className="flex justify-between items-center px-4 py-3 bg-indigo-50">
                            <div>
                              <span className="font-bold text-foreground">
                                Total Payable
                              </span>

                              <div className="text-[11px] text-muted-foreground mt-0.5">
                                Gross total minus advance
                              </div>
                            </div>

                            <span className="font-bold text-xl text-indigo-600">
                              {formatCurrency(
                                selectedBill.totalPayableAmount ??
                                  Math.max(
                                    0,
                                    Number(selectedBill.grandTotal || 0) -
                                      Number(
                                        selectedBill.advancePaidAmount || 0,
                                      ),
                                  ),
                              )}
                            </span>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )}

              {/* Notes */}
              {selectedBill.notes && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2">
                      <FileText className="h-4 w-4 text-primary" />
                      Notes
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="p-4 bg-amber-50/50 rounded-lg border border-amber-200/50 whitespace-pre-wrap">
                      {selectedBill.notes}
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          )}

          {/* Fixed Footer */}
          <div className="border-t bg-background p-4 flex justify-end gap-3 sticky bottom-0 z-10">
            {selectedBill && (
              <>
                <Button
                  variant="outline"
                  onClick={() => handleDownloadPDF(selectedBill)}
                >
                  <Download className="h-4 w-4 mr-2" />
                  Download PDF
                </Button>
                {/* <Button
                  variant="outline"
                  onClick={() => handlePrintBill(selectedBill)}
                >
                  <Printer className="h-4 w-4 mr-2" />
                  Print
                </Button> */}
              </>
            )}
            <Button onClick={() => setIsViewDialogOpen(false)}>Close</Button>
          </div>
        </DialogContent>
      </Dialog>
      {/* ====================================================
      UPDATE PAYMENT DIALOG
      ==================================================== */}
      <Dialog open={isPaymentDialogOpen} onOpenChange={setIsPaymentDialogOpen}>
        <DialogContent className="max-w-md">
          <ApiErrorAlert error={actionError} />

          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CircleDollarSign className="h-5 w-5 text-amber-600" />
              Record Tie-Up Settlement
            </DialogTitle>
            <DialogDescription>
              Record a settlement payment for{" "}
              {selectedBill?.companyLegalName || selectedBill?.customer?.name}.
            </DialogDescription>
          </DialogHeader>

          {selectedBill && (
            <div className="space-y-4 py-4">
              <div className="flex justify-between items-center p-3 bg-muted rounded-lg border border-border">
                <span className="text-sm font-medium">Net Payable</span>
                <span className="text-lg font-bold text-red-600">
                  {formatCurrency(selectedBill.pendingAmount)}
                </span>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Payment Amount</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <IndianRupee className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <Input
                    type="number"
                    value={newPaymentAmount}
                    onChange={(e) => setNewPaymentAmount(e.target.value)}
                    className="pl-9"
                    max={selectedBill.pendingAmount}
                    placeholder="Enter amount"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Payment Mode</label>
                <Select
                  value={newPaymentMode}
                  onValueChange={setNewPaymentMode}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CASH">Cash</SelectItem>
                    <SelectItem value="UPI">UPI</SelectItem>
                    <SelectItem value="CARD">Card</SelectItem>
                    <SelectItem value="BANK_TRANSFER">Bank Transfer</SelectItem>
                    <SelectItem value="ONLINE">Online</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {["UPI", "CARD", "BANK_TRANSFER", "ONLINE"].includes(
                newPaymentMode,
              ) && (
                <div className="space-y-2">
                  <label className="text-sm font-medium">
                    Transaction ID / Ref (Optional)
                  </label>
                  <Input
                    value={newPaymentTxnId}
                    onChange={(e) => setNewPaymentTxnId(e.target.value)}
                    placeholder="Enter transaction reference"
                  />
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-3 mt-4">
            <Button
              variant="outline"
              onClick={() => setIsPaymentDialogOpen(false)}
              disabled={isUpdatingPayment}
            >
              Cancel
            </Button>
            <Button
              onClick={submitPaymentUpdate}
              disabled={
                isUpdatingPayment || isActionPending("submitPaymentUpdate")
              }
              className="bg-amber-600 hover:bg-amber-700"
            >
              {isUpdatingPayment ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Updating...
                </>
              ) : (
                <>Record Settlement</>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
