import { exportDisplayedReport, printDisplayedReport } from "@/lib/guest-register";
import { checkoutInputs } from "@/lib/checkout-time";
import { StaffActivityPage } from "@/components/operations/StaffActivityPage";
import { PoliceReportPage } from "@/components/operations/PoliceReportPage";
import { useOperations, rows, str, refName } from "@/components/operations/operations-data";
import { Panel, Pager, Feedback } from "@/components/operations/shared";
import { hasAccess } from "@/lib/permissions";
import { useReadCacheRefresh } from "@/hooks/useReadCacheRefresh";
import { getPageCache, setPageCache, removePageCache } from "@/lib/read-cache";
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
import {
  booking_report,
  customer_report,
  dashboard_report,
  expense_report,
  occupancy_report,
  revenue_report,
  server_post_json,
  module_report,
} from "@/services/Serviceconnection";
import { createFileRoute } from "@tanstack/react-router";
import type { AxiosResponse } from "axios";
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  Bed,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  CircleDollarSign,
  Clock3,
  Filter,
  Home,
  IndianRupee,
  Lock,
  PieChart,
  Printer,
  Receipt,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  useRef,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export const Route = createFileRoute("/app/reports/")({
  component: RouteComponent,
});

// ============================================================
// TYPES
// ============================================================

type BillingMode = "INDIVIDUAL" | "CORPORATE" | "TIE_UP" | "URP" | string;

type ReportId =
  | "dashboard"
  | "booking"
  | "revenue"
  | "customer"
  | "expense"
  | "occupancy" | "hr" | "attendance" | "leave" | "payroll" | "police" | "kitchen" | "inventory" | "corporate";

interface ReportFilters {
  startDate: string;
  endDate: string;
  category?: string;
  bookingType?: string;
  billingMode?: string;
}

interface ToastState {
  show: boolean;
  message: string;
  type: "success" | "error" | "warning";
}

interface BranchBookingRow {
  branch_id?: string;
  branchId?: string;
  branchName?: string | null;
  branchCode?: string | null;
  totalBookings?: number;
  total?: number;
  BOOKED: number;
  CHECKED_IN: number;
  CHECKED_OUT: number;
  CANCELLED: number;
}

interface BookingReportData {
  dailyBookings?: number; hourlyBookings?: number; earlyCheckouts?: number;
  totalBookings: number;
  BOOKED: number;
  CHECKED_IN: number;
  CHECKED_OUT: number;
  CANCELLED: number;
  branchWise: BranchBookingRow[];
}

interface RevenueModeRow {
  billingMode?: BillingMode;
  mode?: BillingMode;
  billCount?: number;
  bills?: number;
  grossRevenue: number;
  advanceCollected?: number;
  totalPayable: number;
  settlementCollected?: number;
  totalCollected?: number;
  collected?: number;
  outstanding: number;
}

interface RevenueTrendRow {
  date: string;
  billCount?: number;
  grossRevenue: number;
  collectedRevenue: number;
  advanceCollected?: number;
  settlementCollected: number;
  outstandingRevenue: number;
}

interface BranchRevenueRow {
  branch_id?: string;
  branchId?: string;
  branchName?: string | null;
  branchCode?: string | null;
  totalBills?: number;
  grossRevenue?: number;
  totalRevenue?: number;
  collectedRevenue?: number;
  pendingRevenue?: number;
  advanceCollected?: number;
  settlementCollected?: number;
  totalPayable?: number;
  roomRevenue?: number;
  kitchenRevenue?: number;
  addonRevenue?: number;
  gstRevenue?: number;
  tieUpOutstanding?: number;
  individualBills?: number;
  corporateBills?: number;
  tieUpBills?: number;
  urpBills?: number;
}

interface RevenueReportData {
  totalBills: number;
  roomRevenue: number;
  kitchenRevenue: number;
  addonRevenue: number;
  discountAmount: number;
  taxableRevenue: number;
  gstRevenue: number;
  grossRevenue: number;
  totalRevenue: number;
  advanceCollected: number;
  totalPayable: number;
  settlementCollected: number;
  collectedRevenue: number;
  pendingRevenue: number;
  paidBills: number;
  partialBills: number;
  pendingBills: number;
  individualBills: number;
  corporateBills: number;
  tieUpBills: number;
  urpBills: number;
  individualRevenue: number;
  corporateRevenue: number;
  tieUpRevenue: number;
  urpRevenue: number;
  tieUpAdvance: number;
  tieUpPayable: number;
  tieUpReceived: number;
  tieUpOutstanding: number;
  tieUpPendingBills: number;
  tieUpPartialBills: number;
  tieUpReceivedBills: number;
  modeWise: RevenueModeRow[];
  dailyTrend: RevenueTrendRow[];
  branchWise: BranchRevenueRow[];
}

interface CustomerReportData {
  totalCustomers: number;
  newCustomers: number;
  repeatCustomers: number;
}

interface ExpenseCategoryRow {
  category: string;
  total: number;
  count: number;
}

interface ExpenseDateRow {
  date: string;
  total: number;
  count: number;
}

interface ExpenseReportData {
  records?: Array<{ expense_id: string; title: string; amount: number; category: string; expenseDate: string; createdBy?: { name?: string } }>;
  largestExpense?: { title: string; amount: number };
  total?: number;
  totalExpense: number;
  categoryWise: ExpenseCategoryRow[];
  dateWise: ExpenseDateRow[];
}

interface OccupancyBranchRow {
  branch_id?: string;
  branchId?: string;
  branchName?: string | null;
  branchCode?: string | null;
  totalRooms: number;
  occupiedRooms: number;
  availableRooms: number;
  maintenanceRooms: number;
  occupancyPercent: number;
}

interface OccupancyRoomRef {
  room_id: string;
  roomNumber: string;
  status: string;
  stays?: Array<Omit<OccupancyRoomRef, "stays"> & { booking_id?: string }>;
  bookingNumber?: string;
  customerName?: string;
  checkInDate?: string;
  checkOutDate?: string;
  actualCheckIn?: string;
  actualCheckOut?: string;
  bookingType?: string;
  ratePerNight?: number;
  hourlyRate?: number;
  roomAmount?: number;
  grandTotal?: number;
  billingDays?: number;
  billingHours?: number;
}

interface OccupancyDailyRow {
  date: string;
  totalRooms: number;
  occupiedRooms: number;
  availableRooms: number;
  maintenanceRooms: number;
  roomBreakdown?: Record<
    "occupied" | "available" | "maintenance",
    OccupancyRoomRef[]
  >;
}

interface OccupancyReportData {
  daily?: OccupancyDailyRow[];
  records?: Array<{ room_id: string; roomNumber: string; status: string; currentStay?: { bookingNumber?: string; customerName?: string; actualCheckIn?: string; checkInDate?: string; checkOutDate?: string }; history: Array<{ status: string; from: string; to: string; booking?: { bookingNumber?: string; customerName?: string; bookingType?: string; actualCheckIn?: string; actualCheckOut?: string; checkInDate?: string; checkOutDate?: string; bill?: { roomAmount?: number; grandTotal?: number; billingDays?: number; billingHours?: number; ratePerNight?: number; hourlyRate?: number } } }> }>;
  total?: number;
  historical?: boolean;
  occupiedRoomDays?: number;
  availableRoomDays?: number;
  bookedRooms?: number;
  checkedInRooms?: number;
  todayCheckIns?: number;
  todayCheckOuts?: number;
  limitations?: string[];

  totalRooms: number;
  occupiedRooms: number;
  availableRooms: number;
  maintenanceRooms: number;
  occupancyPercent: number;
  branchWise: OccupancyBranchRow[];
}

interface RecentBooking {
  bookingNumber?: string;
  customer?: { name?: string; mobile?: string };
  customerId?: { name?: string; mobile?: string };
  room?: { roomNumber?: string; roomType?: string };
  roomId?: { roomNumber?: string; roomType?: string };
  totalAmount?: number;
  bookingStatus?: string;
  createdAt?: string;
}

interface DashboardReportData {
  scope?: "branch" | "hotel" | string;
  active_branch_id?: string | null;

  totalRooms: number;
  availableRooms: number;
  occupiedRooms: number;
  maintenanceRooms: number;
  occupancyRate: number;
  occupancyTrend: number[];

  totalCustomers: number;
  totalBookings: number;
  activeBookings: number;
  BOOKED: number;
  CHECKED_IN: number;
  CHECKED_OUT: number;
  CANCELLED: number;
  todayCheckIns: number;
  todayCheckOuts: number;

  totalBills: number;
  individualBills: number;
  corporateBills: number;
  tieUpBills: number;
  urpBills: number;
  paidBills: number;
  partialBills: number;
  pendingBills: number;

  roomRevenue: number;
  kitchenRevenue: number;
  addonRevenue: number;
  gstRevenue: number;
  grossRevenue: number;
  totalRevenue: number;
  advanceCollected: number;
  totalPayable: number;
  settlementCollected: number;
  collectedRevenue: number;
  pendingRevenue: number;

  tieUpPayable: number;
  tieUpReceived: number;
  tieUpOutstanding: number;

  totalExpense: number;
  netRevenue: number;
  netCashRevenue: number;

  billingModeWise: RevenueModeRow[];
  revenueTrend: number[];
  revenueTrendDetailed: RevenueTrendRow[];
  recentBookings: RecentBooking[];
}

// ============================================================
// CONSTANTS
// ============================================================

const REPORT_TYPES: Array<{
  id: ReportId;
  label: string;
  shortLabel: string;
  icon: typeof Home;
}> = [
  {
    id: "dashboard",
    label: "Dashboard Summary",
    shortLabel: "Dashboard",
    icon: Home,
  },
  {
    id: "booking",
    label: "Booking Report",
    shortLabel: "Bookings",
    icon: Calendar,
  },
  {
    id: "revenue",
    label: "Revenue Report",
    shortLabel: "Revenue",
    icon: TrendingUp,
  },
  {
    id: "customer",
    label: "Customer Report",
    shortLabel: "Customers",
    icon: Users,
  },
  {
    id: "expense",
    label: "Expense Report",
    shortLabel: "Expenses",
    icon: Receipt,
  },
  {
    id: "occupancy",
    label: "Occupancy Report",
    shortLabel: "Occupancy",
    icon: Bed,
  },
  ...([
    ["hr", "Staff / HR Report", "Staff / HR"],
    ["attendance", "Attendance Report", "Attendance"],
    ["leave", "Leave Days Report", "Leave days"],
    ["payroll", "Salary / Payout Report", "Payouts"],
    ["police", "Police Guest Register", "Police"],
    ["kitchen", "Kitchen / Food Report", "Kitchen"],
    ["inventory", "Inventory Movement Report", "Inventory"],
    ["corporate", "Corporate / Tie-Up Report", "Corporate"],
  ] as const).map(([id, label, shortLabel]) => ({ id, label, shortLabel, icon: Users })),
];

// ============================================================
// HELPERS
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
    return Array.isArray(user.permissions) ? user.permissions : [];
  } catch {
    return [];
  }
}

function hasPermission(permission: string): boolean {
  const role = getUserRole();
  const permissions = getUserPermissions();
  if (role === "HOTEL_HEAD" || role === "HOTEL_ADMIN") return true;
  return (
    permissions.includes(permission) ||
    (permission === "view_reports" && permissions.includes("view_report"))
  );
}

function money(value: number | null | undefined): string {
  const amount = Number(value || 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatDate(dateString?: string): string {
  if (!dateString) return "-";
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function percent(value: number, total: number): number {
  if (!total) return 0;
  return Math.max(
    0,
    Math.min(100, (Number(value || 0) / Number(total || 1)) * 100),
  );
}

function statusClass(status?: string): string {
  switch (status) {
    case "BOOKED":
      return "bg-blue-500/10 text-blue-700 border-blue-200";
    case "CHECKED_IN":
      return "bg-emerald-500/10 text-emerald-700 border-emerald-200";
    case "CHECKED_OUT":
      return "bg-slate-500/10 text-slate-700 border-slate-200";
    case "CANCELLED":
      return "bg-red-500/10 text-red-700 border-red-200";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

function statusLabel(status?: string): string {
  return status ? status.replaceAll("_", " ") : "-";
}

function modeLabel(mode?: BillingMode): string {
  if (!mode) return "Unknown";
  if (mode === "TIE_UP") return "Tie-Up";
  return mode.replaceAll("_", " ");
}

function getDefaultDateRange(): ReportFilters {
  const endDate = checkoutInputs().date;
  return { startDate: `${endDate.slice(0, 7)}-01`, endDate };
}

function fmtDateTime(value?: string): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function fmtDateOnly(value?: string): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function StatCard({
  label,
  value,
  note,
  icon: Icon,
  valueClass = "text-foreground",
}: {
  label: string;
  value: ReactNode;
  note?: string;
  icon: typeof Home;
  valueClass?: string;
}) {
  return (
    <div className="group rounded-2xl border border-border bg-card p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md md:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground md:text-sm">
            {label}
          </p>
          <div
            className={`mt-1 truncate text-xl font-bold md:text-2xl ${valueClass}`}
          >
            {value}
          </div>
          {note ? (
            <p className="mt-1 text-[11px] text-muted-foreground md:text-xs">
              {note}
            </p>
          ) : null}
        </div>
        <div className="rounded-xl border border-border bg-muted/40 p-2.5 transition-colors group-hover:bg-muted">
          <Icon className="h-4 w-4 text-muted-foreground md:h-5 md:w-5" />
        </div>
      </div>
    </div>
  );
}

function SectionCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div className="border-b border-border px-4 py-4 md:px-5">
        <h3 className="text-sm font-semibold text-foreground md:text-base">
          {title}
        </h3>
        {subtitle ? (
          <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
        ) : null}
      </div>
      <div className="p-4 md:p-5">{children}</div>
    </section>
  );
}

function ProgressRow({
  label,
  value,
  total,
  display,
  barClass,
}: {
  label: string;
  value: number;
  total: number;
  display?: string;
  barClass: string;
}) {
  const width = percent(value, total);
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3 text-xs sm:text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-semibold text-foreground">
          {display ?? value}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className={`h-full rounded-full transition-all ${barClass}`}
          style={{ width: `${width}%` }}
        />
      </div>
    </div>
  );
}

// ============================================================
// OCCUPANCY DIALOG
// ============================================================

const OCCUPANCY_GROUP_LABELS: Record<
  "occupied" | "available" | "maintenance",
  string
> = {
  occupied: "Occupied / Booked",
  available: "Available",
  maintenance: "Maintenance",
};

function RoomDayDetails({ day }: { day: OccupancyDailyRow }) {
  const dateLabel = fmtDateOnly(`${day.date}T00:00:00+05:30`);
  const groups = day.roomBreakdown;
  const groupOrder = ["occupied", "available", "maintenance"] as const;

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-muted/40 p-3 text-sm">
        <div className="flex flex-wrap gap-x-6 gap-y-1">
          <span>
            <b>Date:</b> {dateLabel}
          </span>
          <span>
            <b>Total:</b> {day.totalRooms}
          </span>
          <span>
            <b>Occupied:</b> {day.occupiedRooms}
          </span>
          <span>
            <b>Available:</b> {day.availableRooms}
          </span>
          <span>
            <b>Maintenance:</b> {day.maintenanceRooms}
          </span>
        </div>
      </div>

      {!groups ? (
        <p className="text-sm text-muted-foreground">
          Room details unavailable. Refresh the report.
        </p>
      ) : (
        groupOrder.map((group) => {
          const rooms = groups[group] || [];
          const isOccupied = group === "occupied";
          return (
            <section key={group} className="rounded-xl border border-border">
              <header className="border-b border-border px-3 py-2">
                <h4 className="text-sm font-semibold">
                  {OCCUPANCY_GROUP_LABELS[group]}{" "}
                  <span className="font-normal text-muted-foreground">
                    ({rooms.length})
                  </span>
                </h4>
              </header>
              {rooms.length === 0 ? (
                <p className="px-3 py-3 text-sm text-muted-foreground">
                  No rooms.
                </p>
              ) : isOccupied ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs text-muted-foreground">
                        <th className="px-3 py-2 font-medium">Room</th>
                        <th className="px-3 py-2 font-medium">Status</th>
                        <th className="px-3 py-2 font-medium">Booking #</th>
                        <th className="px-3 py-2 font-medium">Customer</th>
                        <th className="px-3 py-2 font-medium">Check-in</th>
                        <th className="px-3 py-2 font-medium">Check-out</th>
                        <th className="px-3 py-2 font-medium">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {rooms.flatMap((room) =>
                        room.stays?.length
                          ? room.stays.map((stay) => ({ ...room, ...stay }))
                          : [room],
                      ).map((room, index) => (
                        <tr key={`${room.room_id}-${index}`}>
                          <td className="px-3 py-2 font-semibold">
                            {room.roomNumber || "—"}
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusClass(
                                room.status,
                              )}`}
                            >
                              {room.status === "BOOKED"
                                ? "Booked"
                                : statusLabel(room.status)}
                            </span>
                          </td>
                          <td className="px-3 py-2">
                            {room.bookingNumber || "—"}
                          </td>
                          <td className="px-3 py-2">
                            {room.customerName || "—"}
                          </td>
                          <td className="px-3 py-2">
                            <div>
                              {fmtDateTime(
                                room.actualCheckIn || room.checkInDate,
                              )}
                            </div>
                            {room.checkInDate && room.actualCheckIn ? (
                              <div className="text-[11px] text-muted-foreground">
                                Planned: {fmtDateOnly(room.checkInDate)}
                              </div>
                            ) : null}
                          </td>
                          <td className="px-3 py-2">
                            <div>
                              {fmtDateTime(
                                room.actualCheckOut || room.checkOutDate,
                              )}
                            </div>
                            {room.checkOutDate && room.actualCheckOut ? (
                              <div className="text-[11px] text-muted-foreground">
                                Planned: {fmtDateOnly(room.checkOutDate)}
                              </div>
                            ) : null}
                          </td>
                          <td className="px-3 py-2 font-medium">
                            {room.grandTotal != null
                              ? money(room.grandTotal)
                              : room.roomAmount != null
                                ? money(room.roomAmount)
                                : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <ul className="divide-y divide-border">
                  {rooms.map((room) => (
                    <li
                      key={room.room_id}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                    >
                      <span>Room {room.roomNumber}</span>
                      <span className="text-xs text-muted-foreground">
                        {statusLabel(room.status)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })
      )}
    </div>
  );
}

function RoomDayDetailDialog({
  day,
  onClose,
}: {
  day: OccupancyDailyRow;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="occupancy-dialog-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl bg-card shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="min-w-0">
            <h3
              id="occupancy-dialog-title"
              className="text-base font-semibold"
            >
              Occupancy details · {fmtDateOnly(`${day.date}T00:00:00+05:30`)}
            </h3>
            <p className="text-xs text-muted-foreground">
              Room-wise status, check-in/out and billing
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <RoomDayDetails day={day} />
        </div>
        <div className="flex justify-end border-t border-border px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// MAIN
// ============================================================

function RouteComponent() {
  const reportRef = useRef<HTMLDivElement>(null);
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

  const [detailPage, setDetailPage] = useState(1);
  const [occupancyDialogDate, setOccupancyDialogDate] = useState<string | null>(
    null,
  );
  const [occupancyLive, setOccupancyLive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedReport, setSelectedReport] = useState<ReportId>(() => {
    const saved = sessionStorage.getItem("selectedReport") as ReportId | null;
    return saved && REPORT_TYPES.some((item) => item.id === saved)
      ? saved
      : "dashboard";
  });
  const [filters, setFilters] = useState<ReportFilters>(getDefaultDateRange());
  const [toast, setToast] = useState<ToastState>({
    show: false,
    message: "",
    type: "success",
  });

  const [dashboardData, setDashboardData] =
    useState<DashboardReportData | null>(null);
  const [bookingData, setBookingData] = useState<BookingReportData | null>(
    null,
  );
  const [revenueData, setRevenueData] = useState<RevenueReportData | null>(
    null,
  );
  const [customerData, setCustomerData] = useState<CustomerReportData | null>(
    null,
  );
  const [expenseData, setExpenseData] = useState<ExpenseReportData | null>(
    null,
  );
  const [occupancyData, setOccupancyData] =
    useState<OccupancyReportData | null>(null);

  const canViewReports = hasPermission("view_reports");

  const activeReportMeta = useMemo(
    () =>
      REPORT_TYPES.find((item) => item.id === selectedReport) ||
      REPORT_TYPES[0],
    [selectedReport],
  );

  const occupancyDialogRow = useMemo(
    () =>
      occupancyData?.daily?.find((d) => d.date === occupancyDialogDate) || null,
    [occupancyData, occupancyDialogDate],
  );

  const fetchReport = useCallback(
    async (isRefresh = false, background = false) => {
      const request = startRequest("fetchReport");
      clearActionError();

      if (!canViewReports) return;
      if (["hr", "attendance", "leave", "payroll", "police", "kitchen", "inventory", "corporate"].includes(selectedReport)) { setLoading(false); setRefreshing(false); return; }

      const branchId = localStorage.getItem("branch-id");
      const payload: Record<string, string> = {};

      if (branchId) payload.branch_id = branchId;

      // Occupancy API is live and does not use date range.
      if (selectedReport !== "occupancy" || !occupancyLive) {
        if (filters.startDate) payload.startDate = filters.startDate;
        if (filters.endDate) payload.endDate = filters.endDate;
      }

      payload.page = String(detailPage);
      if (selectedReport === "expense" && filters.category) payload.category = filters.category;
      if (["booking", "revenue"].includes(selectedReport) && filters.bookingType) payload.bookingType = filters.bookingType;
      if (selectedReport === "revenue" && filters.billingMode) payload.billingMode = filters.billingMode;
      const cacheKey = `${selectedReport === "occupancy" ? "report_v7" : "report_v3"}_${selectedReport}_${branchId || "all"}_${filters.startDate || "none"}_${filters.endDate || "none"}_${detailPage}_${occupancyLive}_${filters.category || "all"}_${filters.bookingType || "all"}_${filters.billingMode || "all"}`;

      try {
        if (!isRefresh) {
          const cached = getPageCache(cacheKey);
          if (cached) {
            try {
              const parsed = JSON.parse(cached);
              if (selectedReport === "dashboard") setDashboardData(parsed);
              if (selectedReport === "booking") setBookingData(parsed);
              if (selectedReport === "revenue") setRevenueData(parsed);
              if (selectedReport === "customer") setCustomerData(parsed);
              if (selectedReport === "expense") setExpenseData(parsed);
              if (selectedReport === "occupancy") setOccupancyData(parsed);
            } catch {
              if (!request.isCurrent()) return;

              removePageCache(cacheKey);
            }
          }
        }

        if (isRefresh && !background) setRefreshing(true);
        else if (!background && !getPageCache(cacheKey)) setLoading(true);

        let response: AxiosResponse;

        if (selectedReport === "dashboard") {
          response = await server_post_json(dashboard_report, payload, {
            signal: request.signal,
            cache: isRefresh ? "reload" : "default",
          });
          if (!request.isCurrent()) return;
        } else if (selectedReport === "booking") {
          response = await server_post_json(booking_report, payload, {
            signal: request.signal,
            cache: isRefresh ? "reload" : "default",
          });
          if (!request.isCurrent()) return;
        } else if (selectedReport === "revenue") {
          response = await server_post_json(revenue_report, payload, {
            signal: request.signal,
            cache: isRefresh ? "reload" : "default",
          });
          if (!request.isCurrent()) return;
        } else if (selectedReport === "customer") {
          response = await server_post_json(customer_report, payload, {
            signal: request.signal,
            cache: isRefresh ? "reload" : "default",
          });
          if (!request.isCurrent()) return;
        } else if (selectedReport === "expense") {
          response = await server_post_json(expense_report, payload, {
            signal: request.signal,
            cache: isRefresh ? "reload" : "default",
          });
          if (!request.isCurrent()) return;
        } else {
          response = await server_post_json(occupancy_report, payload, {
            signal: request.signal,
            cache: isRefresh ? "reload" : "default",
          });
          if (!request.isCurrent()) return;
        }

        if (!response?.data?.success) {
          throw new Error(response?.data?.message || "Failed to fetch report");
        }

        const data = response.data.data || {};

        if (selectedReport === "dashboard") setDashboardData(data);
        if (selectedReport === "booking") setBookingData(data);
        if (selectedReport === "revenue") setRevenueData(data);
        if (selectedReport === "customer") setCustomerData(data);
        if (selectedReport === "expense") setExpenseData(data);
        if (selectedReport === "occupancy") setOccupancyData(data);

        setPageCache(cacheKey, JSON.stringify(data));

        if (isRefresh) showToast("Report refreshed successfully", "success");
      } catch (error: unknown) {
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
      canViewReports,
      selectedReport,
      filters.startDate,
      filters.endDate,
      filters.category, filters.bookingType, filters.billingMode, detailPage, occupancyLive,
      showToast,
      reportActionError,
      startRequest,
      clearActionError,
    ],
  );
  useReadCacheRefresh(() => {
    fetchReport(false, true);
  });

  useEffect(() => {
    if (!canViewReports) return;
    const savedFilters = sessionStorage.getItem("reportFilters");
    if (!savedFilters) return;
    try {
      const parsed = JSON.parse(savedFilters);
      if (parsed?.startDate !== undefined && parsed?.endDate !== undefined) {
        setFilters(parsed);
      }
    } catch {
      sessionStorage.removeItem("reportFilters");
    }
  }, [canViewReports]);

  useEffect(() => {
    if (!canViewReports) return;
    const timer = scheduleTimeout(() => void fetchReport(), 120);
    return () => window.clearTimeout(timer);
  }, [canViewReports, selectedReport, fetchReport, scheduleTimeout]);

  const handleReportChange = (reportId: ReportId) => {
    setDetailPage(1);
    setOccupancyDialogDate(null);
    setSelectedReport(reportId);
    sessionStorage.setItem("selectedReport", reportId);
  };

  const applyFilters = () => {
    setDetailPage(1);
    setOccupancyDialogDate(null);
    if (
      filters.startDate &&
      filters.endDate &&
      filters.startDate > filters.endDate
    ) {
      showToast("Start date cannot be after end date", "warning");
      return;
    }
    sessionStorage.setItem("reportFilters", JSON.stringify(filters));
    void fetchReport(true);
  };

  const resetFilters = () => {
    const next = getDefaultDateRange();
    setFilters(next);
    sessionStorage.setItem("reportFilters", JSON.stringify(next));
  };

  if (!canViewReports) {
    return (
      <div className="mx-auto max-w-6xl p-3 sm:p-4">
        <div className="rounded-2xl border border-border bg-card px-6 py-14 text-center shadow-sm">
          <Lock className="mx-auto mb-4 h-14 w-14 text-muted-foreground/30" />
          <h3 className="text-lg font-semibold text-foreground">
            Access Denied
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            You don't have permission to view reports.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div ref={reportRef} className="mx-auto w-full space-y-5 pb-8 print:p-0">
      <ApiErrorAlert error={actionError} />

      {/* Toast */}
      {toast.show && (
        <div
          className={`fixed left-3 right-3 top-3 z-[100] mx-auto flex max-w-md items-center gap-3 rounded-xl border p-3 shadow-xl sm:left-auto sm:right-4 sm:top-4 ${
            toast.type === "success"
              ? "border-emerald-200 bg-emerald-50"
              : toast.type === "warning"
                ? "border-amber-200 bg-amber-50"
                : "border-red-200 bg-red-50"
          }`}
        >
          {toast.type === "success" ? (
            <Check className="h-5 w-5 shrink-0 text-emerald-600" />
          ) : toast.type === "warning" ? (
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
          ) : (
            <AlertCircle className="h-5 w-5 shrink-0 text-red-600" />
          )}
          <span className="flex-1 text-sm font-medium text-foreground">
            {toast.message}
          </span>
          <button
            type="button"
            onClick={() =>
              setToast({ show: false, message: "", type: "success" })
            }
            className="rounded-md p-1 text-muted-foreground hover:bg-black/5 hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <div className="rounded-xl bg-primary/10 p-2">
              <PieChart className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-foreground sm:text-2xl">
                Reports & Analytics
              </h1>
              <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
                Billing, collections, occupancy, bookings and operating
                performance.
              </p>
            </div>
          </div>
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto print:hidden">
          <button
            type="button"
            onClick={() => void fetchReport(true)}
            disabled={refreshing}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm font-medium text-foreground transition hover:bg-muted disabled:opacity-50 sm:flex-none"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => reportRef.current && printDisplayedReport(reportRef.current, activeReportMeta.label)}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm font-medium text-foreground transition hover:bg-muted sm:flex-none"
          >
            <Printer className="h-4 w-4" />
            Print
          </button>
          <button type="button" disabled={loading || refreshing} onClick={() => reportRef.current && exportDisplayedReport(reportRef.current, activeReportMeta.label)}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm font-medium text-foreground hover:bg-muted sm:flex-none">Export CSV (displayed)</button>
        </div>
      </div>

      {/* Tabs */}
      <div className="-mx-1 overflow-x-auto px-1 pb-1 print:hidden">
        <div className="flex min-w-max gap-2">
          {REPORT_TYPES.filter(report => report.id !== "police" || hasAccess("view_police_report")).map((report) => {
            const Icon = report.icon;
            const active = selectedReport === report.id;
            return (
              <button
                key={report.id}
                type="button"
                onClick={() => handleReportChange(report.id)}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-all ${
                  active
                    ? "border-primary bg-primary text-primary-foreground shadow-sm"
                    : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="sm:hidden">{report.shortLabel}</span>
                <span className="hidden sm:inline">{report.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter Bar */}
      {!["hr", "attendance", "leave", "payroll", "police"].includes(selectedReport) && (
      <div className="rounded-2xl border border-border bg-card p-3 shadow-sm sm:p-4 print:hidden">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="min-w-0 flex-1">
            <div className="mb-3 flex items-center justify-between gap-2 lg:hidden">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Filter className="h-4 w-4" />
                Report Filters
              </div>
              <span className="text-xs text-muted-foreground">
                {activeReportMeta.label}
              </span>
            </div>
            <div className="flex flex-wrap gap-2 mb-3">{["Today", "This week", "This month"].map(preset => <button key={preset} type="button" className="rounded-lg border border-border px-3 py-1 text-xs" onClick={() => { const endDate = checkoutInputs().date; const day = new Date(`${endDate}T00:00:00Z`); const offset = (day.getUTCDay() + 6) % 7; const startDate = preset === "Today" ? endDate : preset === "This month" ? `${endDate.slice(0, 7)}-01` : new Date(day.getTime() - offset * 86400000).toISOString().slice(0, 10); setFilters(prev => ({ ...prev, startDate, endDate })); setDetailPage(1); if (selectedReport === "occupancy") setOccupancyLive(false); }}> {preset} </button>)}</div>

            {selectedReport === "occupancy" && occupancyLive ? (
              <div className="rounded-xl bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">
                Current room status and today’s stays. Turn off live occupancy to inspect a month or custom range.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-muted-foreground">
                    Start Date
                  </span>
                  <input
                    type="date"
                    value={filters.startDate}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        startDate: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none ring-primary transition focus:ring-2"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-muted-foreground">
                    End Date
                  </span>
                  <input
                    type="date"
                    value={filters.endDate}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        endDate: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none ring-primary transition focus:ring-2"
                  />
                </label>
              </div>
            )}
          </div>

          {selectedReport === "expense" && <label className="text-xs">Category<input value={filters.category || ""} onChange={e => { setFilters(prev => ({ ...prev, category: e.target.value })); setDetailPage(1); }} placeholder="All categories" className="block rounded-xl border border-border bg-card p-2" /></label>}
          {["booking", "revenue"].includes(selectedReport) && <label className="text-xs">Booking type<select value={filters.bookingType || ""} onChange={e => setFilters(prev => ({ ...prev, bookingType: e.target.value }))} className="block rounded-xl border border-border bg-card p-2"><option value="">All</option><option value="DAILY">Daily</option><option value="HOURLY">Hourly</option></select></label>}
          {selectedReport === "revenue" && <label className="text-xs">Billing mode<select value={filters.billingMode || ""} onChange={e => setFilters(prev => ({ ...prev, billingMode: e.target.value }))} className="block rounded-xl border border-border bg-card p-2"><option value="">All</option>{["INDIVIDUAL", "CORPORATE", "TIE_UP", "URP"].map(mode => <option key={mode}>{mode}</option>)}</select></label>}
          <div className="flex gap-2">
            {(selectedReport !== "occupancy" || !occupancyLive) && (
              <button
                type="button"
                onClick={resetFilters}
                className="flex-1 rounded-xl border border-border px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted sm:flex-none"
              >
                Reset
              </button>
            )}
            <button
              type="button"
              onClick={applyFilters}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 sm:flex-none"
            >
              <Filter className="h-4 w-4" />
              Apply
            </button>
          </div>
        </div>
      </div>

      )}

      {/* Loading */}
      {loading ? (
        <div className="space-y-4 animate-pulse">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[1, 2, 3, 4].map((item) => (
              <div key={item} className="h-28 rounded-2xl bg-muted" />
            ))}
          </div>
          <div className="h-72 rounded-2xl bg-muted" />
        </div>
      ) : (
        <>
          {/* ========================================================
              DASHBOARD
              ======================================================== */}
          {["hr", "attendance", "leave", "payroll"].includes(selectedReport) && (
            <StaffActivityPage key={selectedReport} reportOnly />
          )}
          {selectedReport === "police" && <PoliceReportPage />}
          {["kitchen", "inventory", "corporate"].includes(selectedReport) && (
            <ModuleReportPanel
              key={selectedReport}
              module={selectedReport}
              filters={filters}
            />
          )}
          {selectedReport === "dashboard" && dashboardData && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <StatCard
                  label="Gross Billing"
                  value={money(
                    dashboardData.grossRevenue || dashboardData.totalRevenue,
                  )}
                  note={`${dashboardData.totalBills || 0} bills generated`}
                  icon={Receipt}
                  valueClass="text-blue-600"
                />
                <StatCard
                  label="Collected"
                  value={money(dashboardData.collectedRevenue)}
                  note={`Advance ${money(dashboardData.advanceCollected)}`}
                  icon={Wallet}
                  valueClass="text-emerald-600"
                />
                <StatCard
                  label="Outstanding"
                  value={money(dashboardData.pendingRevenue)}
                  note={`${dashboardData.pendingBills || 0} pending bills`}
                  icon={Clock3}
                  valueClass={
                    dashboardData.pendingRevenue > 0
                      ? "text-red-600"
                      : "text-emerald-600"
                  }
                />
                <StatCard
                  label="Operating Profit / Loss"
                  value={money(
                    dashboardData.grossRevenue -
                      dashboardData.gstRevenue -
                      dashboardData.totalExpense,
                  )}
                  note="Billed revenue excluding GST, less recorded expenses"
                  icon={TrendingUp}
                  valueClass={
                    dashboardData.grossRevenue -
                      dashboardData.gstRevenue -
                      dashboardData.totalExpense <
                    0
                      ? "text-red-600"
                      : "text-emerald-600"
                  }
                />
                <StatCard
                  label="Net Cash Revenue"
                  value={money(
                    dashboardData.netCashRevenue ?? dashboardData.netRevenue,
                  )}
                  note={`Expenses ${money(dashboardData.totalExpense)}`}
                  icon={TrendingUp}
                  valueClass="text-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                <StatCard
                  label="Bookings"
                  value={dashboardData.totalBookings || 0}
                  icon={Calendar}
                />
                <StatCard
                  label="Customers"
                  value={dashboardData.totalCustomers || 0}
                  icon={Users}
                />
                <StatCard
                  label="Total Rooms"
                  value={dashboardData.totalRooms || 0}
                  icon={Bed}
                />
                <StatCard
                  label="Available"
                  value={dashboardData.availableRooms || 0}
                  icon={CheckCircle2}
                  valueClass="text-emerald-600"
                />
                <StatCard
                  label="Occupied"
                  value={dashboardData.occupiedRooms || 0}
                  icon={Building2}
                  valueClass="text-blue-600"
                />
                <StatCard
                  label="Occupancy"
                  value={`${dashboardData.occupancyRate || 0}%`}
                  icon={BarChart3}
                  valueClass="text-primary"
                />
              </div>

              <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                <SectionCard
                  title="Billing & Collection Flow"
                  subtitle="Gross invoice value, advance, settlement and current balance"
                >
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <div className="rounded-xl border border-border bg-muted/30 p-3">
                      <p className="text-[11px] text-muted-foreground">
                        Gross Billing
                      </p>
                      <p className="mt-1 font-bold text-blue-600">
                        {money(dashboardData.grossRevenue)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-border bg-muted/30 p-3">
                      <p className="text-[11px] text-muted-foreground">
                        Advance Collected
                      </p>
                      <p className="mt-1 font-bold text-amber-600">
                        {money(dashboardData.advanceCollected)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-border bg-muted/30 p-3">
                      <p className="text-[11px] text-muted-foreground">
                        Total Payable
                      </p>
                      <p className="mt-1 font-bold text-indigo-600">
                        {money(dashboardData.totalPayable)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-border bg-muted/30 p-3">
                      <p className="text-[11px] text-muted-foreground">
                        Settlement Collected
                      </p>
                      <p className="mt-1 font-bold text-emerald-600">
                        {money(dashboardData.settlementCollected)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-border bg-muted/30 p-3">
                      <p className="text-[11px] text-muted-foreground">
                        Total Collected
                      </p>
                      <p className="mt-1 font-bold text-emerald-700">
                        {money(dashboardData.collectedRevenue)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-border bg-muted/30 p-3">
                      <p className="text-[11px] text-muted-foreground">
                        Outstanding
                      </p>
                      <p
                        className={`mt-1 font-bold ${dashboardData.pendingRevenue > 0 ? "text-red-600" : "text-emerald-600"}`}
                      >
                        {money(dashboardData.pendingRevenue)}
                      </p>
                    </div>
                  </div>
                </SectionCard>

                <SectionCard
                  title="Tie-Up Settlement"
                  subtitle="Company-cycle payable and settlement position"
                >
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl bg-indigo-50 p-3">
                      <p className="text-[11px] text-indigo-700/70">
                        Tie-Up Bills
                      </p>
                      <p className="mt-1 text-lg font-bold text-indigo-700">
                        {dashboardData.tieUpBills || 0}
                      </p>
                    </div>
                    <div className="rounded-xl bg-indigo-50 p-3">
                      <p className="text-[11px] text-indigo-700/70">Payable</p>
                      <p className="mt-1 font-bold text-indigo-700">
                        {money(dashboardData.tieUpPayable)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-emerald-50 p-3">
                      <p className="text-[11px] text-emerald-700/70">
                        Received
                      </p>
                      <p className="mt-1 font-bold text-emerald-700">
                        {money(dashboardData.tieUpReceived)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-red-50 p-3">
                      <p className="text-[11px] text-red-700/70">Outstanding</p>
                      <p className="mt-1 font-bold text-red-700">
                        {money(dashboardData.tieUpOutstanding)}
                      </p>
                    </div>
                  </div>
                </SectionCard>
              </div>

              <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                <SectionCard
                  title="Billing Mode Mix"
                  subtitle="Invoice value and current outstanding by billing mode"
                >
                  {dashboardData.billingModeWise?.length ? (
                    <div className="space-y-3">
                      {dashboardData.billingModeWise.map((row, index) => {
                        const gross = Number(row.grossRevenue || 0);
                        const total = Number(dashboardData.grossRevenue || 0);
                        return (
                          <div
                            key={`${row.mode || row.billingMode}-${index}`}
                            className="rounded-xl border border-border p-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="text-sm font-semibold text-foreground">
                                  {modeLabel(row.mode || row.billingMode)}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {row.bills ?? row.billCount ?? 0} bills
                                </p>
                              </div>
                              <div className="text-right">
                                <p className="font-bold text-foreground">
                                  {money(gross)}
                                </p>
                                <p className="text-xs text-red-600">
                                  Due {money(row.outstanding)}
                                </p>
                              </div>
                            </div>
                            <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                              <div
                                className="h-full rounded-full bg-primary"
                                style={{ width: `${percent(gross, total)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      No billing-mode data available.
                    </p>
                  )}
                </SectionCard>

                <SectionCard
                  title="Last 7 Days"
                  subtitle="Gross billing, collection and outstanding movement"
                >
                  {dashboardData.revenueTrendDetailed?.length ? (
                    <div className="space-y-3">
                      {dashboardData.revenueTrendDetailed.map((day) => {
                        const max = Math.max(
                          ...dashboardData.revenueTrendDetailed.map((item) =>
                            Number(item.grossRevenue || 0),
                          ),
                          1,
                        );
                        return (
                          <div
                            key={day.date}
                            className="grid grid-cols-[72px_1fr_auto] items-center gap-3"
                          >
                            <span className="text-xs text-muted-foreground">
                              {new Date(`${day.date}T00:00:00+05:30`).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' })}
                            </span>
                            <div className="h-8 overflow-hidden rounded-lg bg-muted/60">
                              <div
                                className="flex h-full items-center rounded-lg bg-primary/15 px-2 text-[10px] font-medium text-primary"
                                style={{
                                  width: `${Math.max(percent(day.grossRevenue, max), day.grossRevenue > 0 ? 8 : 0)}%`,
                                }}
                              >
                                {day.grossRevenue > 0
                                  ? money(day.grossRevenue)
                                  : ""}
                              </div>
                            </div>
                            <span className="text-xs font-semibold text-emerald-600">
                              {money(day.collectedRevenue)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      No trend data available.
                    </p>
                  )}
                </SectionCard>
              </div>

              <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                <SectionCard
                  title="Booking Activity"
                  subtitle="Current booking-state distribution"
                >
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl bg-blue-50 p-3 text-center">
                      <p className="text-xl font-bold text-blue-700">
                        {dashboardData.BOOKED || 0}
                      </p>
                      <p className="text-xs text-blue-700/70">Booked</p>
                    </div>
                    <div className="rounded-xl bg-emerald-50 p-3 text-center">
                      <p className="text-xl font-bold text-emerald-700">
                        {dashboardData.CHECKED_IN || 0}
                      </p>
                      <p className="text-xs text-emerald-700/70">Checked In</p>
                    </div>
                    <div className="rounded-xl bg-slate-100 p-3 text-center">
                      <p className="text-xl font-bold text-slate-700">
                        {dashboardData.CHECKED_OUT || 0}
                      </p>
                      <p className="text-xs text-slate-600">Checked Out</p>
                    </div>
                    <div className="rounded-xl bg-red-50 p-3 text-center">
                      <p className="text-xl font-bold text-red-700">
                        {dashboardData.CANCELLED || 0}
                      </p>
                      <p className="text-xs text-red-700/70">Cancelled</p>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <div className="rounded-lg border border-border p-2 text-center">
                      <p className="text-lg font-bold text-emerald-600">
                        {dashboardData.todayCheckIns || 0}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        Today's In
                      </p>
                    </div>
                    <div className="rounded-lg border border-border p-2 text-center">
                      <p className="text-lg font-bold text-amber-600">
                        {dashboardData.todayCheckOuts || 0}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        Today's Out
                      </p>
                    </div>
                    <div className="rounded-lg border border-border p-2 text-center">
                      <p className="text-lg font-bold text-primary">
                        {dashboardData.activeBookings || 0}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        Active
                      </p>
                    </div>
                  </div>
                </SectionCard>

                <SectionCard
                  title="Revenue Composition"
                  subtitle="Operating revenue before collection timing"
                >
                  <div className="space-y-4">
                    <ProgressRow
                      label="Room Revenue"
                      value={dashboardData.roomRevenue || 0}
                      total={dashboardData.grossRevenue || 1}
                      display={money(dashboardData.roomRevenue)}
                      barClass="bg-blue-500"
                    />
                    <ProgressRow
                      label="Kitchen Revenue"
                      value={dashboardData.kitchenRevenue || 0}
                      total={dashboardData.grossRevenue || 1}
                      display={money(dashboardData.kitchenRevenue)}
                      barClass="bg-orange-500"
                    />
                    <ProgressRow
                      label="Add-on Revenue"
                      value={dashboardData.addonRevenue || 0}
                      total={dashboardData.grossRevenue || 1}
                      display={money(dashboardData.addonRevenue)}
                      barClass="bg-purple-500"
                    />
                    <ProgressRow
                      label="GST"
                      value={dashboardData.gstRevenue || 0}
                      total={dashboardData.grossRevenue || 1}
                      display={money(dashboardData.gstRevenue)}
                      barClass="bg-indigo-500"
                    />
                  </div>
                </SectionCard>
              </div>

              {dashboardData.recentBookings?.length > 0 && (
                <SectionCard
                  title="Recent Bookings"
                  subtitle="Latest booking activity across the active scope"
                >
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full min-w-[720px] text-sm">
                      <thead>
                        <tr className="border-b border-border text-left text-xs text-muted-foreground">
                          <th className="pb-2 font-medium">Booking #</th>
                          <th className="pb-2 font-medium">Customer</th>
                          <th className="pb-2 font-medium">Room</th>
                          <th className="pb-2 font-medium">Amount</th>
                          <th className="pb-2 font-medium">Status</th>
                          <th className="pb-2 font-medium">Created</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {dashboardData.recentBookings.map((booking, index) => {
                          const customer =
                            booking.customer || booking.customerId;
                          const room = booking.room || booking.roomId;
                          return (
                            <tr
                              key={`${booking.bookingNumber || "booking"}-${index}`}
                            >
                              <td className="py-3 font-semibold">
                                {booking.bookingNumber || "-"}
                              </td>
                              <td className="py-3">
                                {customer?.name || "N/A"}
                              </td>
                              <td className="py-3">
                                {room?.roomNumber || "-"}
                              </td>
                              <td className="py-3 font-medium">
                                {money(booking.totalAmount)}
                              </td>
                              <td className="py-3">
                                <span
                                  className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${statusClass(booking.bookingStatus)}`}
                                >
                                  {statusLabel(booking.bookingStatus)}
                                </span>
                              </td>
                              <td className="py-3 text-muted-foreground">
                                {formatDate(booking.createdAt)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="space-y-2 md:hidden">
                    {dashboardData.recentBookings.map((booking, index) => {
                      const customer = booking.customer || booking.customerId;
                      const room = booking.room || booking.roomId;
                      return (
                        <div
                          key={`${booking.bookingNumber || "booking"}-${index}`}
                          className="rounded-xl border border-border p-3"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold">
                                {booking.bookingNumber || "-"}
                              </p>
                              <p className="truncate text-xs text-muted-foreground">
                                {customer?.name || "N/A"} · Room{" "}
                                {room?.roomNumber || "-"}
                              </p>
                            </div>
                            <p className="shrink-0 text-sm font-bold">
                              {money(booking.totalAmount)}
                            </p>
                          </div>
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusClass(booking.bookingStatus)}`}
                            >
                              {statusLabel(booking.bookingStatus)}
                            </span>
                            <span className="text-[11px] text-muted-foreground">
                              {formatDate(booking.createdAt)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </SectionCard>
              )}
            </div>
          )}

          {/* ========================================================
              BOOKING REPORT
              ======================================================== */}
          {selectedReport === "booking" && bookingData && (
            <div className="grid gap-3 sm:grid-cols-3 mb-4">
              {[
                ["Daily", bookingData.dailyBookings],
                ["Hourly", bookingData.hourlyBookings],
                ["Early checkouts", bookingData.earlyCheckouts],
              ].map(([label, value]) => (
                <div
                  key={String(label)}
                  className="rounded-xl border border-border bg-card p-4"
                >
                  {label}: {value || 0}
                </div>
              ))}
            </div>
          )}
          {selectedReport === "booking" && bookingData && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                <StatCard
                  label="Total Bookings"
                  value={bookingData.totalBookings || 0}
                  icon={Calendar}
                />
                <StatCard
                  label="Booked"
                  value={bookingData.BOOKED || 0}
                  icon={Calendar}
                  valueClass="text-blue-600"
                />
                <StatCard
                  label="Checked In"
                  value={bookingData.CHECKED_IN || 0}
                  icon={CheckCircle2}
                  valueClass="text-emerald-600"
                />
                <StatCard
                  label="Checked Out"
                  value={bookingData.CHECKED_OUT || 0}
                  icon={Clock3}
                  valueClass="text-slate-600"
                />
                <StatCard
                  label="Cancelled"
                  value={bookingData.CANCELLED || 0}
                  icon={X}
                  valueClass="text-red-600"
                />
              </div>

              <SectionCard
                title="Status Distribution"
                subtitle="Booking lifecycle split for the selected period"
              >
                <div className="space-y-4">
                  <ProgressRow
                    label="Booked"
                    value={bookingData.BOOKED}
                    total={bookingData.totalBookings}
                    barClass="bg-blue-500"
                  />
                  <ProgressRow
                    label="Checked In"
                    value={bookingData.CHECKED_IN}
                    total={bookingData.totalBookings}
                    barClass="bg-emerald-500"
                  />
                  <ProgressRow
                    label="Checked Out"
                    value={bookingData.CHECKED_OUT}
                    total={bookingData.totalBookings}
                    barClass="bg-slate-500"
                  />
                  <ProgressRow
                    label="Cancelled"
                    value={bookingData.CANCELLED}
                    total={bookingData.totalBookings}
                    barClass="bg-red-500"
                  />
                </div>
              </SectionCard>

              {bookingData.branchWise?.length > 0 && (
                <SectionCard
                  title="Branch Wise Bookings"
                  subtitle="Booking activity by branch"
                >
                  <div className="space-y-3">
                    {bookingData.branchWise.map((branch, index) => {
                      const total = branch.totalBookings ?? branch.total ?? 0;
                      return (
                        <div
                          key={branch.branch_id || branch.branchId || index}
                          className="rounded-xl border border-border p-3 sm:p-4"
                        >
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                              <p className="font-semibold text-foreground">
                                {branch.branchName || "Branch"}
                              </p>
                              {branch.branchCode ? (
                                <p className="text-xs text-muted-foreground">
                                  {branch.branchCode}
                                </p>
                              ) : null}
                            </div>
                            <p className="text-lg font-bold text-foreground">
                              {total}
                            </p>
                          </div>
                          <div className="mt-3 grid grid-cols-4 gap-2 text-center text-xs">
                            <div className="rounded-lg bg-blue-50 p-2 text-blue-700">
                              B {branch.BOOKED || 0}
                            </div>
                            <div className="rounded-lg bg-emerald-50 p-2 text-emerald-700">
                              CI {branch.CHECKED_IN || 0}
                            </div>
                            <div className="rounded-lg bg-slate-100 p-2 text-slate-700">
                              CO {branch.CHECKED_OUT || 0}
                            </div>
                            <div className="rounded-lg bg-red-50 p-2 text-red-700">
                              C {branch.CANCELLED || 0}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </SectionCard>
              )}
            </div>
          )}

          {/* ========================================================
              REVENUE REPORT
              ======================================================== */}
          {selectedReport === "revenue" && revenueData && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <StatCard
                  label="Gross Revenue"
                  value={money(
                    revenueData.grossRevenue || revenueData.totalRevenue,
                  )}
                  note={`${revenueData.totalBills || 0} bills`}
                  icon={Receipt}
                  valueClass="text-blue-600"
                />
                <StatCard
                  label="Collected Revenue"
                  value={money(revenueData.collectedRevenue)}
                  note={`Advance ${money(revenueData.advanceCollected)}`}
                  icon={Wallet}
                  valueClass="text-emerald-600"
                />
                <StatCard
                  label="Total Payable"
                  value={money(revenueData.totalPayable)}
                  note="Gross minus advances"
                  icon={IndianRupee}
                  valueClass="text-indigo-600"
                />
                <StatCard
                  label="Outstanding"
                  value={money(revenueData.pendingRevenue)}
                  note={`${revenueData.pendingBills || 0} pending bills`}
                  icon={Clock3}
                  valueClass={
                    revenueData.pendingRevenue > 0
                      ? "text-red-600"
                      : "text-emerald-600"
                  }
                />
              </div>

              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <StatCard
                  label="Room Revenue"
                  value={money(revenueData.roomRevenue)}
                  icon={Bed}
                  valueClass="text-blue-600"
                />
                <StatCard
                  label="Kitchen Revenue"
                  value={money(revenueData.kitchenRevenue)}
                  icon={Receipt}
                  valueClass="text-orange-600"
                />
                <StatCard
                  label="Add-on Revenue"
                  value={money(revenueData.addonRevenue)}
                  icon={CircleDollarSign}
                  valueClass="text-purple-600"
                />
                <StatCard
                  label="GST"
                  value={money(revenueData.gstRevenue)}
                  icon={IndianRupee}
                  valueClass="text-indigo-600"
                />
              </div>

              <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                <SectionCard
                  title="Collection Breakdown"
                  subtitle="Advance and post-checkout settlement movement"
                >
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <div className="rounded-xl bg-amber-50 p-3">
                      <p className="text-[11px] text-amber-700/70">Advance</p>
                      <p className="mt-1 font-bold text-amber-700">
                        {money(revenueData.advanceCollected)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-emerald-50 p-3">
                      <p className="text-[11px] text-emerald-700/70">
                        Settlement
                      </p>
                      <p className="mt-1 font-bold text-emerald-700">
                        {money(revenueData.settlementCollected)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-blue-50 p-3">
                      <p className="text-[11px] text-blue-700/70">
                        Total Collected
                      </p>
                      <p className="mt-1 font-bold text-blue-700">
                        {money(revenueData.collectedRevenue)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-100 p-3">
                      <p className="text-[11px] text-slate-600">
                        Taxable Revenue
                      </p>
                      <p className="mt-1 font-bold text-slate-700">
                        {money(revenueData.taxableRevenue)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-violet-50 p-3">
                      <p className="text-[11px] text-violet-700/70">Discount</p>
                      <p className="mt-1 font-bold text-violet-700">
                        {money(revenueData.discountAmount)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-red-50 p-3">
                      <p className="text-[11px] text-red-700/70">Outstanding</p>
                      <p className="mt-1 font-bold text-red-700">
                        {money(revenueData.pendingRevenue)}
                      </p>
                    </div>
                  </div>
                </SectionCard>

                <SectionCard
                  title="Bill Status"
                  subtitle="Payment completion by bill count"
                >
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="rounded-xl bg-emerald-50 p-3">
                      <p className="text-2xl font-bold text-emerald-700">
                        {revenueData.paidBills || 0}
                      </p>
                      <p className="text-xs text-emerald-700/70">Paid</p>
                    </div>
                    <div className="rounded-xl bg-amber-50 p-3">
                      <p className="text-2xl font-bold text-amber-700">
                        {revenueData.partialBills || 0}
                      </p>
                      <p className="text-xs text-amber-700/70">Partial</p>
                    </div>
                    <div className="rounded-xl bg-red-50 p-3">
                      <p className="text-2xl font-bold text-red-700">
                        {revenueData.pendingBills || 0}
                      </p>
                      <p className="text-xs text-red-700/70">Pending</p>
                    </div>
                  </div>
                </SectionCard>
              </div>

              <SectionCard
                title="Tie-Up Receivables"
                subtitle="Cycle-based corporate settlement only"
              >
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3">
                    <p className="text-xs text-indigo-700/70">Payable</p>
                    <p className="mt-1 text-lg font-bold text-indigo-700">
                      {money(revenueData.tieUpPayable)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                    <p className="text-xs text-amber-700/70">Advance</p>
                    <p className="mt-1 text-lg font-bold text-amber-700">
                      {money(revenueData.tieUpAdvance)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                    <p className="text-xs text-emerald-700/70">Received</p>
                    <p className="mt-1 text-lg font-bold text-emerald-700">
                      {money(revenueData.tieUpReceived)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3">
                    <p className="text-xs text-red-700/70">Outstanding</p>
                    <p className="mt-1 text-lg font-bold text-red-700">
                      {money(revenueData.tieUpOutstanding)}
                    </p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-lg border border-border p-2">
                    Pending {revenueData.tieUpPendingBills || 0}
                  </div>
                  <div className="rounded-lg border border-border p-2">
                    Partial {revenueData.tieUpPartialBills || 0}
                  </div>
                  <div className="rounded-lg border border-border p-2">
                    Received {revenueData.tieUpReceivedBills || 0}
                  </div>
                </div>
              </SectionCard>

              <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                <SectionCard
                  title="Billing Mode Breakdown"
                  subtitle="Invoice value and collection by billing mode"
                >
                  <div className="space-y-3">
                    {asArray(revenueData.modeWise).map((row, index) => (
                      <div
                        key={`${row.billingMode || row.mode}-${index}`}
                        className="rounded-xl border border-border p-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-semibold">
                              {modeLabel(row.billingMode || row.mode)}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {row.billCount ?? row.bills ?? 0} bills
                            </p>
                          </div>
                          <p className="font-bold text-blue-600">
                            {money(row.grossRevenue)}
                          </p>
                        </div>
                        <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                          <div className="rounded-lg bg-indigo-50 p-2">
                            Payable
                            <br />
                            <b>{money(row.totalPayable)}</b>
                          </div>
                          <div className="rounded-lg bg-emerald-50 p-2">
                            Collected
                            <br />
                            <b>{money(row.totalCollected ?? row.collected)}</b>
                          </div>
                          <div className="rounded-lg bg-red-50 p-2">
                            Due
                            <br />
                            <b>{money(row.outstanding)}</b>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </SectionCard>

                <SectionCard
                  title="Daily Revenue Trend"
                  subtitle="Gross, collection and outstanding per day"
                >
                  <div className="space-y-3">
                    {asArray(revenueData.dailyTrend).map((day) => (
                      <div
                        key={day.date}
                        className="rounded-xl border border-border p-3"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-sm font-semibold">
                            {new Date(`${day.date}T00:00:00+05:30`).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' })}
                          </p>
                          <p className="font-bold text-blue-600">
                            {money(day.grossRevenue)}
                          </p>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          <span>
                            Collected{" "}
                            <b className="text-emerald-600">
                              {money(day.collectedRevenue)}
                            </b>
                          </span>
                          <span>
                            Settlement{" "}
                            <b className="text-indigo-600">
                              {money(day.settlementCollected)}
                            </b>
                          </span>
                          <span>
                            Due{" "}
                            <b className="text-red-600">
                              {money(day.outstandingRevenue)}
                            </b>
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </SectionCard>
              </div>

              {revenueData.branchWise?.length > 0 && (
                <SectionCard
                  title="Branch Wise Revenue"
                  subtitle="Billing and collection performance by branch"
                >
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                    {revenueData.branchWise.map((branch, index) => (
                      <div
                        key={branch.branch_id || branch.branchId || index}
                        className="rounded-xl border border-border p-3 sm:p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-semibold">
                              {branch.branchName || "Branch"}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {branch.totalBills || 0} bills
                            </p>
                          </div>
                          <p className="font-bold text-blue-600">
                            {money(branch.grossRevenue ?? branch.totalRevenue)}
                          </p>
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                          <div className="rounded-lg bg-emerald-50 p-2">
                            Collected{" "}
                            <b className="float-right">
                              {money(branch.collectedRevenue)}
                            </b>
                          </div>
                          <div className="rounded-lg bg-red-50 p-2">
                            Due{" "}
                            <b className="float-right">
                              {money(branch.pendingRevenue)}
                            </b>
                          </div>
                          <div className="rounded-lg bg-amber-50 p-2">
                            Advance{" "}
                            <b className="float-right">
                              {money(branch.advanceCollected)}
                            </b>
                          </div>
                          <div className="rounded-lg bg-indigo-50 p-2">
                            Payable{" "}
                            <b className="float-right">
                              {money(branch.totalPayable)}
                            </b>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </SectionCard>
              )}
            </div>
          )}

          {/* ========================================================
              CUSTOMER REPORT
              ======================================================== */}
          {selectedReport === "customer" && customerData && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <StatCard
                  label="Total Customers"
                  value={customerData.totalCustomers || 0}
                  icon={Users}
                />
                <StatCard
                  label="New Customers"
                  value={customerData.newCustomers || 0}
                  icon={TrendingUp}
                  valueClass="text-emerald-600"
                />
                <StatCard
                  label="Repeat Customers"
                  value={customerData.repeatCustomers || 0}
                  icon={RefreshCw}
                  valueClass="text-blue-600"
                />
              </div>

              <SectionCard
                title="Customer Mix"
                subtitle="New and repeat-customer share"
              >
                <div className="space-y-4">
                  <ProgressRow
                    label="New Customers"
                    value={customerData.newCustomers}
                    total={customerData.totalCustomers}
                    display={`${Math.round(percent(customerData.newCustomers, customerData.totalCustomers))}%`}
                    barClass="bg-emerald-500"
                  />
                  <ProgressRow
                    label="Repeat Customers"
                    value={customerData.repeatCustomers}
                    total={customerData.totalCustomers}
                    display={`${Math.round(percent(customerData.repeatCustomers, customerData.totalCustomers))}%`}
                    barClass="bg-blue-500"
                  />
                </div>
              </SectionCard>
            </div>
          )}

          {/* ========================================================
              EXPENSE REPORT
              ======================================================== */}
          {selectedReport === "expense" && expenseData && (
            <Panel title="Expense register">
              <p className="mb-3 text-sm">
                {expenseData.total || 0} expenses · Largest:{" "}
                {expenseData.largestExpense?.title || "—"}{" "}
                {expenseData.largestExpense
                  ? money(expenseData.largestExpense.amount)
                  : ""}
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr>
                      {["Date", "Description", "Category", "Amount", "Created by"].map(
                        (label) => (
                          <th key={label} className="p-2 text-left">
                            {label}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {expenseData.records?.map((row) => (
                      <tr key={row.expense_id} className="border-t border-border">
                        <td className="p-2">
                          {new Date(row.expenseDate).toLocaleDateString("en-IN", {
                            timeZone: "Asia/Kolkata",
                          })}
                        </td>
                        <td className="p-2">{row.title}</td>
                        <td className="p-2">{row.category || "Uncategorized"}</td>
                        <td className="p-2">{money(row.amount)}</td>
                        <td className="p-2">{row.createdBy?.name || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pager
                page={detailPage}
                total={expenseData.total || 0}
                onChange={setDetailPage}
              />
            </Panel>
          )}
          {selectedReport === "expense" && expenseData && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <StatCard
                  label="Total Expense"
                  value={money(expenseData.totalExpense)}
                  icon={TrendingDown}
                  valueClass="text-red-600"
                />
                <StatCard
                  label="Categories"
                  value={expenseData.categoryWise?.length || 0}
                  icon={PieChart}
                />
                <StatCard
                  label="Expense Days"
                  value={expenseData.dateWise?.length || 0}
                  icon={Calendar}
                />
              </div>

              <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                <SectionCard
                  title="Expenses by Category"
                  subtitle="Category contribution to total operating expense"
                >
                  <div className="space-y-4">
                    {asArray(expenseData.categoryWise).map((row, index) => (
                      <ProgressRow
                        key={`${row.category}-${index}`}
                        label={`${row.category || "Uncategorized"} · ${row.count || 0} items`}
                        value={row.total}
                        total={expenseData.totalExpense || 1}
                        display={money(row.total)}
                        barClass="bg-red-500"
                      />
                    ))}
                  </div>
                </SectionCard>

                <SectionCard
                  title="Daily Expenses"
                  subtitle="Expense movement by date"
                >
                  <div className="space-y-3">
                    {asArray(expenseData.dateWise).map((row) => (
                      <div
                        key={row.date}
                        className="flex items-center justify-between gap-3 rounded-xl border border-border p-3"
                      >
                        <div>
                          <p className="text-sm font-semibold">
                            {formatDate(row.date)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {row.count || 0} entries
                          </p>
                        </div>
                        <p className="font-bold text-red-600">
                          {money(row.total)}
                        </p>
                      </div>
                    ))}
                  </div>
                </SectionCard>
              </div>
            </div>
          )}

          {/* ========================================================
              OCCUPANCY REPORT
              ======================================================== */}
          {selectedReport === "occupancy" && occupancyData && (
            <Panel
              title={
                occupancyData.historical ? "Room occupancy history" : "Today’s rooms"
              }
            >
              <div className="overflow-x-auto mb-4">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr>
                      {["Date", "Total rooms", "Booked / Occupied rooms", "Available rooms", "Maintenance rooms"].map((label) => (
                        <th key={label} className="p-3 border-b border-border">{label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {occupancyData.daily?.map((day) => {
                      const dateLabel = new Date(`${day.date}T00:00:00+05:30`).toLocaleDateString("en-IN", {
                        timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric",
                      });
                      const isToday = day.date === new Intl.DateTimeFormat("en-CA", {
                        timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
                      }).format(new Date());
                      return (
                        <tr
                          key={day.date}
                          role="button"
                          tabIndex={0}
                          onClick={() => setOccupancyDialogDate(day.date)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setOccupancyDialogDate(day.date);
                            }
                          }}
                          className="cursor-pointer border-b border-border transition hover:bg-muted/50 focus-visible:bg-muted/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                        >
                          <td className="p-3 font-medium">
                            <span aria-hidden="true" className="mr-1 text-muted-foreground">▸</span>
                            {dateLabel}
                            {isToday ? <span className="ml-1 text-xs text-primary"> · Now</span> : null}
                          </td>
                          <td className="p-3">{day.totalRooms}</td>
                          <td className="p-3">{day.occupiedRooms}</td>
                          <td className="p-3">{day.availableRooms}</td>
                          <td className="p-3">{day.maintenanceRooms}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="mb-3 text-sm">
                Today: {occupancyData.todayCheckIns || 0} check-ins ·{" "}
                {occupancyData.todayCheckOuts || 0} check-outs ·{" "}
                {occupancyData.bookedRooms || 0} booked ·{" "}
                {occupancyData.checkedInRooms || 0} checked in
              </p>
              {occupancyData.historical && (
                <p className="text-sm mb-3">
                  {(occupancyData.occupiedRoomDays || 0).toFixed(2)} occupied room-days
                  / {(occupancyData.availableRoomDays || 0).toFixed(2)} capacity
                  room-days · {occupancyData.occupancyPercent}%
                </p>
              )}
           
              <Pager
                page={detailPage}
                total={occupancyData.total || 0}
                onChange={setDetailPage}
              />
            </Panel>
          )}
          {selectedReport === "occupancy" && occupancyData && !occupancyData.historical && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatCard
                  label="Total Rooms"
                  value={occupancyData.totalRooms || 0}
                  icon={Bed}
                />
                <StatCard
                  label="Occupied"
                  value={occupancyData.occupiedRooms || 0}
                  icon={Building2}
                  valueClass="text-emerald-600"
                />
                <StatCard
                  label="Available"
                  value={occupancyData.availableRooms || 0}
                  icon={CheckCircle2}
                  valueClass="text-blue-600"
                />
                <StatCard
                  label="Maintenance"
                  value={occupancyData.maintenanceRooms || 0}
                  icon={AlertTriangle}
                  valueClass="text-amber-600"
                />
              </div>

              <SectionCard
                title="Live Occupancy"
                subtitle={`${occupancyData.occupiedRooms || 0} of ${occupancyData.totalRooms || 0} rooms currently occupied`}
              >
                <div className="mb-2 flex items-end justify-between gap-3">
                  <span className="text-sm text-muted-foreground">
                    Occupancy Rate
                  </span>
                  <span className="text-3xl font-bold text-primary">
                    {occupancyData.occupancyPercent || 0}%
                  </span>
                </div>
                <div className="h-4 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{
                      width: `${Math.min(occupancyData.occupancyPercent || 0, 100)}%`,
                    }}
                  />
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-lg bg-emerald-50 p-2 text-emerald-700">
                    Occupied {occupancyData.occupiedRooms || 0}
                  </div>
                  <div className="rounded-lg bg-blue-50 p-2 text-blue-700">
                    Available {occupancyData.availableRooms || 0}
                  </div>
                  <div className="rounded-lg bg-amber-50 p-2 text-amber-700">
                    Maintenance {occupancyData.maintenanceRooms || 0}
                  </div>
                </div>
              </SectionCard>

              {occupancyData.branchWise?.length > 0 && (
                <SectionCard
                  title="Branch Wise Occupancy"
                  subtitle="Current room utilization by branch"
                >
                  <div className="space-y-4">
                    {occupancyData.branchWise.map((branch, index) => (
                      <div key={branch.branch_id || branch.branchId || index}>
                        <div className="mb-1.5 flex items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold">
                              {branch.branchName || "Branch"}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {branch.occupiedRooms}/{branch.totalRooms}{" "}
                              occupied
                            </p>
                          </div>
                          <span className="font-bold text-primary">
                            {branch.occupancyPercent || 0}%
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{
                              width: `${Math.min(branch.occupancyPercent || 0, 100)}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </SectionCard>
              )}
            </div>
          )}

          {/* Occupancy dialog (screen only) + print mirror (print only) */}
          {selectedReport === "occupancy" && occupancyDialogRow && (
            <RoomDayDetailDialog
              day={occupancyDialogRow}
              onClose={() => setOccupancyDialogDate(null)}
            />
          )}
          {selectedReport === "occupancy" && occupancyDialogRow && (
            <div className="hidden print:block mt-6">
              <h2 className="mb-3 border-b border-border pb-2 text-lg font-bold">
                Occupancy details ·{" "}
                {fmtDateOnly(`${occupancyDialogRow.date}T00:00:00+05:30`)}
              </h2>
              <RoomDayDetails day={occupancyDialogRow} />
            </div>
          )}
        </>
      )}
    </div>
  );
}

function reportTime(value?: string) {
  return value
    ? new Date(value).toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";
}
function ModuleReportPanel({
  module,
  filters,
}: {
  module: string;
  filters: ReportFilters;
}) {
  const [page, setPage] = useState(1);
  const api = useOperations(
    hasAccess("view_report", "view_reports"),
    module_report,
    { module, startDate: filters.startDate, endDate: filters.endDate, page },
    "records",
  );
  useEffect(() => setPage(1), [filters.startDate, filters.endDate]);
  const summary = api.data.summary as Record<string, unknown> | undefined;
  const columns =
    module === "kitchen"
      ? ["orderNumber", "orderType", "orderStatus", "totalAmount", "createdAt"]
      : module === "inventory"
        ? [
            "inventoryId",
            "action",
            "quantity",
            "previousStock",
            "newStock",
            "notes",
            "createdAt",
          ]
        : [
            "billNumber",
            "companyId",
            "billingMode",
            "grandTotal",
            "paidAmount",
            "pendingAmount",
            "createdAt",
          ];
  return (
    <Panel
      title={
        module === "inventory"
          ? "Inventory movements"
          : module === "corporate"
            ? "Corporate / Tie-Up bills"
            : "Kitchen orders"
      }
    >
      <Feedback
        allowed
        loading={api.loading}
        error={api.error}
        reload={api.reload}
      />
      <div className="grid gap-3 sm:grid-cols-4 mb-4">
        {Object.entries(summary || {}).map(([key, value]) => (
          <div key={key} className="rounded-lg border border-border p-3">
            <p className="text-sm text-muted-foreground">
              {key.replace(/([A-Z])/g, " $1")}
            </p>
            <p className="font-semibold">
              {key === "count" ? str(value) : money(Number(value || 0))}
            </p>
          </div>
        ))}
      </div>
      {module === "kitchen" && (
        <p className="text-xs text-muted-foreground mb-3">
          Order value uses delivered orders. Revenue and GST are reported from
          bills in Revenue.
        </p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr>
              {columns.map((key) => (
                <th key={key} className="p-2 text-left">
                  {key.replace(/([A-Z])/g, " $1")}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {api.items.map((row) => (
              <tr key={str(row.record_id)} className="border-t border-border">
                {columns.map((key) => (
                  <td key={key} className="p-2">
                    {key === "inventoryId"
                      ? refName(row[key], "itemName")
                      : key === "companyId"
                        ? refName(row[key])
                        : key === "createdAt"
                          ? reportTime(str(row[key]))
                          : /Amount|Total/.test(key)
                            ? money(Number(row[key] || 0))
                            : str(row[key]) || "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!api.loading && !api.items.length && (
        <p className="py-4 text-sm text-muted-foreground">
          No records for this range.
        </p>
      )}
      {rows(api.data.lowStock).length > 0 && (
        <div className="mt-4">
          <h4 className="font-medium">Current low stock (up to 25 items)</h4>
          {rows(api.data.lowStock).map((row, index) => (
            <p key={index} className="text-sm">
              {str(row.itemName)}: {str(row.currentStock)} {str(row.unit)}
            </p>
          ))}
        </div>
      )}
      <Pager
        page={page}
        total={Number(api.data.total || 0)}
        onChange={setPage}
      />
    </Panel>
  );
}