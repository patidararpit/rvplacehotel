import Loader from "@/components/Loader";
import { printBookingRegistration } from "@/lib/guest-register";
import { checkoutInputs, checkoutInputToIso } from "@/lib/checkout-time";
import { CheckoutConfirmation } from "@/components/bookings/CheckoutConfirmation";
import { isEarlyDeparture, getBookingBillingDays } from "@/lib/stay-billing";
import { useReadCacheRefresh } from "@/hooks/useReadCacheRefresh";
import { getPageCache, removePageCache, setPageCache } from "@/lib/read-cache";
import { ApiErrorAlert } from "@/components/ApiErrorAlert";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useLatestCallback } from "@/hooks/useLatestCallback";
import { useLatestRequest } from "@/hooks/useLatestRequest";
import { useSafeTimeout } from "@/hooks/useSafeTimeout";
import {
  getApiErrorMessage,
  getApiFieldErrors,
  logClientError,
  normalizeApiError,
} from "@/lib/api-error";
import { asArray } from "@/lib/data";
// src/routes/app/bookings/index.tsx
import InvoiceModel from "@/components/InvoiceModel";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  booking_check_in,
  booking_create_update,
  booking_preview,
  booking_list,
  cancel_booking,
  customer_list,
  create_update_customer,
  room_list,
  server_post_data,
  server_post_json,
  upload_image,
} from "@/services/Serviceconnection";
import { useNavigate } from "@tanstack/react-router";
import dayjs, { Dayjs } from "dayjs";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BedDouble,
  Building2,
  Calendar,
  CalendarClock,
  Check,
  ChevronDown,
  Clock,
  CreditCard,
  Edit,
  Eye,
  FileText,
  Hash,
  IndianRupee,
  Info,
  Lock,
  LogIn,
  LogOut,
  LucideIcon,
  Mail,
  MapPin,
  Phone,
  Plus,
  PlusCircle,
  RefreshCw,
  Search,
  User,
  UserCircle,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

// ─── Types ──────────────────────────────────────────────────────────────────
interface ExtraCharge {
  id: string;
  name: string;
  amount: number;
  reason?: string;
  quantity?: number;
  total?: number;
  category?: string;
  isCustom?: boolean;
}
interface KitchenOrderItem {
  menuItemId: string;
  itemName: string;
  itemCode: string;
  price: number;
  quantity: number;
  subtotal: number;
}
interface KitchenOrder {
  _id: string;
  order_id?: string;
  orderNumber: string;
  orderType: "ROOM_ORDER" | "RESTAURANT_ORDER";
  bookingId?: string;
  roomId?: string;
  items: KitchenOrderItem[];
  quantity: number;
  totalAmount: number;
  orderStatus: "PENDING" | "PREPARING" | "READY" | "DELIVERED" | "CANCELLED";
  createdAt: string;
  billSynced?: boolean;
  inventorySynced?: boolean;
}
interface Bill {
  billingDays?: number;
  billingCutoffTime?: string;
  grossTotalAmount?: number;
  advancePaidAmount?: number;
  totalPayableAmount?: number;
  settlementPaidAmount?: number;
  currentBalanceAmount?: number;
  billingMode?: string;
  billingType?: string;
  _id: string;
  billNumber: string;
  bookingId: string;
  roomAmount: number;
  foodAmount: number;
  extraAmount: number;
  extras?: ExtraCharge[];
  discount: number;
  discountType?: "PERCENTAGE" | "FIXED";
  discountAmount?: number;
  gstPercent: number;
  gstAmount: number;
  subTotal: number;
  grandTotal: number;
  paidAmount: number;
  pendingAmount: number;
  paymentStatus: "PENDING" | "PARTIAL" | "PAID";
  billStatus: "GENERATED" | "PAID";
  paymentMode: string;
  paymentDetails?: Array<{
    mode: string;
    amount: number;
    transactionId: string;
    date: string;
  }>;
  isGstInvoice?: boolean;
  companyGstin?: string;
  companyLegalName?: string;
  companyTradeName?: string;
  companyState?: string;
  companyStateCode?: string;
  gstVerificationStatus?: "NOT_PROVIDED" | "VERIFIED" | "FAILED";
  gstType?: "NONE" | "CGST_SGST" | "IGST";
  cgstPercent?: number;
  cgstAmount?: number;
  sgstPercent?: number;
  sgstAmount?: number;
  igstPercent?: number;
  igstAmount?: number;
  notes?: string;
  createdAt: string;
}
interface Booking {
  billingDays?: number;
  billingCutoffTime?: string;
  roomHourlyRate?: number;
  bookingNumber?: string;
  billing?: {
    bookingType?: "DAILY" | "HOURLY";
    billingDays?: number;
    billingHours?: number;
    billingCutoffTime?: string;
    ratePerNight?: number;
    hourlyRate?: number;
  };
  _id: string;
  booking_id?: string;
  bookingType?: "DAILY" | "HOURLY";
  customerId?: Customer | string;
  hourlyRate?: number | null;
  customer?: Customer | string;
  roomId?: Room | string;
  room?: Room | string;
  companyId?:
    | string
    | {
        _id: string;
        name?: string;
        gstin?: string;
      }
    | null;
  company?: {
    _id: string;
    name?: string;
    gstin?: string;
    phone?: string;
    email?: string;
    address?: string;
    billingCycle?: number;
  } | null;
  checkInDate: string;
  checkOutDate: string;
  actualCheckIn?: string | null;
  actualCheckOut?: string | null;
  adults: number;
  children: number;
  totalAmount: number;
  paidAmount: number;
  pendingAmount: number;
  paymentStatus: "PENDING" | "PARTIAL" | "PAID";
  bookingStatus: "BOOKED" | "CHECKED_IN" | "CHECKED_OUT" | "CANCELLED";
  narrations?: Narration[];
  remarks?: string;
  travelDetails?: Record<string, string>;
  createdAt: string;
  updatedAt: string;
  created_by?: string;
  hotel_id?: string;
  kitchenOrders?: KitchenOrder[];
  bill?: Bill | null;
  totalFoodAmount?: number;
  bookingSource?: string;
  providerName?: string;
  providerBookingId?: string;
  providerReservationId?: string;
  externalReference?: string;
  lastSyncedAt?: string;
  additionalCustomers?: AdditionalCustomer[];
}
interface AdditionalCustomer {
  _id?: string;
  _search?: string;
  _showDropdown?: boolean;
  name: string;
  mobile: string;
  gender?: string;
  idProofType?: string;
  idProofNumber?: string;
  idProofImage?: string;
  idProofFile?: File | null;
  idProofPreview?: string | null;
}
interface Customer {
  id?: string;
  _id: string;
  customer: string;
  customer_id?: string;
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
  customerType?: "INDIVIDUAL" | "CORPORATE" | "TIE_UP_CORPORATE";
  companyId?: string | NonNullable<Customer["company"]>;
  company?: {
    _id: string;
    name: string;
    gstin?: string;
    billingCycle?: number;
    status?: string;
    phone?: string;
    email?: string;
    contactPerson?: string;
  } | null;
}
interface Room {
  id?: string;
  _id: string;
  room_id?: string;
  roomNumber: string;
  roomType: string;
  floor: number;
  capacity: number;
  rentPerNight: number;
  hourlyRate?: number | null;
  status: "AVAILABLE" | "OCCUPIED" | "MAINTENANCE" | "RESERVED";
}
interface Narration {
  _id?: string;
  title: string;
  description: string;
  type: "FREE" | "CHARGEABLE";
  amount: number;
  quantity: number;
}
interface BookingFormData {
  bookingId?: string;
  customerId: string;
  companyId: string;
  bookingFor: "INDIVIDUAL" | "CORPORATE";
  roomId: string;
  bookingType: "DAILY" | "HOURLY";
  hourlyRate: number;
  checkInDate: string;
  checkOutDate: string;
  adults: number;
  children: number;
  totalAmount: number;
  paidAmount: number;
  remarks: string;
  travelDetails: Record<string, string>;
  narrations: Narration[];
}
interface CustomerFormData {
  name: string;
  mobile: string;
  email: string;
  gender: string;
  address: string;
  state: string;
  stateCode: string;
  idProofType: string;
  idProofNumber: string;
  idProofImage: File | null;
}
interface ToastState {
  show: boolean;
  message: string;
  type: "success" | "error" | "warning";
}
type DateTab = "upcoming" | "new" | "past" | "cancelled";
type PricingPreview = {
  billingType: string;
  billingDays: number;
  billingHours: number;
  billingCutoffTime: string;
  ratePerNight: number;
  hourlyRate: number;
  roomAmount: number;
  totalAmount: number;
  narrationAmount: number;
  nextBillingCutoff?: string;
  hotelCheckInTime: string;
};

// ─── Constants ──────────────────────────────────────────────────────────────
const genderOptions = ["MALE", "FEMALE", "OTHER"];
const idProofTypes = [
  "AADHAR",
  "NATIONAL_ID",
  "PAN",
  "PASSPORT",
  "DRIVING_LICENSE",
  "VOTER_ID",
  "OTHER",
];

// ─── Indian GST State Codes ─────────────────────────────────────────────────
const indianStateCodes: Record<string, string> = {
  "ANDHRA PRADESH": "37",
  "ARUNACHAL PRADESH": "12",
  ASSAM: "18",
  BIHAR: "10",
  CHHATTISGARH: "22",
  GOA: "30",
  GUJARAT: "24",
  HARYANA: "06",
  "HIMACHAL PRADESH": "02",
  JHARKHAND: "20",
  KARNATAKA: "29",
  KERALA: "32",
  "MADHYA PRADESH": "23",
  MAHARASHTRA: "27",
  MANIPUR: "14",
  MEGHALAYA: "17",
  MIZORAM: "15",
  NAGALAND: "13",
  ODISHA: "21",
  PUNJAB: "03",
  RAJASTHAN: "08",
  SIKKIM: "11",
  "TAMIL NADU": "33",
  TELANGANA: "36",
  TRIPURA: "16",
  "UTTAR PRADESH": "09",
  UTTARAKHAND: "05",
  "WEST BENGAL": "19",
  "ANDAMAN AND NICOBAR ISLANDS": "35",
  CHANDIGARH: "04",
  "DADRA AND NAGAR HAVELI AND DAMAN AND DIU": "26",
  DELHI: "07",
  "JAMMU AND KASHMIR": "01",
  LADAKH: "38",
  LAKSHADWEEP: "31",
  PUDUCHERRY: "34",
};
const stateOptions = Object.keys(indianStateCodes).map((key) => ({
  label: key
    .toLowerCase()
    .split(" ")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" "),
  value: key,
  code: indianStateCodes[key],
}));
const getStateLabel = (value: string) => {
  const found = stateOptions.find((s) => s.value === value.toUpperCase());
  return found ? found.label : value;
};
const bookingSourceOptions = [
  { value: "ALL", label: "All Sources" },
  { value: "RECEPTION", label: "Reception" },
  { value: "WALK_IN", label: "Walk In" },
  { value: "WEBSITE", label: "Website" },
  { value: "MOBILE_APP", label: "Mobile App" },
  { value: "OTA", label: "OTA (All)" },
  { value: "MAKEMYTRIP", label: "MakeMyTrip" },
  { value: "BOOKING.COM", label: "Booking.com" },
  { value: "AGODA", label: "Agoda" },
  { value: "GOIBIBO", label: "Goibibo" },
  { value: "EXPEDIA", label: "Expedia" },
];

// ─── Shared style tokens ────────────────────────────────────────────────────
const inputBase =
  "w-full rounded-lg border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground/60 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-60";
const inputCls = (hasError?: boolean, size: "md" | "sm" = "md") =>
  `${inputBase} ${size === "md" ? "h-10" : "h-9 text-xs"} ${
    hasError ? "border-red-500 bg-red-50/40" : "border-border"
  }`;
const labelCls = "mb-1.5 block text-xs font-medium text-muted-foreground";
const errCls = "mt-1 text-xs font-medium text-red-500";
const ghostBtn =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-foreground transition hover:bg-muted active:scale-[0.98] disabled:opacity-50";
const primaryBtn =
  "inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50";
const iconBtn =
  "inline-flex h-9 w-9 items-center justify-center rounded-lg transition active:scale-95 disabled:opacity-50";

const statusAccent: Record<string, string> = {
  BOOKED: "bg-blue-500",
  CHECKED_IN: "bg-emerald-500",
  CHECKED_OUT: "bg-slate-400",
  CANCELLED: "bg-red-500",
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
function hasPermission(permission: string): boolean {
  const role = getUserRole();
  const permissions = getUserPermissions();
  if (role === "HOTEL_HEAD" || role === "HOTEL_ADMIN") {
    return true;
  }
  return permissions.includes(permission);
}
// Hotel checkout cutoff from localStorage (as "HH:MM AM/PM")
function getHotelCutoffString(): string {
  const saved = localStorage.getItem("hotel-checkout-time") || "10:00 AM";
  if (/^\d{1,2}:\d{2}\s*(AM|PM)$/i.test(saved.trim())) {
    return saved.trim().toUpperCase();
  }
  const match24 = saved.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    let h = parseInt(match24[1], 10);
    const m = match24[2];
    const period = h >= 12 ? "PM" : "AM";
    h = h % 12;
    if (h === 0) h = 12;
    return `${h}:${m} ${period}`;
  }
  return "10:00 AM";
}
// Cutoff as { hour, minute } for setHours()
function getHotelCheckoutCutoff(): {
  hour: number;
  minute: number;
} {
  const cutoffStr = getHotelCutoffString();
  const match = cutoffStr.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) {
    return { hour: 10, minute: 0 };
  }
  let hour = parseInt(match[1], 10);
  const minute = parseInt(match[2], 10);
  const period = match[3].toUpperCase();
  if (period === "AM" && hour === 12) hour = 0;
  if (period === "PM" && hour !== 12) hour += 12;
  return { hour, minute };
}
function getHotelCheckInString(): string {
  const saved = localStorage.getItem("hotel-checkin-time") || "12:00 PM";
  if (/^\d{1,2}:\d{2}\s*(AM|PM)$/i.test(saved.trim())) {
    return saved.trim().toUpperCase();
  }
  const match = saved.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (match) {
    let hour = Number(match[1]);
    const minute = match[2];
    const period = hour >= 12 ? "PM" : "AM";
    hour = hour % 12 || 12;
    return `${hour}:${minute} ${period}`;
  }
  return "12:00 PM";
}

// ─── DateTime Helpers ───────────────────────────────────────────────────────
const toLocalDateTimeInput = (value: string | Date): string => {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const wall = checkoutInputs(date);
  return `${wall.date}T${wall.time.slice(0, 5)}`;
};
const localDateTimeToISO = (value: string): string => {
  return checkoutInputToIso(value.slice(0, 10), value.slice(11)) || "";
};
const normalizeDateTimeForForm = (value?: string | null): string =>
  value ? toLocalDateTimeInput(value) : "";

// ─── Booking Source Helper Functions ──────────────────────────────────────
const getBookingSourceLabel = (source?: string): string => {
  if (!source) return "Reception";
  return source.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());
};
const getBookingSourceBadgeColor = (source?: string): string => {
  if (!source) return "bg-gray-500/10 text-gray-600 border-gray-200";
  const colors: Record<string, string> = {
    WALK_IN: "bg-emerald-500/10 text-emerald-600 border-emerald-200",
    RECEPTION: "bg-green-500/10 text-green-600 border-green-200",
    WEBSITE: "bg-blue-500/10 text-blue-600 border-blue-200",
    MOBILE_APP: "bg-indigo-500/10 text-indigo-600 border-indigo-200",
    MAKEMYTRIP: "bg-purple-500/10 text-purple-600 border-purple-200",
    "BOOKING.COM": "bg-cyan-500/10 text-cyan-600 border-cyan-200",
    AGODA: "bg-orange-500/10 text-orange-600 border-orange-200",
    GOIBIBO: "bg-pink-500/10 text-pink-600 border-pink-200",
    EXPEDIA: "bg-yellow-500/10 text-yellow-600 border-yellow-200",
  };
  return colors[source] || "bg-gray-500/10 text-gray-600 border-gray-200";
};
const getBookingSourceEmoji = (source?: string): string => {
  if (!source) return "🏢";
  const emojis: Record<string, string> = {
    WALK_IN: "🚶",
    RECEPTION: "🏢",
    WEBSITE: "🌐",
    MOBILE_APP: "📱",
    MAKEMYTRIP: "🟣",
    "BOOKING.COM": "🔵",
    AGODA: "🟠",
    GOIBIBO: "🩷",
    EXPEDIA: "🟡",
  };
  return emojis[source] || "🏢";
};
const getProviderBadge = (source?: string, providerName?: string): string => {
  if (!source || source === "WALK_IN" || source === "RECEPTION") return "";
  const shortNames: Record<string, string> = {
    MAKEMYTRIP: "MMT",
    "BOOKING.COM": "Booking",
    AGODA: "Agoda",
    GOIBIBO: "Goibibo",
    EXPEDIA: "Expedia",
  };
  return providerName || shortNames[source] || source;
};
const isOTABooking = (source?: string): boolean => {
  if (!source) return false;
  const otaSources = [
    "WEBSITE",
    "MOBILE_APP",
    "MAKEMYTRIP",
    "BOOKING.COM",
    "AGODA",
    "GOIBIBO",
    "EXPEDIA",
  ];
  return otaSources.includes(source);
};
const canEditBooking = (booking: Booking): boolean => {
  if (
    ["CHECKED_OUT", "CANCELLED"].includes(booking.bookingStatus) ||
    booking.bill?.paymentStatus === "PAID"
  )
    return false;
  return true;
};
const getInitials = (name?: string): string => {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};
const money = (value: unknown, fractionDigits = 2): string =>
  Math.round(Math.max(0, Number(value || 0)) * 100) / 100 === 0
    ? "0"
    : (Math.round(Math.max(0, Number(value || 0)) * 100) / 100).toLocaleString(
        "en-IN",
        { maximumFractionDigits: fractionDigits },
      );

// ─── Restricted Section Component ─────────────────────────────────────────
function RestrictedSection({
  permission,
  children,
}: {
  permission: string;
  children: React.ReactNode;
}) {
  const role = getUserRole();
  if (role === "HOTEL_HEAD" || role === "HOTEL_ADMIN") {
    return <>{children}</>;
  }
  if (!hasPermission(permission)) {
    return (
      <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
        <div className="flex flex-col items-center justify-center gap-2 py-6 text-center">
          <Lock className="h-8 w-8 text-muted-foreground/40" />
          <div>
            <p className="text-sm font-medium text-muted-foreground">
              Access restricted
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

// ─── Toast Notification Component ────────────────────────────────────────
function ToastNotification({
  toast,
  setToast,
}: {
  toast: ToastState;
  setToast: (toast: ToastState) => void;
}) {
  if (!toast.show) return null;
  const tone =
    toast.type === "success"
      ? {
          wrap: "border-emerald-200 bg-emerald-50",
          dot: "bg-emerald-100 text-emerald-600",
          Icon: Check,
        }
      : toast.type === "warning"
        ? {
            wrap: "border-amber-200 bg-amber-50",
            dot: "bg-amber-100 text-amber-600",
            Icon: AlertTriangle,
          }
        : {
            wrap: "border-red-200 bg-red-50",
            dot: "bg-red-100 text-red-600",
            Icon: AlertCircle,
          };
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed inset-x-3 top-3 z-[70] mx-auto flex max-w-md items-center gap-3 rounded-xl border p-3 shadow-xl backdrop-blur animate-in slide-in-from-top-2 sm:inset-x-auto sm:right-4 sm:mx-0 ${tone.wrap}`}
    >
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${tone.dot}`}
      >
        <tone.Icon className="h-4 w-4" />
      </span>
      <span className="flex-1 text-sm font-medium text-foreground">
        {toast.message}
      </span>
      <button
        aria-label="Dismiss"
        onClick={() => setToast({ show: false, message: "", type: "success" })}
        className="rounded-md p-1 text-gray-400 transition hover:bg-black/5 hover:text-gray-600"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

// ─── Reusable UI bits ─────────────────────────────────────────────────────
function Avatar({
  name,
  className = "h-10 w-10 text-sm",
}: {
  name?: string;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary/20 to-primary/5 font-bold text-primary ring-1 ring-primary/20 ${className}`}
    >
      {getInitials(name)}
    </span>
  );
}

function FormSection({
  icon: Icon,
  title,
  hint,
  children,
  className = "",
}: {
  icon: LucideIcon;
  title: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5 ${className}`}
    >
      <header className="mb-4 flex items-start gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
      </header>
      {children}
    </section>
  );
}

function InfoCard({
  icon: Icon,
  title,
  tone = "primary",
  right,
  children,
}: {
  icon: LucideIcon;
  title: string;
  tone?: "primary" | "blue" | "indigo" | "emerald" | "purple";
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  const tones: Record<string, string> = {
    primary: "bg-primary/10 text-primary",
    blue: "bg-blue-500/10 text-blue-600",
    indigo: "bg-indigo-500/10 text-indigo-600",
    emerald: "bg-emerald-500/10 text-emerald-600",
    purple: "bg-purple-500/10 text-purple-600",
  };
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="mb-3 flex items-center gap-2">
        <span className={`rounded-lg p-1.5 ${tones[tone]}`}>
          <Icon className="h-4 w-4" />
        </span>
        <h4 className="text-sm font-semibold text-foreground">{title}</h4>
        {right && <div className="ml-auto">{right}</div>}
      </div>
      {children}
    </div>
  );
}

function ActionTip({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>
        <p>{label}</p>
      </TooltipContent>
    </Tooltip>
  );
}

export default function BookingsPage({
  editor = false,
  editBookingId,
  viewBookingId,
}: {
  editor?: boolean;
  editBookingId?: string;
  viewBookingId?: string;
}) {
  const scheduleTimeout = useSafeTimeout();
  const showToast = useCallback(
    (message: string, type: "success" | "error" | "warning" = "success") => {
      setToast({ show: true, message, type });
      scheduleTimeout(
        () => {
          setToast({ show: false, message: "", type: "success" });
        },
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
  const openViewModal = useLatestCallback((booking: Booking) => {
    if (!canViewBookings) {
      showToast("You do not have permission to view bookings", "error");
      return;
    }
    setModalMode("view");
    setViewTab("overview");
    setSelectedBooking(booking);
    clearActionError();
    setIsModalOpen(true);
  });
  // ─── State ──────────────────────────────────────────────────────────────────
  const navigate = useNavigate();
  const bookingIdFromUrl = editor ? undefined : viewBookingId;
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [checkoutBooking, setCheckoutBooking] = useState<Booking | null>(null);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState<boolean>(false);
  const [isBillModalOpen, setIsBillModalOpen] = useState<boolean>(false);
  const [isCustomerDetailModalOpen, setIsCustomerDetailModalOpen] =
    useState<boolean>(false);
  const [selectedCustomerForDetail, setSelectedCustomerForDetail] =
    useState<Customer | null>(null);
  const [modalMode, setModalMode] = useState<"create" | "edit" | "view">(
    "create",
  );
  const [viewTab, setViewTab] = useState<
    "overview" | "guests" | "billing" | "notes"
  >("overview");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [sourceFilter] = useState<string>("ALL");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [customerSearch, setCustomerSearch] = useState<string>("");
  const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] =
    useState<boolean>(false);
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [isCreatingBooking, setIsCreatingBooking] = useState<boolean>(false);
  const [tempPaymentMode, setTempPaymentMode] = useState<
    "CASH" | "ONLINE" | "UPI" | "CARD" | "BANK_TRANSFER"
  >("CASH");
  const [tempTransactionId, setTempTransactionId] = useState<string>("");
  const [formData, setFormData] = useState<BookingFormData>({
    bookingId: "",
    customerId: "",
    companyId: "",
    bookingFor: "INDIVIDUAL",
    roomId: "",
    bookingType: "DAILY",
    hourlyRate: 0,
    checkInDate: "",
    checkOutDate: "",
    adults: 1,
    children: 0,
    totalAmount: 0,
    paidAmount: 0,
    remarks: "",
    travelDetails: { arrivingFrom: "", destination: "", purpose: "", transport: "" },
    narrations: [],
  });
  const [additionalCustomers, setAdditionalCustomers] = useState<
    AdditionalCustomer[]
  >([]);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<ToastState>({
    show: false,
    message: "",
    type: "success",
  });
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  const [bookingModalError, setBookingModalError] = useState<string | null>(
    null,
  );
  const [dateTab, setDateTab] = useState<DateTab>(() => {
    const savedTab = sessionStorage.getItem("bookings-date-tab");
    if (
      savedTab === "upcoming" ||
      savedTab === "new" ||
      savedTab === "past" ||
      savedTab === "cancelled"
    ) {
      return savedTab;
    }
    return "upcoming";
  });
  useEffect(() => {
    sessionStorage.setItem("bookings-date-tab", dateTab);
  }, [dateTab]);

  // ─── Permissions ──────────────────────────────────────────────────────────
  const canViewBookings = hasPermission("view_bookings");
  const canCreateBookings = hasPermission("create_bookings");
  const canEditBookings = hasPermission("edit_bookings");
  const canDeleteBookings = hasPermission("delete_bookings");
  const canCreateCustomers = hasPermission("create_customers");
  const selectedCustomer = customers.find(
    (c) =>
      c._id === formData.customerId || c.customer_id === formData.customerId,
  );
  const [primaryIdProof, setPrimaryIdProof] = useState('');
  useEffect(() => { setPrimaryIdProof(selectedCustomer?.idProofNumber || ''); }, [formData.customerId, selectedCustomer?.idProofNumber]);
  const isTieUpCustomer = selectedCustomer?.customerType === "TIE_UP_CORPORATE";

  // Lock body scroll while a modal is open (overlay mode only)
  const anyOverlayOpen =
    (!editor && isModalOpen) ||
    isCustomerDetailModalOpen ||
    isCancelModalOpen;
  useEffect(() => {
    if (!anyOverlayOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [anyOverlayOpen]);

  // ─── Fetch Data ──────────────────────────────────────────────────────────
  const master_get_data = useCallback(
    async (isRefresh: boolean = false, background = false) => {
      const request = startRequest("master_get_data");
      clearActionError();
      if (!canViewBookings) {
        setLoading(false);
        return;
      }
      const branchId = localStorage.getItem("branch-id");
      if (!branchId) {
        setLoading(false);
        return;
      }
      const cacheKey = `bookings-page-cache-${branchId}`;
      try {
        // 1. LOAD SESSION CACHE INSTANTLY
        let hasCache = false;
        if (!isRefresh) {
          try {
            const cachedRaw = getPageCache(cacheKey);
            if (cachedRaw) {
              const cached = JSON.parse(cachedRaw);
              if (
                Array.isArray(cached?.bookings) &&
                Array.isArray(cached?.customers) &&
                Array.isArray(cached?.rooms)
              ) {
                hasCache = true;
                setBookings(cached.bookings);
                setCustomers(cached.customers);
                setRooms(cached.rooms);
                setLoading(false);
              }
            }
          } catch (cacheError) {
            if (!request.isCurrent()) return;
            logClientError("Dashboard operation failed", cacheError);
          }
        }
        // 2. LOADING / REFRESH STATE
        if (isRefresh && !background) {
          setRefreshing(true);
        } else if (!background && !hasCache) {
          setLoading(true);
        }
        const payload = {
          branch_id: branchId,
        };
        // 3. FETCH ALL DATA IN PARALLEL
        const [bookingResponse, customerResponse, roomResponse] =
          await Promise.all([
            server_post_json(booking_list, payload, {
              signal: request.signal,
              cache: isRefresh ? "reload" : "default",
            }),
            server_post_json(customer_list, payload, {
              signal: request.signal,
              cache: isRefresh ? "reload" : "default",
            }),
            server_post_json(room_list, payload, {
              signal: request.signal,
              cache: isRefresh ? "reload" : "default",
            }),
          ]);
        if (!request.isCurrent()) return;
        // 4. BOOKINGS
        let bookingData: Booking[] = [];
        if (bookingResponse?.data?.success) {
          bookingData = asArray(bookingResponse.data.data?.bookings);
          setBookings(bookingData);
        }
        // 5. CUSTOMERS
        let customerData: Customer[] = [];
        let currentCount = 0;
        if (customerResponse?.data?.success) {
          customerData = asArray(customerResponse.data.data?.customers);
          currentCount =
            customerResponse.data.data?.currentCount ?? customerData.length;
          setCustomers(customerData);
        }
        // 6. ROOMS
        let roomData: Room[] = [];
        if (roomResponse?.data?.success) {
          roomData = asArray(roomResponse.data.data?.rooms);
          setRooms(roomData);
        }
        // 7. SAVE FRESH DATA TO SESSION CACHE
        try {
          setPageCache(
            cacheKey,
            JSON.stringify({
              bookings: bookingData,
              customers: customerData,
              rooms: roomData,
              currentCustomerCount: currentCount,
              updatedAt: Date.now(),
            }),
          );
        } catch (cacheError) {
          if (!request.isCurrent()) return;
          logClientError("Dashboard operation failed", cacheError);
        }
      } catch (error: unknown) {
        if (!request.isCurrent()) return;
        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);
        logClientError("Dashboard operation failed", error);
      } finally {
        if (request.isCurrent()) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [canViewBookings, reportActionError, startRequest, clearActionError],
  );
  useReadCacheRefresh(() => {
    master_get_data(false, true);
  });
  useEffect(() => {
    if (canViewBookings) {
      master_get_data();
    } else {
      setLoading(false);
    }
  }, [master_get_data, canViewBookings]);
  // ==================== AUTO-OPEN BOOKING FROM CALENDAR CLICK ====================
  useEffect(() => {
    if (bookingIdFromUrl && bookings.length > 0) {
      const found = bookings.find(
        (b) => b._id === bookingIdFromUrl || b.booking_id === bookingIdFromUrl,
      );
      if (found) {
        openViewModal(found);
        navigate({ to: "/app/bookings", search: {}, replace: true });
      }
    }
  }, [bookingIdFromUrl, bookings, openViewModal, navigate]);

  // ─── Lookups ──────────────────────────────────────────────────────────────
  const getRoom = useCallback(
    (booking: Booking): Room | null => {
      if (
        booking.room &&
        typeof booking.room === "object" &&
        booking.room.roomNumber
      ) {
        return booking.room as Room;
      }
      if (
        booking.roomId &&
        typeof booking.roomId === "object" &&
        (booking.roomId as Room).roomNumber
      ) {
        return booking.roomId as Room;
      }
      if (typeof booking.roomId === "string" && booking.roomId) {
        const found = rooms.find(
          (r) => r._id === booking.roomId || r.room_id === booking.roomId,
        );
        if (found) return found;
      }
      if (typeof booking.room === "string" && booking.room) {
        const found = rooms.find(
          (r) => r._id === booking.room || r.room_id === booking.room,
        );
        if (found) return found;
      }
      return null;
    },
    [rooms],
  );
  const getCustomer = useCallback(
    (booking: Booking): Customer | null => {
      if (
        booking.customer &&
        typeof booking.customer === "object" &&
        booking.customer.name
      ) {
        return booking.customer as Customer;
      }
      if (
        booking.customerId &&
        typeof booking.customerId === "object" &&
        (booking.customerId as Customer).name
      ) {
        return booking.customerId as Customer;
      }
      if (typeof booking.customerId === "string" && booking.customerId) {
        const found = customers.find(
          (c) =>
            c._id === booking.customerId ||
            c.customer_id === booking.customerId,
        );
        if (found) return found;
      }
      if (typeof booking.customer === "string" && booking.customer) {
        const found = customers.find(
          (c) =>
            c._id === booking.customer || c.customer_id === booking.customer,
        );
        if (found) return found;
      }
      return null;
    },
    [customers],
  );

  // ─── Tab counts ───────────────────────────────────────────────────────────
  const tabCounts = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const counts = { upcoming: 0, new: 0, past: 0, cancelled: 0 };
    bookings.forEach((b) => {
      const status = String(b.bookingStatus || "").toUpperCase();
      const checkIn = new Date(b.checkInDate);
      checkIn.setHours(0, 0, 0, 0);
      const checkOut = new Date(b.checkOutDate);
      checkOut.setHours(0, 0, 0, 0);
      const actualCheckOut = b.actualCheckOut ? new Date(b.actualCheckOut) : null;
      if (actualCheckOut) actualCheckOut.setHours(0, 0, 0, 0);

      if (status === "CANCELLED") {
        counts.cancelled++;
        return;
      }
      if (
        status !== "CHECKED_OUT" &&
        !Number.isNaN(checkIn.getTime()) &&
        checkIn > today
      ) {
        counts.upcoming++;
        return;
      }
      if (
        status === "CHECKED_IN" ||
        (!Number.isNaN(checkIn.getTime()) &&
          checkIn.getTime() === today.getTime() &&
          status !== "CHECKED_OUT")
      ) {
        counts.new++;
        return;
      }
      if (status === "CHECKED_OUT") {
        counts.past++;
        return;
      }
      if (
        actualCheckOut &&
        !Number.isNaN(actualCheckOut.getTime()) &&
        actualCheckOut < today
      ) {
        counts.past++;
        return;
      }
      if (!Number.isNaN(checkOut.getTime()) && checkOut < today) {
        counts.past++;
      }
    });
    return counts;
  }, [bookings]);

  // ─── Filters ──────────────────────────────────────────────────────────────
  const filteredBookings = useMemo(() => {
    let filtered = [...bookings];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    // 1. Date-based tabs
    filtered = filtered.filter((booking) => {
      const status = String(booking.bookingStatus || "").toUpperCase();
      const checkIn = new Date(booking.checkInDate);
      checkIn.setHours(0, 0, 0, 0);
      const checkOut = new Date(booking.checkOutDate);
      checkOut.setHours(0, 0, 0, 0);
      const actualCheckOut = booking.actualCheckOut
        ? new Date(booking.actualCheckOut)
        : null;
      if (actualCheckOut) {
        actualCheckOut.setHours(0, 0, 0, 0);
      }
      if (dateTab === "cancelled") {
        return status === "CANCELLED";
      }
      if (status === "CANCELLED") return false;
      if (dateTab === "upcoming") {
        return (
          status !== "CHECKED_OUT" &&
          !Number.isNaN(checkIn.getTime()) &&
          checkIn > today
        );
      }
      if (dateTab === "new") {
        return (
          status === "CHECKED_IN" ||
          (!Number.isNaN(checkIn.getTime()) &&
            checkIn.getTime() === today.getTime() &&
            status !== "CHECKED_OUT")
        );
      }
      if (dateTab === "past") {
        if (status === "CHECKED_OUT") return true;
        if (actualCheckOut && !Number.isNaN(actualCheckOut.getTime())) {
          return actualCheckOut < today;
        }
        return !Number.isNaN(checkOut.getTime()) && checkOut < today;
      }
      return true;
    });
    // 2. Search
    if (searchTerm) {
      const search = searchTerm.toLowerCase();
      filtered = filtered.filter((booking) => {
        const customer = getCustomer(booking);
        const room = getRoom(booking);
        return (
          booking.bookingNumber?.toLowerCase().includes(search) ||
          customer?.name?.toLowerCase().includes(search) ||
          customer?.mobile?.toLowerCase().includes(search) ||
          room?.roomNumber?.toLowerCase().includes(search) ||
          booking.providerBookingId?.toLowerCase().includes(search) ||
          booking.providerName?.toLowerCase().includes(search) ||
          booking.externalReference?.toLowerCase().includes(search) ||
          booking.bookingSource?.toLowerCase().includes(search)
        );
      });
    }
    // 3. Status filter
    if (statusFilter !== "ALL") {
      filtered = filtered.filter(
        (booking) =>
          String(booking.bookingStatus || "").toUpperCase() ===
          statusFilter.toUpperCase(),
      );
    }
    // 4. Source filter
    if (sourceFilter !== "ALL") {
      if (sourceFilter === "OTA") {
        filtered = filtered.filter((booking) =>
          isOTABooking(booking.bookingSource),
        );
      } else {
        filtered = filtered.filter(
          (booking) => booking.bookingSource === sourceFilter,
        );
      }
    }
    return filtered;
  }, [
    searchTerm,
    statusFilter,
    sourceFilter,
    dateTab,
    bookings,
    getCustomer,
    getRoom,
  ]);

  // ─── Helpers ──────────────────────────────────────────────────────────────
  const getBookingCompany = (
    booking: Booking,
  ): NonNullable<Booking["company"]> | null => {
    if (
      booking.company &&
      typeof booking.company === "object" &&
      booking.company.name
    ) {
      return booking.company;
    }
    if (
      booking.companyId &&
      typeof booking.companyId === "object" &&
      booking.companyId.name
    ) {
      return booking.companyId;
    }
    return null;
  };
  const getBill = (booking: Booking): Bill | null => {
    return booking.bill || null;
  };

  // ─── Navigate to Checkout Page ──────────────────────────────────────────
  const openCheckOutPage = (booking: Booking) => {
    if (booking.bookingStatus !== "CHECKED_IN") return;
    setCheckoutBooking(booking);
  };

  // ─── Form Handlers ────────────────────────────────────────────────────────
  const syncAdditionalCustomers = (adults: number) => {
    const targetAdditionalCount = Math.max(0, adults - 1);
    setAdditionalCustomers((prev) => {
      if (prev.length === targetAdditionalCount) {
        return prev;
      }
      if (prev.length < targetAdditionalCount) {
        const toAdd = targetAdditionalCount - prev.length;
        const added = Array.from({ length: toAdd }, () => ({
          name: "",
          mobile: "",
          gender: "MALE",
          idProofType: "AADHAR",
          idProofNumber: "",
          idProofImage: "",
          idProofFile: null,
          idProofPreview: null,
        }));
        return [...prev, ...added];
      }
      return prev.slice(0, targetAdditionalCount);
    });
  };

  const handleInputChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >,
  ) => {
    const { name, value } = e.target;
    // BOOKING TYPE
    if (name === "bookingType") {
      const newBookingType = value as "DAILY" | "HOURLY";
      const totalAmount = 0; // Refreshed by the server pricing preview.
      setFormData((prev) => ({
        ...prev,
        bookingType: newBookingType,
        hourlyRate: newBookingType === "DAILY" ? 0 : prev.hourlyRate,
        totalAmount,
      }));
      setFormErrors((prev) => ({
        ...prev,
        bookingType: "",
        roomId: "",
        checkInDate: "",
        checkOutDate: "",
      }));
      return;
    }
    // ROOM
    if (name === "roomId") {
      const selectedRoomData = rooms.find(
        (r) => (r._id || r.room_id) === value,
      );
      if (selectedRoomData) {
        const totalAmount = 0; // Refreshed by the server pricing preview.
        const roomCap =
          Number(selectedRoomData.capacity) > 0
            ? Number(selectedRoomData.capacity)
            : 4;
        const currentAdults = Number(formData.adults) || 1;
        const clampedAdults = Math.min(currentAdults, roomCap);
        if (currentAdults > roomCap) {
          showToast(
            `Room #${selectedRoomData.roomNumber} has a max capacity of ${roomCap} customers. Adjusting guest count.`,
            "warning",
          );
        }
        setFormData((prev) => ({
          ...prev,
          roomId: value,
          totalAmount,
          adults: clampedAdults,
        }));
        setSelectedRoom(selectedRoomData);
        syncAdditionalCustomers(clampedAdults);
      }
      setFormErrors((prev) => ({
        ...prev,
        roomId: "",
      }));
      return;
    }
    // CHECK-IN
    if (name === "checkInDate") {
      const checkInDate = new Date(value);
      if (Number.isNaN(checkInDate.getTime())) {
        setFormData((prev) => ({
          ...prev,
          checkInDate: value,
          totalAmount: 0,
        }));
        return;
      }
      let newCheckOut = formData.checkOutDate;
      const currentCheckOut = newCheckOut ? new Date(newCheckOut) : null;
      if (
        currentCheckOut &&
        !Number.isNaN(currentCheckOut.getTime()) &&
        currentCheckOut.getTime() <= checkInDate.getTime()
      ) {
        newCheckOut = "";
      }
      if (formData.bookingType === "DAILY") {
        if (!newCheckOut) {
          const tomorrow = new Date(`${value}Z`);
          tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
          const cutoff = getHotelCheckoutCutoff();
          tomorrow.setUTCHours(cutoff.hour, cutoff.minute, 0, 0);
          newCheckOut = tomorrow.toISOString().slice(0, 16);
        }
      }
      if (formData.bookingType === "HOURLY") {
        const parsedOut = newCheckOut ? new Date(newCheckOut) : null;
        if (
          !parsedOut ||
          Number.isNaN(parsedOut.getTime()) ||
          parsedOut.getTime() <= checkInDate.getTime()
        ) {
          const nextHour = new Date(`${value}Z`);
          nextHour.setUTCHours(nextHour.getUTCHours() + 1);
          newCheckOut = nextHour.toISOString().slice(0, 16);
        }
      }
      const totalAmount = 0; // Refreshed by the server pricing preview.
      setFormData((prev) => ({
        ...prev,
        checkInDate: value,
        checkOutDate: newCheckOut || prev.checkOutDate,
        totalAmount,
      }));
      setFormErrors((prev) => ({
        ...prev,
        checkInDate: "",
        checkOutDate: "",
      }));
      return;
    }
    // CHECK-OUT
    if (name === "checkOutDate") {
      const checkIn = new Date(formData.checkInDate);
      const checkOut = new Date(value);
      if (
        !formData.checkInDate ||
        Number.isNaN(checkIn.getTime()) ||
        Number.isNaN(checkOut.getTime())
      ) {
        setFormData((prev) => ({
          ...prev,
          checkOutDate: value,
          totalAmount: 0,
        }));
        return;
      }
      if (checkOut.getTime() <= checkIn.getTime()) {
        setFormData((prev) => ({ ...prev, checkOutDate: value }));
        setFormErrors((prev) => ({
          ...prev,
          checkOutDate: "Check-out must be later than check-in date & time",
        }));
        return;
      }
      const totalAmount = 0; // Refreshed by the server pricing preview.
      setFormData((prev) => ({
        ...prev,
        checkOutDate: value,
        totalAmount,
      }));
      setFormErrors((prev) => ({
        ...prev,
        checkOutDate: "",
      }));
      return;
    }
    // ADULTS
    if (name === "adults") {
      const cleanVal = value.replace(/\D/g, "");
      const cap =
        selectedRoom && Number(selectedRoom.capacity) > 0
          ? Number(selectedRoom.capacity)
          : 4;
      let numVal = parseInt(cleanVal, 10);
      if (isNaN(numVal) || cleanVal === "") {
        numVal = 1;
      }
      const validAdults = Math.max(1, numVal);
      setFormErrors((prev) => ({
        ...prev,
        roomId:
          validAdults > cap ? `Guest count exceeds room capacity (${cap})` : "",
      }));
      setFormData((prev) => ({
        ...prev,
        adults: validAdults,
      }));
      syncAdditionalCustomers(validAdults);
      return;
    }
    // DEFAULT
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
    if (formErrors[name]) {
      setFormErrors((prev) => ({
        ...prev,
        [name]: "",
      }));
    }
  };
  const handleBookingForChange = (value: "INDIVIDUAL" | "CORPORATE") => {
    setFormData((prev) => ({
      ...prev,
      bookingFor: value,
      companyId:
        value === "CORPORATE"
          ? (typeof selectedCustomer?.companyId === "string"
              ? selectedCustomer.companyId
              : selectedCustomer?.companyId?._id) ||
            selectedCustomer?.company?._id ||
            ""
          : "",
    }));
  };

  // ─── Check-in / Check-out date and time input handlers ─────────────────────
  const handleCheckInInputChange = (part: "date" | "time", value: string) => {
    const current = formData.checkInDate || "";
    const now = toLocalDateTimeInput(new Date());
    const date =
      part === "date" ? value : current.slice(0, 10) || now.slice(0, 10);
    const time =
      part === "time" ? value : current.slice(11, 16) || now.slice(11, 16);
    if (!date || !time) {
      return;
    }
    const localValue = `${date}T${time}`;
    const parsed = dayjs(localValue);
    if (!parsed.isValid()) {
      return;
    }
    handleCheckInChange(parsed);
  };
  const handleCheckOutInputChange = (part: "date" | "time", value: string) => {
    const current = formData.checkOutDate || "";
    const checkIn = formData.checkInDate || "";
    const date =
      part === "date" ? value : current.slice(0, 10) || checkIn.slice(0, 10);
    const cutoff = getHotelCheckoutCutoff();
    const cutoffTime =
      `${String(cutoff.hour).padStart(2, "0")}:` +
      `${String(cutoff.minute).padStart(2, "0")}`;
    const fallbackTime =
      formData.bookingType === "DAILY" ? cutoffTime : checkIn.slice(11, 16);
    const time =
      part === "time" ? value : current.slice(11, 16) || fallbackTime;
    if (!date || !time) {
      return;
    }
    const localValue = `${date}T${time}`;
    const parsed = dayjs(localValue);
    if (!parsed.isValid()) {
      return;
    }
    handleCheckOutChange(parsed);
  };
  const handleCheckInChange = (newValue: Dayjs | null) => {
    if (!newValue || !newValue.isValid()) {
      setFormData((prev) => ({
        ...prev,
        checkInDate: "",
        checkOutDate: "",
        totalAmount: 0,
      }));
      return;
    }
    const value = newValue.format("YYYY-MM-DDTHH:mm");
    const checkInDate = new Date(value);
    let newCheckOut = formData.checkOutDate;
    const currentCheckOut = newCheckOut ? new Date(newCheckOut) : null;
    if (
      currentCheckOut &&
      !Number.isNaN(currentCheckOut.getTime()) &&
      currentCheckOut.getTime() <= checkInDate.getTime()
    ) {
      newCheckOut = "";
    }
    if (formData.bookingType === "DAILY") {
      if (!newCheckOut) {
        const tomorrow = new Date(`${value}Z`);
        tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
        const cutoff = getHotelCheckoutCutoff();
        tomorrow.setUTCHours(cutoff.hour, cutoff.minute, 0, 0);
        newCheckOut = tomorrow.toISOString().slice(0, 16);
      }
    }
    if (formData.bookingType === "HOURLY") {
      const parsedOut = newCheckOut ? new Date(newCheckOut) : null;
      if (
        !parsedOut ||
        Number.isNaN(parsedOut.getTime()) ||
        parsedOut.getTime() <= checkInDate.getTime()
      ) {
        const nextHour = new Date(`${value}Z`);
        nextHour.setUTCHours(nextHour.getUTCHours() + 1);
        newCheckOut = nextHour.toISOString().slice(0, 16);
      }
    }
    const totalAmount = 0; // Refreshed by the server pricing preview.
    setFormData((prev) => ({
      ...prev,
      checkInDate: value,
      checkOutDate: newCheckOut || prev.checkOutDate,
      totalAmount,
    }));
    setFormErrors((prev) => ({
      ...prev,
      checkInDate: "",
      checkOutDate: "",
    }));
  };
  const handleCheckOutChange = (newValue: Dayjs | null) => {
    if (!newValue || !newValue.isValid()) {
      setFormData((prev) => ({
        ...prev,
        checkOutDate: "",
        totalAmount: 0,
      }));
      return;
    }
    const value = newValue.format("YYYY-MM-DDTHH:mm");
    const checkIn = new Date(formData.checkInDate);
    const checkOut = new Date(value);
    if (
      !formData.checkInDate ||
      Number.isNaN(checkIn.getTime()) ||
      Number.isNaN(checkOut.getTime())
    ) {
      setFormData((prev) => ({
        ...prev,
        checkOutDate: value,
        totalAmount: 0,
      }));
      return;
    }
    if (checkOut.getTime() <= checkIn.getTime()) {
      setFormData((prev) => ({ ...prev, checkOutDate: value }));
      setFormErrors((prev) => ({
        ...prev,
        checkOutDate: "Check-out must be later than check-in date & time",
      }));
      return;
    }
    const totalAmount = 0; // Refreshed by the server pricing preview.
    setFormData((prev) => ({
      ...prev,
      checkOutDate: value,
      totalAmount,
    }));
    setFormErrors((prev) => ({
      ...prev,
      checkOutDate: "",
    }));
  };

  // ─── Modal Handlers ───────────────────────────────────────────────────────
  const openCreateModal = () => {
    if (!editor) {
      navigate({ to: "/app/bookings/addBooking", search: {} });
      return;
    }
    if (!canCreateBookings) {
      showToast("You do not have permission to create bookings", "error");
      return;
    }
    setModalMode("create");
    const checkInDateTime = toLocalDateTimeInput(new Date());
    const tomorrow = new Date(`${checkInDateTime.slice(0, 10)}T00:00:00Z`);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    const cutoff = getHotelCheckoutCutoff();
    const checkOutDateTime = `${tomorrow.toISOString().slice(0, 10)}T${String(cutoff.hour).padStart(2, "0")}:${String(cutoff.minute).padStart(2, "0")}`;
    setFormData({
      bookingId: "",
      bookingFor: "INDIVIDUAL",
      customerId: "",
      companyId: "",
      roomId: "",
      bookingType: "DAILY",
      hourlyRate: 0,
      checkInDate: checkInDateTime,
      checkOutDate: checkOutDateTime,
      adults: 1,
      children: 0,
      totalAmount: 0,
      paidAmount: 0,
      remarks: "",
    travelDetails: { arrivingFrom: "", destination: "", purpose: "", transport: "" },
      narrations: [],
    });
    setSelectedRoom(null);
    setFormErrors({});
    setSelectedBooking(null);
    setAdditionalCustomers([]);
    clearActionError();
    setIsModalOpen(true);
  };
  const openEditModal = (booking: Booking) => {
    if (!editor) {
      navigate({
        to: "/app/bookings/addBooking",
        search: { bookingId: booking._id || booking.booking_id },
      });
      return;
    }
    if (!canEditBookings) {
      showToast("You do not have permission to edit bookings", "error");
      return;
    }
    if (!canEditBooking(booking)) {
      showToast(
        "This booking cannot be edited due to provider policy",
        "warning",
      );
      return;
    }
    setModalMode("edit");
    setSelectedBooking(booking);
    const customer = getCustomer(booking);
    const roomObj = getRoom(booking);
    const customerId = customer?._id || customer?.customer_id || "";
    const roomId = roomObj?._id || roomObj?.room_id || "";
    const bookingType = booking.bookingType || "DAILY";
    // COMPANY
    let companyIdValue = "";
    const bookingCompany = booking.companyId;
    const bookingCompanyObj = booking.company;
    if (typeof bookingCompany === "string") {
      companyIdValue = bookingCompany;
    } else if (
      bookingCompany &&
      typeof bookingCompany === "object" &&
      bookingCompany._id
    ) {
      companyIdValue = bookingCompany._id;
    } else if (bookingCompanyObj && bookingCompanyObj._id) {
      companyIdValue = bookingCompanyObj._id;
    }
    // API ISO UTC -> FORM LOCAL DATETIME
    const checkIn = normalizeDateTimeForForm(booking.checkInDate);
    const checkOut = normalizeDateTimeForForm(booking.checkOutDate);
    setFormData({
      bookingId: booking._id || booking.booking_id || "",
      customerId,
      companyId: companyIdValue,
      bookingFor: companyIdValue ? "CORPORATE" : "INDIVIDUAL",
      roomId,
      bookingType,
      hourlyRate:
        bookingType === "HOURLY"
          ? Number(booking.hourlyRate || roomObj?.hourlyRate || 0)
          : 0,
      checkInDate: checkIn,
      checkOutDate: checkOut,
      adults: Number(booking.adults || 1),
      children: Number(booking.children || 0),
      totalAmount: Number(booking.totalAmount || 0),
      paidAmount: Number(booking.paidAmount || 0),
      remarks: booking.remarks || "",
      travelDetails: booking.travelDetails || { arrivingFrom: "", destination: "", purpose: "", transport: "" },
      narrations: booking.narrations || [],
    });
    setSelectedRoom(roomObj);
    setFormErrors({});
    setBookingModalError(null);
    setAdditionalCustomers(
      Array.isArray(booking.additionalCustomers)
        ? booking.additionalCustomers
        : [],
    );
    clearActionError();
    setIsModalOpen(true);
  };
  const initializedEditor = useRef<string | null>(null);
  const [editorError, setEditorError] = useState("");
  const initializeEditor = useLatestCallback(async () => {
    if (!editBookingId) {
      openCreateModal();
      return;
    }
    try {
      const response = await server_post_json(
        booking_list,
        {
          booking_id: editBookingId,
          branch_id: localStorage.getItem("branch-id"),
        },
        { cache: "reload" },
      );
      const booking = response.data?.data as Booking | undefined;
      if (!booking || !canEditBookings || !canEditBooking(booking)) {
        setEditorError("This booking is unavailable or cannot be edited.");
        return;
      }
      openEditModal(booking);
    } catch (error) {
      setEditorError(getApiErrorMessage(error, "Unable to load booking"));
    }
  });
  useEffect(() => {
    const key = editBookingId || "create";
    if (!editor || loading || initializedEditor.current === key) return;
    initializedEditor.current = key;
    void initializeEditor();
  }, [editor, editBookingId, loading, initializeEditor]);

  // ─── Pricing preview ──────────────────────────────────────────────────────
  const [pricing, setPricing] = useState<{
    key: string;
    data: PricingPreview;
  } | null>(null);
  const [pricingError, setPricingError] = useState("");
  const previewNarrations = useMemo(
    () =>
      formData.narrations.filter(
        (item) =>
          item.title.trim() &&
          item.quantity >= 1 &&
          (item.type === "FREE" || item.amount > 0),
      ),
    [formData.narrations],
  );
  const pricingKey = JSON.stringify([
    formData.bookingId,
    formData.roomId,
    formData.bookingType,
    formData.hourlyRate,
    formData.checkInDate,
    formData.checkOutDate,
    previewNarrations,
  ]);
  const currentPricing = pricing?.key === pricingKey ? pricing.data : null;
  useEffect(() => {
    if (
      !editor ||
      !isModalOpen ||
      !formData.roomId ||
      !formData.checkInDate ||
      !formData.checkOutDate ||
      formData.checkOutDate <= formData.checkInDate
    )
      return;
    const controller = new AbortController();
    setPricingError("");
    const timer = window.setTimeout(async () => {
      try {
        const response = await server_post_json(
          booking_preview,
          {
            branch_id: localStorage.getItem("branch-id"),
            room_id: formData.roomId,
            ...(formData.bookingId ? { booking_id: formData.bookingId } : {}),
            bookingType: formData.bookingType,
            hourlyRate: formData.hourlyRate || selectedRoom?.hourlyRate || 0,
            checkInDate: checkoutInputToIso(
              formData.checkInDate.slice(0, 10),
              formData.checkInDate.slice(11),
            ),
            checkOutDate: checkoutInputToIso(
              formData.checkOutDate.slice(0, 10),
              formData.checkOutDate.slice(11),
            ),
            narrations: previewNarrations,
          },
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        if (!response.data?.success)
          throw new Error(response.data?.message || "Unable to calculate stay");
        const data = response.data.data as PricingPreview;
        setPricing({ key: pricingKey, data });
        setFormData((prev) => ({ ...prev, totalAmount: data.roomAmount }));
      } catch (error) {
        if (!controller.signal.aborted)
          setPricingError(
            getApiErrorMessage(error, "Unable to calculate stay"),
          );
      }
    }, 150);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    editor,
    isModalOpen,
    pricingKey,
    formData.bookingId,
    formData.roomId,
    formData.bookingType,
    formData.hourlyRate,
    formData.checkInDate,
    formData.checkOutDate,
    previewNarrations,
    selectedRoom?.hourlyRate,
  ]);

  // ─── Live validation ──────────────────────────────────────────────────────
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);
  const liveErrors = useMemo(() => {
    const errors: Record<string, string> = {};
    for (const [field, label] of [["arrivingFrom", "Coming from"], ["destination", "Going to"], ["purpose", "Visit purpose"], ["transport", "Transport"]]) {
      if (!formData.travelDetails[field]?.trim()) errors[`travelDetails.${field}`] = `${label} is required for the police report`;
    }
    if (!formData.customerId) errors.customerId = "Customer is required";
    if (!formData.roomId) errors.roomId = "Room is required";
    if (!formData.bookingType) errors.bookingType = "Booking type is required";
    if (!formData.checkInDate) errors.checkInDate = "Check-in is required";
    if (!formData.checkOutDate || formData.checkOutDate <= formData.checkInDate)
      errors.checkOutDate = "Checkout must be after check-in";
    const adults = Number(formData.adults),
      children = Number(formData.children);
    if (!Number.isInteger(adults) || adults < 1)
      errors.adults = "At least one adult is required";
    if (!Number.isInteger(children) || children < 0)
      errors.children = "Children must be zero or more";
    if (
      selectedRoom &&
      Math.max(adults, 1 + additionalCustomers.length) + children >
        Number(selectedRoom.capacity || 4)
    )
      errors.roomId = `Guest count exceeds room capacity (${selectedRoom.capacity})`;
    if (
      !Number.isFinite(Number(formData.paidAmount)) ||
      Number(formData.paidAmount) < 0 ||
      Number(formData.paidAmount) > Number(formData.totalAmount)
    )
      errors.paidAmount = "Paid amount must be between zero and the room total";
    if (
      formData.narrations.some(
        (item) =>
          !item.title.trim() ||
          !Number.isSafeInteger(item.quantity) ||
          item.quantity < 1 ||
          (item.type === "CHARGEABLE" &&
            (!Number.isFinite(item.amount) || item.amount <= 0)),
      )
    )
      errors.narrations =
        "Every narration needs a title, valid quantity and positive chargeable price";
    const primary = customers.find(
      (row) => (row._id || row.customer_id) === formData.customerId,
    );
    if (primary && !primary.name?.trim()) errors.primaryName = 'Guest name is required for the police register';
    if (primary && !primary.mobile?.trim()) errors.primaryMobile = 'Guest mobile is required';
    if (formData.customerId && !primaryIdProof.trim()) errors.primaryIdProof = 'ID proof number is required for the police register';
    const proofIds = new Set(
      primaryIdProof.trim()
        ? [primaryIdProof.trim().toLowerCase()]
        : [],
    );
    additionalCustomers.forEach((guest, index) => {
      if (!guest.name.trim())
        errors[`additionalName_${index}`] =
          `Name is required for Customer #${index + 2}`;
      if (!/^[0-9]{10}$/.test(guest.mobile.trim()))
        errors[`additionalMobile_${index}`] = "Mobile must be 10 digits";
      const proof = guest.idProofNumber?.trim().toLowerCase();
      if (!proof) errors[`additionalIdProofNumber_${index}`] = 'ID proof number is required for the police register';
      if (proof && proofIds.has(proof))
        errors[`additionalIdProofNumber_${index}`] =
          "ID Proof Number already used by another customer in this booking";
      if (proof) proofIds.add(proof);
    });
    return errors;
  }, [formData, selectedRoom, additionalCustomers, customers, primaryIdProof]);
  useEffect(() => {
    if (!attemptedSubmit) return;
    setFormErrors((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(next))
        if (/^additional(Name|Mobile|IdProofNumber)_/.test(key) || key.startsWith("travelDetails."))
          delete next[key];
      for (const key of [
        "customerId",
        "primaryIdProof",
        "primaryName",
        "primaryMobile",
        "roomId",
        "bookingType",
        "checkInDate",
        "checkOutDate",
        "adults",
        "children",
        "paidAmount",
        "narrations",
      ])
        delete next[key];
      return { ...next, ...liveErrors };
    });
  }, [attemptedSubmit, liveErrors]);
  useEffect(() => {
    if (!bookingModalError) return;
    scheduleTimeout(() => setBookingModalError(null), 5000, "booking-error");
  }, [bookingModalError, scheduleTimeout]);
  useEffect(() => {
    if (editor && actionError)
      scheduleTimeout(clearActionError, 5000, "booking-global-error");
  }, [editor, actionError, scheduleTimeout, clearActionError]);

  // ─── Customer Detail Modal Handlers ─────────────────────────────────────
  const openCustomerDetailModal = (customer: Customer | null) => {
    if (!customer) {
      showToast("No customer details available", "warning");
      return;
    }
    setSelectedCustomerForDetail(customer);
    clearActionError();
    setIsCustomerDetailModalOpen(true);
  };

  // ─── Booking Actions ─────────────────────────────────────────────────────
  const handleCheckIn = async (booking: Booking) => {
    return runAction("handleCheckIn", async () => {
      if (isProcessing) return;
      try {
        setIsProcessing(true);
        const response = await server_post_json(booking_check_in, {
          booking_id: booking._id || booking.booking_id,
        });
        if (response?.data?.success) {
          showToast(
            `Check-in complete for ${booking.bookingNumber}`,
            "success",
          );
          const branchId = localStorage.getItem("branch-id");
          removePageCache(`bookings-page-cache-${branchId}`);
          setBookings(previous => previous.map(item => (item._id || item.booking_id) === (booking._id || booking.booking_id) ? { ...item, bookingStatus: "CHECKED_IN" } : item));
          await master_get_data(true);
        } else {
          showToast(response?.data?.message || "Check-in failed", "error");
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
        setIsProcessing(false);
      }
    });
  };
  const handleCancelBooking = async (booking: Booking) => {
    return runAction("handleCancelBooking", async () => {
      if (isProcessing) return;
      try {
        setIsProcessing(true);
        const response = await server_post_json(cancel_booking, {
          booking_id: booking._id || booking.booking_id,
        });
        if (response?.data?.success) {
          showToast(
            `Booking ${booking.bookingNumber} cancelled`,
            "success",
          );
          await master_get_data();
          setIsCancelModalOpen(false);
        } else {
          showToast(
            response?.data?.message || "Failed to cancel booking",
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
        setIsProcessing(false);
      }
    });
  };

  // ─── Derived form values ─────────────────────────────────────────────────
  const selectedCustomerObj = customers.find(
    (c) => (c._id || c.customer_id) === formData.customerId,
  );
  const isCorporateCustomer = formData.bookingFor === "CORPORATE";
  const selectedCompanyInfo =
    isCorporateCustomer && selectedCustomerObj
      ? selectedCustomerObj.company ||
        (selectedCustomerObj.companyId &&
        typeof selectedCustomerObj.companyId === "object"
          ? selectedCustomerObj.companyId
          : null)
      : null;

  // ─── Submit Booking ─────────────────────────────────────────────────────
  const saveBooking = async () => {
    setAttemptedSubmit(true);
    if (Object.keys(liveErrors).length) {
      setFormErrors(liveErrors);
      return;
    }
    if (editor && !currentPricing) {
      showToast("Wait for the stay calculation before saving", "warning");
      return;
    }

    return runAction("saveBooking", async () => {
      if (isCreatingBooking) {
        return;
      }
      setIsCreatingBooking(true);
      setBookingModalError(null);
      try {
        // CUSTOMER
        let customerIdToSend = formData.customerId;
        const selectedCustomer = customers.find((c) => {
          const cId = c._id || c.customer_id || c.id;
          return (
            cId === formData.customerId ||
            c.name === formData.customerId ||
            c.mobile === formData.customerId
          );
        });
        if (selectedCustomer) {
          customerIdToSend =
            selectedCustomer._id ||
            selectedCustomer.customer_id ||
            selectedCustomer.id ||
            "";
        }
        // ROOM
        let roomIdToSend = formData.roomId;
        const selectedRoomData = rooms.find((r) => {
          const rId = r._id || r.room_id || r.id;
          return rId === formData.roomId || r.roomNumber === formData.roomId;
        });
        if (selectedRoomData) {
          roomIdToSend =
            selectedRoomData._id ||
            selectedRoomData.room_id ||
            selectedRoomData.id ||
            "";
        }
        // VALIDATION
        const errors: Record<string, string> = {};
        if (!customerIdToSend) {
          errors.customerId = "Customer is required";
        }
        if (formData.bookingFor === "CORPORATE" && !formData.companyId) {
          errors.companyId =
            "Corporate booking requires a linked company. Please choose a corporate customer or switch to Individual.";
        }
        if (formData.customerId && formData.bookingFor) {
          const cust = customers.find(
            (c) => (c._id || c.customer_id) === formData.customerId,
          );
          if (cust) {
            const custType = String(
              cust.customerType || "INDIVIDUAL",
            ).toUpperCase();
            if (
              custType === "INDIVIDUAL" &&
              formData.bookingFor === "CORPORATE"
            ) {
              errors.customerId =
                "This is an individual customer. Cannot create corporate booking.";
            }
          }
        }
        if (!roomIdToSend) {
          errors.roomId = "Room is required";
        }
        if (!formData.checkInDate) {
          errors.checkInDate = "Check-in date is required";
        }
        if (!formData.checkOutDate) {
          errors.checkOutDate = "Check-out date is required";
        }
        // LOCAL DATE VALIDATION
        const localCheckIn = formData.checkInDate
          ? new Date(formData.checkInDate)
          : null;
        const localCheckOut = formData.checkOutDate
          ? new Date(formData.checkOutDate)
          : null;
        if (localCheckIn && Number.isNaN(localCheckIn.getTime())) {
          errors.checkInDate = "Invalid check-in date & time";
        }
        if (localCheckOut && Number.isNaN(localCheckOut.getTime())) {
          errors.checkOutDate = "Invalid check-out date & time";
        }
        if (
          localCheckIn &&
          localCheckOut &&
          !Number.isNaN(localCheckIn.getTime()) &&
          !Number.isNaN(localCheckOut.getTime()) &&
          localCheckOut.getTime() <= localCheckIn.getTime()
        ) {
          errors.checkOutDate =
            "Check-out must be later than check-in date & time";
        }
        // HOURLY RATE
        const hourlyRate =
          Number(selectedRoomData?.hourlyRate || formData.hourlyRate || 0) || 0;
        if (formData.bookingType === "HOURLY" && hourlyRate <= 0) {
          errors.roomId = "Hourly rate is required and must be greater than 0";
        }
        // ROOM CAPACITY
        const roomCapacity =
          selectedRoomData && Number(selectedRoomData.capacity) > 0
            ? Number(selectedRoomData.capacity)
            : 4;
        const currentTotalGuests = 1 + additionalCustomers.length;
        if (
          Math.max(currentTotalGuests, Number(formData.adults)) +
            Number(formData.children) >
          roomCapacity
        ) {
          errors.roomId = `Total customers (${currentTotalGuests}) cannot exceed room capacity (${roomCapacity})`;
        }
        // ID PROOF VALIDATION
        if (
          formData.narrations.some(
            (item) =>
              !item.title.trim() ||
              !Number.isSafeInteger(item.quantity) ||
              item.quantity < 1 ||
              (item.type === "CHARGEABLE" &&
                (!Number.isFinite(item.amount) || item.amount <= 0)),
          )
        )
          errors.narrations =
            "Every narration needs a title, valid quantity and positive chargeable price";
        const allIdProofs: string[] = [];
        if (primaryIdProof.trim()) allIdProofs.push(primaryIdProof.trim().toLowerCase());
        for (let i = 0; i < additionalCustomers.length; i++) {
          const guest = additionalCustomers[i];
          if (!guest.name.trim()) {
            errors[`additionalName_${i}`] =
              `Name is required for Customer #${i + 2}`;
          }
          if (!guest.mobile.trim()) {
            errors[`additionalMobile_${i}`] =
              `Mobile is required for Customer #${i + 2}`;
          } else if (!/^[0-9]{10}$/.test(guest.mobile.trim())) {
            errors[`additionalMobile_${i}`] =
              `Mobile must be 10 digits for Customer #${i + 2}`;
          }
          const idProof = guest.idProofNumber?.trim().toLowerCase();
          if (idProof) {
            if (allIdProofs.includes(idProof)) {
              errors[`additionalIdProofNumber_${i}`] =
                "ID Proof Number already used by another customer in this booking";
            } else {
              allIdProofs.push(idProof);
            }
          }
        }
        // PAYMENT
        const pAmt = Number(formData.paidAmount) || 0;
        const tAmt = Number(formData.totalAmount) || 0;
        if (pAmt > tAmt) {
          errors.paidAmount = `Advance payment (₹${pAmt}) cannot exceed Total Amount (₹${tAmt}).`;
        } else if (
          pAmt > 0 &&
          (modalMode === "create" ||
            pAmt !== Number(selectedBooking?.paidAmount || 0))
        ) {
          if (
            tempPaymentMode === "UPI" &&
            !/^\d{12}$/.test(tempTransactionId)
          ) {
            errors.paidAmount = "UPI UTR must be exactly 12 digits.";
          } else if (
            tempPaymentMode === "BANK_TRANSFER" &&
            !/^[A-Za-z0-9]{6,22}$/.test(tempTransactionId)
          ) {
            errors.paidAmount =
              "Bank UTR must be 6-22 alphanumeric characters.";
          } else if (
            tempPaymentMode === "CARD" &&
            !/^[A-Za-z0-9]{4,12}$/.test(tempTransactionId)
          ) {
            errors.paidAmount =
              "Card approval code must be 4-12 alphanumeric characters.";
          } else if (
            tempPaymentMode === "ONLINE" &&
            !/^[A-Za-z0-9_-]{8,30}$/.test(tempTransactionId)
          ) {
            errors.paidAmount =
              "Online transaction ID is invalid or too short.";
          }
        }
        // DATE -> ISO CONVERSION
        const checkInISO = localDateTimeToISO(formData.checkInDate);
        const checkOutISO = localDateTimeToISO(formData.checkOutDate);
        if (!checkInISO) {
          errors.checkInDate = "Invalid check-in date & time";
        }
        if (!checkOutISO) {
          errors.checkOutDate = "Invalid check-out date & time";
        }
        // STOP ON ERROR
        if (Object.keys(errors).length > 0) {
          setFormErrors(errors);
          const firstError = Object.values(errors)[0];
          if (firstError) {
            showToast(firstError, "error");
          }
          return;
        }
        if (selectedCustomer && primaryIdProof.trim() !== (selectedCustomer.idProofNumber || '').trim()) {
          const customerUpdate = new FormData();
          customerUpdate.append('customer_id', customerIdToSend);
          customerUpdate.append('idProofNumber', primaryIdProof.trim());
          customerUpdate.append('branch_id', localStorage.getItem('branch-id') || '');
          const result = await server_post_data(create_update_customer, customerUpdate);
          if (!result.data?.success) throw new Error(result.data?.message || 'Unable to save guest identification');
        }
        // UPLOAD ADDITIONAL GUEST FILES
        const uploadedAdditionalCustomers = await Promise.all(
          additionalCustomers.map(async (guest) => {
            let imageUrl = guest.idProofImage || "";
            if (guest.idProofFile) {
              try {
                const fileData = new FormData();
                fileData.append("file", guest.idProofFile);
                const uploadRes = await server_post_data(
                  upload_image,
                  fileData,
                );
                if (
                  uploadRes?.data?.success &&
                  (uploadRes.data.url || uploadRes.data.data?.url)
                ) {
                  imageUrl = uploadRes.data.url || uploadRes.data.data?.url;
                }
              } catch (err) {
                if (normalizeApiError(err).kind === "cancelled") return;
                reportActionError(err);
                setFormErrors((prev) => ({
                  ...prev,
                  ...getApiFieldErrors(err, Object.keys(formData)),
                }));
                logClientError("Dashboard operation failed", err);
              }
            }
            return {
              ...(guest._id ? { _id: guest._id } : {}),
              name: guest.name.trim(),
              mobile: guest.mobile.trim(),
              gender: guest.gender || "MALE",
              idProofType: guest.idProofType || "AADHAR",
              idProofNumber: (guest.idProofNumber || "").trim(),
              idProofImage: imageUrl,
            };
          }),
        );
        // REMARKS
        let finalRemarks = formData.remarks || "";
        if (Number(formData.paidAmount) > 0 && modalMode === "create") {
          const advInfo = `[Advance via ${tempPaymentMode}${tempTransactionId ? ` - Ref: ${tempTransactionId}` : ""}]`;
          finalRemarks = finalRemarks ? `${advInfo} ${finalRemarks}` : advInfo;
        }
        // FINAL PAYLOAD
        const payload: Record<string, unknown> = {
          customer_id: customerIdToSend,
          room_id: roomIdToSend,
          company_id:
            formData.bookingFor === "CORPORATE" && formData.companyId
              ? formData.companyId
              : null,
          bookingType: formData.bookingType,
          hourlyRate:
            formData.bookingType === "HOURLY" ? hourlyRate : undefined,
          // Always absolute ISO timestamps
          checkInDate: checkInISO,
          checkOutDate: checkOutISO,
          adults: Math.max(
            Number(formData.adults) || 1,
            1 + uploadedAdditionalCustomers.length,
          ),
          children: Number(formData.children) || 0,
          paidAmount: Number(formData.paidAmount) || 0,
          remarks: finalRemarks,
          travelDetails: Object.fromEntries(["arrivingFrom", "destination", "purpose", "transport"].map(field => [field, formData.travelDetails[field] || ""])),
          narrations: formData.narrations,
          bookingSource:
            modalMode === "edit" ? selectedBooking?.bookingSource : "RECEPTION",
          additionalCustomers: uploadedAdditionalCustomers,
        };
        if (formData.bookingId) {
          payload.booking_id = formData.bookingId;
        }
        // API
        const response = await server_post_json(booking_create_update, payload);
        if (response?.data?.success) {
          showToast(
            modalMode === "edit"
              ? "Booking updated"
              : "Booking created",
            "success",
          );
          setIsModalOpen(false);
          // DATE TAB
          const checkInDate = new Date(formData.checkInDate);
          let targetTab: DateTab = "new";
          if (!Number.isNaN(checkInDate.getTime())) {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const checkInDay = new Date(checkInDate);
            checkInDay.setHours(0, 0, 0, 0);
            if (checkInDay > today) {
              targetTab = "upcoming";
            } else if (checkInDay.getTime() === today.getTime()) {
              targetTab = "new";
            } else {
              targetTab = "past";
            }
          }
          setDateTab(targetTab);
          sessionStorage.setItem("bookings-date-tab", targetTab);
          // Remove stale cached bookings
          const branchId = localStorage.getItem("branch-id");
          if (branchId) {
            removePageCache(`bookings-page-cache-${branchId}`);
          }
          if (editor) {
            const savedId = response.data?.data?.booking_id || response.data?.data?._id;
            navigate({ to: "/app/bookings", search: modalMode === 'create' && savedId ? { bookingId: String(savedId) } : {} });
            return;
          }
          await master_get_data(true);
        } else {
          const msg =
            response?.data?.message ||
            response?.data?.error ||
            "Operation failed";
          setBookingModalError(msg);
          showToast(msg, "error");
        }
      } catch (error: unknown) {
        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);
        setFormErrors((prev) => ({
          ...prev,
          ...getApiFieldErrors(error, Object.keys(formData)),
        }));
        const serverMsg = getApiErrorMessage(error, "Error saving booking");
        setBookingModalError(serverMsg);
        scheduleTimeout(() => {
          setBookingModalError(null);
        }, 6000);
        showToast(
          getApiErrorMessage(
            error,
            "Unable to complete this request. Please try again.",
          ),
          "error",
        );
      } finally {
        setIsCreatingBooking(false);
      }
    });
  };
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    await saveBooking();
  };

  // ─── Modal Openers ──────────────────────────────────────────────────────
  const openCancelModal = (booking: Booking) => {
    setSelectedBooking(booking);
    clearActionError();
    setIsCancelModalOpen(true);
  };

  const isEarlyCheckoutBooking = (booking: Booking): boolean =>
    isEarlyDeparture(booking);

  // ─── UI Helpers ─────────────────────────────────────────────────────────────
  const getStatusColor = (status: string) => {
    switch (status) {
      case "BOOKED":
        return "bg-blue-500/10 text-blue-600 border-blue-200";
      case "CHECKED_IN":
        return "bg-green-500/10 text-green-600 border-green-200";
      case "CHECKED_OUT":
        return "bg-gray-500/10 text-gray-600 border-gray-200";
      case "CANCELLED":
        return "bg-red-500/10 text-red-600 border-red-200";
      default:
        return "bg-gray-500/10 text-gray-600 border-gray-200";
    }
  };
  const getStatusIcon = (status: string): LucideIcon => {
    switch (status) {
      case "BOOKED":
        return Calendar;
      case "CHECKED_IN":
        return LogIn;
      case "CHECKED_OUT":
        return LogOut;
      case "CANCELLED":
        return X;
      default:
        return AlertCircle;
    }
  };
  const getStatusLabel = (status: string): string => {
    if (!status) return "-";
    return status.replace(/_/g, " ");
  };
  const getPaymentStatusColor = (status: string) => {
    switch (status) {
      case "PAID":
        return "bg-green-500/10 text-green-600";
      case "PARTIAL":
        return "bg-yellow-500/10 text-yellow-600";
      case "PENDING":
        return "bg-red-500/10 text-red-600";
      default:
        return "bg-gray-500/10 text-gray-600";
    }
  };
  const getAvailableRooms = () => {
    return rooms.filter(
      (room) =>
        !room.status || room.status?.toString().toUpperCase() === "AVAILABLE",
    );
  };
  const getGenderLabel = (gender?: string): string => {
    if (!gender) return "-";
    return gender.charAt(0) + gender.slice(1).toLowerCase();
  };
  const formatDateTime = (dateString?: string | null) => {
    if (!dateString) return "N/A";
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return "N/A";
    return date.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  };
  const formatShortDate = (dateString?: string | null) => {
    if (!dateString) return "—";
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
  };
  const formatShortTime = (dateString?: string | null) => {
    if (!dateString) return "";
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  };
  const toFixedNumber = (amount: number, _decimals: number = 0): number => {
    if (typeof amount !== "number" || isNaN(amount)) return 0;
    return Math.round(amount);
  };

  if (!canViewBookings) {
    return (
      <div className="mx-auto">
        <div className="rounded-2xl border border-border bg-card py-14 text-center shadow-sm">
          <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-muted">
            <Lock className="h-6 w-6 text-muted-foreground" />
          </span>
          <h3 className="text-lg font-semibold text-foreground">
            Access denied
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            You don't have permission to view bookings
          </p>
        </div>
      </div>
    );
  }
  // ─── Loading ───────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="mx-auto animate-pulse space-y-4">
        <div className="h-20 rounded-2xl bg-muted" />
        <div className="h-12 rounded-2xl bg-muted" />
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-52 rounded-2xl bg-muted" />
          ))}
        </div>
      </div>
    );
  }

  // ─── Render ──────────────────────────────────────────────────────────────
  const tabs: { key: DateTab; label: string; count: number; icon: LucideIcon }[] =
    [
      {
        key: "upcoming",
        label: "Upcoming",
        count: tabCounts.upcoming,
        icon: CalendarClock,
      },
      { key: "new", label: "In house", count: tabCounts.new, icon: BedDouble },
      { key: "past", label: "Past", count: tabCounts.past, icon: Clock },
      {
        key: "cancelled",
        label: "Cancelled",
        count: tabCounts.cancelled,
        icon: X,
      },
    ];
  const hasActiveFilters = searchTerm !== "" || statusFilter !== "ALL";

  return (
    <div className="mx-auto w-full max-w-[1600px] pb-24 sm:pb-6">
      <ApiErrorAlert error={actionError} />

      <ToastNotification toast={toast} setToast={setToast} />

      {!editor && (
        <>
          {/* ─── Sticky toolbar: title, tabs, search ─────────────────────── */}
          <div className="sticky top-2 z-30 mb-5 space-y-3 rounded-2xl border border-border bg-card/90 p-3 shadow-sm backdrop-blur-md sm:p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="truncate text-lg font-bold tracking-tight text-foreground sm:text-2xl">
                  Bookings
                </h1>
                <p className="hidden text-xs text-muted-foreground sm:block sm:text-sm">
                  Check guests in and out, review stays and collect payments
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  onClick={() => master_get_data(true)}
                  disabled={refreshing}
                  aria-label="Refresh bookings"
                  className={ghostBtn}
                >
                  <RefreshCw
                    className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
                  />
                  <span className="hidden sm:inline">Refresh</span>
                </button>
                {canCreateBookings && (
                  <button
                    onClick={openCreateModal}
                    className={`${primaryBtn} hidden sm:inline-flex`}
                  >
                    <Plus className="h-4 w-4" />
                    New booking
                  </button>
                )}
              </div>
            </div>

            {/* Tabs */}
            <div
              role="tablist"
              className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto rounded-xl bg-muted/60 p-1"
            >
              {tabs.map((tab) => {
                const isActive = dateTab === tab.key;
                const TabIcon = tab.icon;
                return (
                  <button
                    key={tab.key}
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setDateTab(tab.key)}
                    className={`flex min-w-[96px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition-all ${
                      isActive
                        ? "bg-card text-foreground shadow-sm ring-1 ring-border"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <TabIcon
                      className={`hidden h-3.5 w-3.5 sm:block ${isActive ? "text-primary" : ""}`}
                    />
                    <span>{tab.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none ${
                        isActive
                          ? "bg-primary text-primary-foreground"
                          : "bg-background text-muted-foreground"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Search + filter */}
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search by booking no., guest, mobile, room or provider ID"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className={`${inputCls()} pl-9 pr-9`}
                />
                {searchTerm && (
                  <button
                    onClick={() => setSearchTerm("")}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-muted"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  aria-label="Filter by status"
                  className={`${inputCls()} sm:w-44`}
                >
                  <option value="ALL">All statuses</option>
                  <option value="BOOKED">Booked</option>
                  <option value="CHECKED_IN">Checked in</option>
                  <option value="CHECKED_OUT">Checked out</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
                {hasActiveFilters && (
                  <button
                    onClick={() => {
                      setSearchTerm("");
                      setStatusFilter("ALL");
                    }}
                    className={`${ghostBtn} h-10 shrink-0`}
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* ─── Booking cards ─────────────────────────────────────────── */}
          {filteredBookings.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card px-4 py-14 text-center">
              <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-muted">
                <Calendar className="h-6 w-6 text-muted-foreground" />
              </span>
              <h3 className="text-base font-semibold text-foreground">
                No bookings here
              </h3>
              <p className="mx-auto mt-1 max-w-xs text-sm text-muted-foreground">
                {hasActiveFilters
                  ? "Nothing matches your search or filter. Try clearing them."
                  : "Create a booking to see it in this tab."}
              </p>
              {!hasActiveFilters && canCreateBookings && (
                <button onClick={openCreateModal} className={`${primaryBtn} mt-5`}>
                  <Plus className="h-4 w-4" />
                  New booking
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <TooltipProvider delayDuration={100}>
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                {filteredBookings.map((booking: Booking) => {
  // ============================================================
  // BASIC BOOKING DATA
  // ============================================================

  const customer =
    getCustomer(booking);

  const room =
    getRoom(booking);

  const StatusIcon =
    getStatusIcon(
      booking.bookingStatus,
    );

  const bookingKey =
    booking._id ||
    booking.booking_id ||
    "";

  const bill =
    getBill(booking);

  const isHourly =
    booking.bookingType ===
    "HOURLY";

  const isCheckedIn =
    booking.bookingStatus ===
    "CHECKED_IN";

  const isCheckedOut =
    booking.bookingStatus ===
    "CHECKED_OUT";

  const isBooked =
    booking.bookingStatus ===
    "BOOKED";

  // ============================================================
  // MONEY HELPER
  // ============================================================

  const round2 = (
    value: unknown,
  ) =>
    Math.round(
      Math.max(
        0,
        Number(value || 0),
      ) * 100,
    ) / 100;

  // ============================================================
  // BILL PAYMENT DETAILS
  // ============================================================

  const paymentDetails =
    Array.isArray(
      bill?.paymentDetails,
    )
      ? bill.paymentDetails
      : [];

  // ============================================================
  // ADVANCE FROM BILL PAYMENT DETAILS
  // ============================================================

  const paymentDetailsAdvance =
    round2(
      paymentDetails.reduce(
        (
          sum: number,
          payment,
        ) => {
          const mode =
            String(
              payment?.mode || "",
            ).toUpperCase();

          const txn =
            String(
              payment
                ?.transactionId ||
                "",
            ).toUpperCase();

          const isAdvance =
            mode === "ADVANCE" ||
            txn ===
              "PREVIOUS_ADVANCE";

          if (!isAdvance) {
            return sum;
          }

          return (
            sum +
            Math.max(
              0,
              Number(
                payment
                  ?.amount || 0,
              ),
            )
          );
        },
        0,
      ),
    );

  // ============================================================
  // ADVANCE PAID
  // ============================================================
  //
  // IMPORTANT:
  //
  // Active booking may not have Bill yet.
  //
  // Example:
  //
  // booking.totalAmount  = 1500
  // booking.paidAmount   = 500
  // booking.pendingAmount = 1000
  // bill = null
  //
  // In this case booking.paidAmount is the advance.
  // ============================================================

  const advancePaid =
    round2(
      bill
        ? (
            bill.advancePaidAmount ??
            (
              paymentDetailsAdvance >
              0
                ? paymentDetailsAdvance
                : booking.paidAmount
            )
          )
        : booking.paidAmount,
    );

  // ============================================================
  // GROSS TOTAL
  // ============================================================
  //
  // Before checkout:
  // booking.totalAmount
  //
  // After bill generation:
  // bill gross/grand total
  // ============================================================

  const grossTotal =
    round2(
      bill
        ? (
            bill.grossTotalAmount ??
            bill.grandTotal ??
            booking.totalAmount
          )
        : booking.totalAmount,
    );

  // ============================================================
  // SETTLEMENT PAID
  // ============================================================

  const settlementPaid =
    round2(
      bill
        ?.settlementPaidAmount ??
        paymentDetails.reduce(
          (
            sum: number,
            payment,
          ) => {
            const mode =
              String(
                payment?.mode ||
                  "",
              ).toUpperCase();

            const txn =
              String(
                payment
                  ?.transactionId ||
                  "",
              ).toUpperCase();

            const isAdvance =
              mode ===
                "ADVANCE" ||
              txn ===
                "PREVIOUS_ADVANCE";

            if (isAdvance) {
              return sum;
            }

            return (
              sum +
              Math.max(
                0,
                Number(
                  payment
                    ?.amount || 0,
                ),
              )
            );
          },
          0,
        ),
    );

  // ============================================================
  // TOTAL PAYABLE AFTER ADVANCE
  // ============================================================

  const totalPayable =
    round2(
      bill
        ? (
            bill.totalPayableAmount ??
            Math.max(
              0,
              grossTotal -
                advancePaid,
            )
          )
        : Math.max(
            0,
            grossTotal -
              advancePaid,
          ),
    );

  // ============================================================
  // CURRENT BALANCE / PENDING
  // ============================================================
  //
  // No bill:
  // booking.pendingAmount is authoritative.
  //
  // Bill exists:
  // bill.currentBalanceAmount / bill.pendingAmount
  // ============================================================

  const currentBalance =
    round2(
      bill
        ? (
            bill.currentBalanceAmount ??
            bill.pendingAmount ??
            Math.max(
              0,
              totalPayable -
                settlementPaid,
            )
          )
        : (
            booking.pendingAmount ??
            Math.max(
              0,
              grossTotal -
                advancePaid,
            )
          ),
    );

  // ============================================================
  // STAY INFO
  // ============================================================

  const company =
    getBookingCompany(
      booking,
    );

  const billingDays =
    getBookingBillingDays(
      booking,
    );

  const stayLabel =
    isHourly
      ? `${
          booking.billing
            ?.billingHours ??
          "—"
        } hr`
      : `${billingDays || "—"} ${
          billingDays === 1
            ? "day"
            : "days"
        }`;

  const early =
    isCheckedIn &&
    isEarlyCheckoutBooking(
      booking,
    );

  return (
    <article
      key={bookingKey}
      className="group relative min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition-shadow hover:shadow-md"
    >
      <span
        aria-hidden
        className={`absolute inset-y-0 left-0 w-1.5 ${
          statusAccent[
            booking
              .bookingStatus
          ] ||
          "bg-gray-300"
        }`}
      />

      <div className="p-4 pl-5">
        {/* =====================================================
            ROW 1 — BOOKING NUMBER / STATUS / ACTIONS
        ====================================================== */}

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-base font-bold tracking-tight text-foreground">
                {
                  booking.bookingNumber
                }
              </span>

              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getStatusColor(
                  booking.bookingStatus,
                )}`}
              >
                <StatusIcon className="h-3 w-3" />

                {getStatusLabel(
                  booking.bookingStatus,
                )}
              </span>

              <span className="inline-flex items-center rounded-full border border-border bg-muted/50 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                {isHourly
                  ? "Hourly"
                  : "Daily"}
              </span>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${getBookingSourceBadgeColor(
                  booking.bookingSource,
                )}`}
              >
                {getBookingSourceEmoji(
                  booking.bookingSource,
                )}{" "}
                {getBookingSourceLabel(
                  booking.bookingSource,
                )}
              </span>

              {company && (
                <span className="inline-flex max-w-[200px] items-center gap-1 rounded-full border border-purple-200 bg-purple-500/10 px-2 py-0.5 text-[11px] font-semibold text-purple-700">
                  <Building2 className="h-3 w-3 shrink-0" />

                  <span className="truncate">
                    {company.name ||
                      "Corporate"}
                  </span>
                </span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            {canViewBookings && (
              <ActionTip label="Booking details">
                <button
                  type="button"
                  aria-label="Booking details"
                  onClick={() =>
                    openViewModal(
                      booking,
                    )
                  }
                  className={`${iconBtn} text-muted-foreground hover:bg-muted hover:text-foreground`}
                >
                  <Eye className="h-4 w-4" />
                </button>
              </ActionTip>
            )}

            {(isBooked ||
              isCheckedIn) &&
              canEditBookings &&
              canEditBooking(
                booking,
              ) && (
                <ActionTip label="Edit booking">
                  <button
                    type="button"
                    aria-label="Edit booking"
                    onClick={() =>
                      openEditModal(
                        booking,
                      )
                    }
                    className={`${iconBtn} text-primary hover:bg-primary/10`}
                  >
                    <Edit className="h-4 w-4" />
                  </button>
                </ActionTip>
              )}

            {isBooked &&
              canDeleteBookings && (
                <ActionTip label="Cancel reservation">
                  <button
                    type="button"
                    aria-label="Cancel reservation"
                    onClick={() =>
                      openCancelModal(
                        booking,
                      )
                    }
                    className={`${iconBtn} text-red-600 hover:bg-red-50`}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </ActionTip>
              )}
          </div>
        </div>

        {/* =====================================================
            ROW 2 — CUSTOMER + ROOM
        ====================================================== */}

        <div className="mt-4 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={!customer}
            onClick={() =>
              customer &&
              openCustomerDetailModal(
                customer,
              )
            }
            className="group/guest flex min-w-0 items-center gap-3 text-left disabled:pointer-events-none"
          >
            <Avatar
              name={
                customer?.name
              }
            />

            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-foreground group-hover/guest:text-primary">
                {customer?.name ||
                  "Guest not found"}
              </span>

              <span className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                <Phone className="h-3 w-3" />

                {customer?.mobile ||
                  "—"}
              </span>
            </span>
          </button>

          <div className="shrink-0 rounded-xl border border-border bg-muted/40 px-3 py-1.5 text-right">
            <p className="flex items-center justify-end gap-1 text-sm font-bold text-foreground">
              <BedDouble className="h-3.5 w-3.5 text-primary" />

              #
              {room?.roomNumber ||
                "N/A"}
            </p>

            <p className="max-w-[110px] truncate text-[11px] text-muted-foreground">
              {room?.roomType ||
                "—"}
            </p>
          </div>
        </div>

        {/* =====================================================
            ROW 3 — STAY TIMELINE
        ====================================================== */}

        <div className="mt-4 flex items-center gap-3 rounded-xl bg-muted/40 px-3 py-2.5">
          <div className="min-w-0">
            <p className="text-[11px] text-muted-foreground">
              Check-in
            </p>

            <p className="text-sm font-semibold text-foreground">
              {formatShortDate(
                booking.checkInDate,
              )}
            </p>

            <p className="text-[11px] text-muted-foreground">
              {formatShortTime(
                booking.checkInDate,
              )}
            </p>
          </div>

          <div className="flex flex-1 items-center gap-2 text-muted-foreground">
            <span className="h-px flex-1 bg-border" />

            <span className="inline-flex items-center gap-1 rounded-full bg-card px-2 py-0.5 text-[11px] font-semibold text-primary ring-1 ring-border">
              <Clock className="h-3 w-3" />

              {stayLabel}
            </span>

            <ArrowRight className="h-3.5 w-3.5" />
          </div>

          <div className="min-w-0 text-right">
            <p className="text-[11px] text-muted-foreground">
              Check-out
            </p>

            <p className="text-sm font-semibold text-foreground">
              {formatShortDate(
                booking.checkOutDate,
              )}
            </p>

            <p className="text-[11px] text-muted-foreground">
              {formatShortTime(
                booking.checkOutDate,
              )}
            </p>
          </div>
        </div>

        {/* =====================================================
            ROW 4 — BILLING + PRIMARY ACTION
        ====================================================== */}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <div>
            <p className="text-[11px] text-muted-foreground">
              {bill
                ? "Total"
                : "Room + narration"}
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-base font-bold text-foreground">
                ₹
                {money(
                  grossTotal,
                )}
              </span>

              {advancePaid >
                0 && (
                <span className="rounded-full bg-blue-500/10 px-2 py-0.5 text-[11px] font-semibold text-blue-600">
                  Advance ₹
                  {money(
                    advancePaid,
                  )}
                </span>
              )}

              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  currentBalance >
                  0
                    ? "bg-red-500/10 text-red-600"
                    : "bg-emerald-500/10 text-emerald-600"
                }`}
              >
                {currentBalance >
                0
                  ? `Pending ₹${money(
                      currentBalance,
                    )}`
                  : "Settled"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isBooked && (
              <button
                type="button"
                onClick={() =>
                  handleCheckIn(
                    booking,
                  )
                }
                disabled={
                  isProcessing ||
                  isActionPending(
                    "handleCheckIn",
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50"
              >
                <LogIn className="h-4 w-4" />

                Check in
              </button>
            )}

            {isCheckedIn && (
              <button
                type="button"
                onClick={() =>
                  openCheckOutPage(
                    booking,
                  )
                }
                disabled={
                  isProcessing
                }
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition active:scale-[0.98] disabled:opacity-50 ${
                  early
                    ? "bg-orange-600 hover:bg-orange-700"
                    : "bg-amber-500 hover:bg-amber-600"
                }`}
              >
                <LogOut className="h-4 w-4" />

                {early
                  ? "Early check-out"
                  : "Check out"}
              </button>
            )}

            {isCheckedOut && (
              <button
                type="button"
                onClick={() => {
                  setSelectedBooking(
                    booking,
                  );

                  clearActionError();

                  setIsBillModalOpen(
                    true,
                  );
                }}
                className={
                  ghostBtn
                }
              >
                <FileText className="h-4 w-4 text-blue-600" />

                Invoice
              </button>
            )}
          </div>
        </div>

        {/* =====================================================
            ACTUAL CHECK-IN / CHECKOUT
        ====================================================== */}

        {(isCheckedIn ||
          isCheckedOut) && (
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
            {isCheckedIn &&
              booking.actualCheckIn && (
                <span>
                  Checked in{" "}
                  {formatDateTime(
                    booking.actualCheckIn,
                  )}
                </span>
              )}

            {isCheckedOut &&
              booking.actualCheckOut && (
                <span>
                  Checked out{" "}
                  {formatDateTime(
                    booking.actualCheckOut,
                  )}
                </span>
              )}
          </div>
        )}
      </div>
    </article>
  );
})}
                </div>
              </TooltipProvider>

              <div className="flex flex-col gap-1 rounded-xl border border-border bg-muted/30 px-4 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:text-sm">
                <p>
                  Showing{" "}
                  <span className="font-semibold text-foreground">
                    {filteredBookings.length}
                  </span>{" "}
                  of{" "}
                  <span className="font-semibold text-foreground">
                    {bookings.length}
                  </span>{" "}
                  bookings
                </p>
                <span>Updated {new Date().toLocaleTimeString()}</span>
              </div>
            </div>
          )}

          {/* Mobile floating action button */}
          {canCreateBookings && (
            <button
              onClick={openCreateModal}
              aria-label="New booking"
              className="fixed bottom-5 right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30 transition active:scale-95 sm:hidden"
            >
              <Plus className="h-6 w-6" />
            </button>
          )}
        </>
      )}

      {editor && (
        <div className="mb-5">
          <button
            type="button"
            onClick={() => navigate({ to: "/app/bookings", search: {} })}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition hover:text-primary"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to bookings
          </button>
          {editorError && (
            <p role="alert" className="mt-4 text-sm text-red-500">
              {editorError}
            </p>
          )}
        </div>
      )}

      {/* ─── BOOKING GUESTS DETAIL MODAL ────────────────────────────────────── */}
      {isCustomerDetailModalOpen && selectedCustomerForDetail && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsCustomerDetailModalOpen(false);
              setSelectedCustomerForDetail(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Booking guest details"
            className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-card shadow-2xl sm:rounded-2xl"
          >
            <ApiErrorAlert error={actionError} />

            <div className="flex flex-shrink-0 items-center justify-between border-b border-border bg-card px-5 py-4">
              <h2 className="flex items-center gap-2 text-lg font-bold text-foreground">
                <Users className="h-5 w-5 text-primary" />
                Guest details
              </h2>
              <button
                aria-label="Close"
                onClick={() => {
                  setIsCustomerDetailModalOpen(false);
                  setSelectedCustomerForDetail(null);
                }}
                className={`${iconBtn} text-muted-foreground hover:bg-muted`}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {/* Primary customer */}
              <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4">
                <div className="mb-4 flex items-center gap-3">
                  <Avatar
                    name={selectedCustomerForDetail.name}
                    className="h-12 w-12 text-base"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-base font-bold text-foreground">
                      {selectedCustomerForDetail.name || "N/A"}
                    </p>
                    <span className="text-xs font-medium text-primary">
                      Primary guest
                    </span>
                  </div>
                </div>
                <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex items-center gap-2.5">
                    <Phone className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <dt className="text-xs text-muted-foreground">Mobile</dt>
                      <dd className="text-sm font-semibold text-foreground">
                        {selectedCustomerForDetail.mobile || "N/A"}
                      </dd>
                    </div>
                  </div>
                  {selectedCustomerForDetail.email && (
                    <div className="flex items-center gap-2.5">
                      <Mail className="h-4 w-4 text-muted-foreground" />
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground">Email</dt>
                        <dd className="truncate text-sm font-semibold text-foreground">
                          {selectedCustomerForDetail.email}
                        </dd>
                      </div>
                    </div>
                  )}
                  {selectedCustomerForDetail.gender && (
                    <div className="flex items-center gap-2.5">
                      <UserCircle className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <dt className="text-xs text-muted-foreground">Gender</dt>
                        <dd className="text-sm font-semibold text-foreground">
                          {getGenderLabel(selectedCustomerForDetail.gender)}
                        </dd>
                      </div>
                    </div>
                  )}
                  {(selectedCustomerForDetail.idProofType ||
                    selectedCustomerForDetail.idProofNumber) && (
                    <div className="flex items-center gap-2.5">
                      <FileText className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <dt className="text-xs text-muted-foreground">
                          ID proof
                        </dt>
                        <dd className="text-sm font-semibold text-foreground">
                          {selectedCustomerForDetail.idProofType || "N/A"}
                          {selectedCustomerForDetail.idProofNumber
                            ? ` • ${selectedCustomerForDetail.idProofNumber}`
                            : ""}
                        </dd>
                      </div>
                    </div>
                  )}
                  {selectedCustomerForDetail.address && (
                    <div className="flex items-start gap-2.5 sm:col-span-2">
                      <MapPin className="mt-0.5 h-4 w-4 text-muted-foreground" />
                      <div>
                        <dt className="text-xs text-muted-foreground">
                          Address
                        </dt>
                        <dd className="text-sm font-semibold text-foreground">
                          {selectedCustomerForDetail.address}
                        </dd>
                      </div>
                    </div>
                  )}
                </dl>
                {selectedCustomerForDetail.idProofImage && (
                  <div className="mt-4">
                    <p className="mb-1 text-xs text-muted-foreground">
                      ID proof image
                    </p>
                    <div className="max-w-[220px] overflow-hidden rounded-lg border border-border bg-card">
                      <img
                        src={selectedCustomerForDetail.idProofImage}
                        alt="ID Proof"
                        className="h-auto max-h-36 w-full cursor-pointer object-contain"
                        onClick={() => {
                          window.open(
                            selectedCustomerForDetail.idProofImage,
                            "_blank",
                            "noopener,noreferrer",
                          );
                        }}
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = "none";
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Additional customers */}
              {(() => {
                const currentBooking = bookings.find(
                  (b) =>
                    b._id === selectedBooking?._id ||
                    b.booking_id === selectedBooking?._id,
                );
                const additionalGuests = asArray(
                  currentBooking?.additionalCustomers,
                );
                if (additionalGuests.length === 0) {
                  return (
                    <div className="rounded-2xl border border-dashed border-border py-6 text-center text-sm text-muted-foreground">
                      <Users className="mx-auto mb-2 h-8 w-8 opacity-40" />
                      No additional guests in this booking
                    </div>
                  );
                }
                return (
                  <div className="space-y-3">
                    <h4 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                      <span className="rounded-lg bg-indigo-500/10 p-1.5">
                        <Users className="h-4 w-4 text-indigo-600" />
                      </span>
                      Additional guests ({additionalGuests.length})
                    </h4>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {additionalGuests.map((guest, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-border bg-card p-4 shadow-sm"
                        >
                          <div className="mb-3 flex items-center gap-2.5">
                            <Avatar
                              name={guest.name}
                              className="h-8 w-8 text-xs"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-foreground">
                                {guest.name || "N/A"}
                              </p>
                              <span className="text-[11px] font-medium text-indigo-600">
                                Guest #{idx + 2}
                              </span>
                            </div>
                          </div>
                          <div className="space-y-1.5 text-sm text-muted-foreground">
                            {guest.mobile && (
                              <p className="flex items-center gap-2">
                                <Phone className="h-3.5 w-3.5" />
                                {guest.mobile}
                              </p>
                            )}
                            {guest.gender && (
                              <p className="flex items-center gap-2">
                                <UserCircle className="h-3.5 w-3.5" />
                                {getGenderLabel(guest.gender)}
                              </p>
                            )}
                            {(guest.idProofType || guest.idProofNumber) && (
                              <p className="flex items-center gap-2">
                                <FileText className="h-3.5 w-3.5" />
                                {guest.idProofType || "ID"}:{" "}
                                {guest.idProofNumber || "N/A"}
                              </p>
                            )}
                          </div>
                          {guest.idProofImage && (
                            <div className="mt-3 max-w-[120px] overflow-hidden rounded-lg border border-border">
                              <img
                                src={guest.idProofImage}
                                alt={`Guest ${idx + 2} ID`}
                                className="h-auto max-h-24 w-full cursor-pointer object-contain"
                                onClick={() => {
                                  window.open(
                                    guest.idProofImage,
                                    "_blank",
                                    "noopener,noreferrer",
                                  );
                                }}
                                onError={(e) => {
                                  (e.target as HTMLImageElement).style.display =
                                    "none";
                                }}
                              />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="flex-shrink-0 border-t border-border bg-card px-5 py-3">
              <button
                onClick={() => {
                  setIsCustomerDetailModalOpen(false);
                  setSelectedCustomerForDetail(null);
                }}
                className={`${ghostBtn} w-full`}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── CREATE / EDIT / VIEW BOOKING MODAL ────────────────────────────── */}
      {isModalOpen && (
        <div
          className={
            editor
              ? "mx-auto max-w-6xl"
              : "fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4"
          }
        >
          <div
            role={editor ? undefined : "dialog"}
            aria-modal={editor ? undefined : true}
            className={
              editor
                ? "flex w-full flex-col rounded-2xl border border-border bg-background shadow-sm"
                : "flex max-h-[96vh] w-full max-w-6xl flex-col overflow-hidden rounded-t-3xl bg-background shadow-2xl sm:max-h-[92vh] sm:rounded-2xl"
            }
          >
            {/* ── Sticky header ── */}
            <div
              className={`z-20 flex-shrink-0 border-b border-border bg-card/95 px-4 py-3 backdrop-blur sm:px-6 sm:py-4 ${
                editor ? "sticky top-2 rounded-t-2xl" : "rounded-t-3xl sm:rounded-t-2xl"
              }`}
            >
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="flex min-w-0 flex-col">
                  <h2 className="text-lg font-bold tracking-tight text-foreground sm:text-xl">
                    {modalMode === "create"
                      ? "New booking"
                      : modalMode === "edit"
                        ? "Edit booking"
                        : "Booking details"}
                  </h2>
                  {modalMode !== "view" && (
                    <span className="text-xs text-muted-foreground">
                      Billing cycle:{" "}
                      {formData.bookingType === "DAILY"
                        ? `${currentPricing?.billingCutoffTime || getHotelCutoffString()} daily`
                        : "Hourly (actual duration)"}
                    </span>
                  )}
                </div>

                {modalMode !== "view" && (
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs text-blue-800">
                      <LogIn className="h-3 w-3" />
                      <span className="font-semibold">Check-in</span>
                      {currentPricing?.hotelCheckInTime ||
                        getHotelCheckInString()}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1 text-xs text-orange-800">
                      <LogOut className="h-3 w-3" />
                      <span className="font-semibold">Cutoff</span>
                      {currentPricing?.billingCutoffTime ||
                        getHotelCutoffString()}
                    </span>
                  </div>
                )}

                <button
                  onClick={() =>
                    editor
                      ? navigate({ to: "/app/bookings", search: {} })
                      : setIsModalOpen(false)
                  }
                  className={`${iconBtn} ml-auto shrink-0 text-muted-foreground hover:bg-muted hover:text-foreground`}
                  hidden={editor}
                  aria-label="Close booking modal"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {bookingModalError && (
                <div
                  className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700"
                  role="alert"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span className="break-words text-sm font-medium">
                    {bookingModalError}
                  </span>
                </div>
              )}
            </div>

            <div
              className={
                editor
                  ? "px-3 py-4 sm:px-6 sm:py-5"
                  : "flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-6"
              }
            >
              <ApiErrorAlert error={actionError} />

              {modalMode === "view" && selectedBooking ? (
                <div className="space-y-4">
                  {/* Summary header */}
                  <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <Hash className="h-4 w-4 text-primary" />
                        <span className="text-lg font-bold tracking-tight text-foreground">
                          {selectedBooking.bookingNumber}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${getStatusColor(selectedBooking.bookingStatus)}`}
                        >
                          {(() => {
                            const Icon = getStatusIcon(
                              selectedBooking.bookingStatus,
                            );
                            return <Icon className="h-3 w-3" />;
                          })()}
                          {getStatusLabel(selectedBooking.bookingStatus)}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium ${getBookingSourceBadgeColor(selectedBooking.bookingSource)}`}
                        >
                          {getBookingSourceEmoji(selectedBooking.bookingSource)}{" "}
                          {getBookingSourceLabel(selectedBooking.bookingSource)}
                        </span>
                        {isOTABooking(selectedBooking.bookingSource) &&
                          getProviderBadge(
                            selectedBooking.bookingSource,
                            selectedBooking.providerName,
                          ) && (
                            <span className="inline-flex items-center rounded border border-primary/20 bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary">
                              {getProviderBadge(
                                selectedBooking.bookingSource,
                                selectedBooking.providerName,
                              )}
                            </span>
                          )}
                      </div>
                    </div>
                    <div className="space-y-0.5 text-right text-xs text-muted-foreground">
                      {selectedBooking.externalReference && (
                        <p>
                          Ext. ref:{" "}
                          <span className="font-medium text-foreground">
                            {selectedBooking.externalReference}
                          </span>
                        </p>
                      )}
                      {selectedBooking.createdAt && (
                        <p>
                          Created{" "}
                          <span className="font-medium text-foreground">
                            {formatDateTime(selectedBooking.createdAt)}
                          </span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Sticky tabs */}
                  <div className="sticky top-0 z-10 -mx-1 rounded-xl border border-border bg-card/95 p-1 shadow-sm backdrop-blur">
                    <div className="grid grid-cols-4 gap-1">
                      {[
                        { id: "overview", label: "Overview", icon: Eye },
                        { id: "guests", label: "Guests", icon: Users },
                        { id: "billing", label: "Billing", icon: CreditCard },
                        { id: "notes", label: "Notes", icon: FileText },
                      ].map((tab) => {
                        const TabIcon = tab.icon;
                        const active = viewTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setViewTab(tab.id as typeof viewTab)}
                            className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition-all sm:text-sm ${
                              active
                                ? "bg-primary text-primary-foreground shadow-sm"
                                : "text-muted-foreground hover:bg-muted hover:text-foreground"
                            }`}
                          >
                            <TabIcon className="h-3.5 w-3.5" />
                            <span>{tab.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* ── OVERVIEW ── */}
                  {viewTab === "overview" && (
                    <div className="space-y-4">
                      <InfoCard
                        icon={Calendar}
                        title="Stay timeline"
                        tone="blue"
                        right={
                          <div className="flex items-center gap-2">
                            {selectedBooking.bookingStatus === "CHECKED_OUT" &&
                              isEarlyCheckoutBooking(selectedBooking) && (
                                <span className="text-xs font-semibold text-amber-700">
                                  Early checkout
                                </span>
                              )}
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${
                                selectedBooking.bookingType === "HOURLY"
                                  ? "border-purple-200 bg-purple-500/10 text-purple-700"
                                  : "border-blue-200 bg-blue-500/10 text-blue-700"
                              }`}
                            >
                              {selectedBooking.bookingType === "HOURLY"
                                ? "Hourly"
                                : "Daily"}
                            </span>
                          </div>
                        }
                      >
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
                            <p className="mb-2 text-xs font-semibold text-muted-foreground">
                              Planned
                            </p>
                            <div className="space-y-1.5 text-xs">
                              <div className="flex justify-between gap-3">
                                <span className="text-muted-foreground">
                                  Check-in
                                </span>
                                <span className="text-right font-medium text-foreground">
                                  {formatDateTime(selectedBooking.checkInDate)}
                                </span>
                              </div>
                              <div className="flex justify-between gap-3">
                                <span className="text-muted-foreground">
                                  Check-out
                                </span>
                                <span className="text-right font-medium text-foreground">
                                  {formatDateTime(selectedBooking.checkOutDate)}
                                </span>
                              </div>
                              <div className="flex justify-between gap-3 border-t border-border/50 pt-1.5">
                                <span className="text-muted-foreground">
                                  Duration
                                </span>
                                <span className="font-semibold text-foreground">
                                  {selectedBooking.bookingType === "HOURLY"
                                    ? (() => {
                                        const start = new Date(
                                          selectedBooking.checkInDate,
                                        );
                                        const end = new Date(
                                          selectedBooking.checkOutDate,
                                        );
                                        if (
                                          Number.isNaN(start.getTime()) ||
                                          Number.isNaN(end.getTime())
                                        )
                                          return "—";
                                        const hrs =
                                          (end.getTime() - start.getTime()) /
                                          (1000 * 60 * 60);
                                        return `${hrs.toFixed(1)} hr${hrs !== 1 ? "s" : ""}`;
                                      })()
                                    : `${getBookingBillingDays(selectedBooking)} billing day${
                                        getBookingBillingDays(selectedBooking) >
                                        1
                                          ? "s"
                                          : ""
                                      }`}
                                </span>
                              </div>
                            </div>
                          </div>

                          {["CHECKED_IN", "CHECKED_OUT"].includes(
                            selectedBooking.bookingStatus,
                          ) && (
                            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3">
                              <p className="mb-2 text-xs font-semibold text-emerald-700">
                                Actual
                              </p>
                              <div className="space-y-1.5 text-xs">
                                <div className="flex justify-between gap-3">
                                  <span className="text-muted-foreground">
                                    Check-in
                                  </span>
                                  <span className="text-right font-medium text-foreground">
                                    {selectedBooking.actualCheckIn
                                      ? formatDateTime(
                                          selectedBooking.actualCheckIn,
                                        )
                                      : "—"}
                                  </span>
                                </div>
                                <div className="flex justify-between gap-3">
                                  <span className="text-muted-foreground">
                                    Check-out
                                  </span>
                                  <span className="text-right font-medium text-foreground">
                                    {selectedBooking.actualCheckOut
                                      ? formatDateTime(
                                          selectedBooking.actualCheckOut,
                                        )
                                      : "—"}
                                  </span>
                                </div>
                                <div className="flex justify-between gap-3 border-t border-emerald-500/20 pt-1.5">
                                  <span className="text-muted-foreground">
                                    Actual duration
                                  </span>
                                  <span className="font-semibold text-emerald-700">
                                    {selectedBooking.actualCheckIn &&
                                    selectedBooking.actualCheckOut
                                      ? (() => {
                                          const start = new Date(
                                            selectedBooking.actualCheckIn,
                                          );
                                          const end = new Date(
                                            selectedBooking.actualCheckOut,
                                          );
                                          if (
                                            Number.isNaN(start.getTime()) ||
                                            Number.isNaN(end.getTime())
                                          )
                                            return "—";
                                          const totalHrs =
                                            (end.getTime() - start.getTime()) /
                                            (1000 * 60 * 60);
                                          const days = Math.floor(
                                            totalHrs / 24,
                                          );
                                          const hrs = (totalHrs % 24).toFixed(
                                            1,
                                          );
                                          return days > 0
                                            ? `${days}d ${hrs}h`
                                            : `${totalHrs.toFixed(1)} hrs`;
                                        })()
                                      : "—"}
                                  </span>
                                </div>
                              </div>
                            </div>
                          )}

                          {selectedBooking.bookingStatus === "BOOKED" && (
                            <div className="flex min-h-[110px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 p-3 text-center">
                              <p className="mb-1 text-xs font-semibold text-muted-foreground">
                                Actual
                              </p>
                              <p className="text-xs text-muted-foreground">
                                Awaiting check-in
                              </p>
                            </div>
                          )}
                        </div>

                        {selectedBooking.billing && (
                          <div className="mt-3 border-t border-border/60 pt-3">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="text-muted-foreground">
                                Billing
                              </span>
                              <span className="inline-flex items-center rounded bg-muted px-2 py-0.5 font-medium text-foreground">
                                {selectedBooking.billing.bookingType || "DAILY"}
                              </span>
                              {(selectedBooking.bookingType ||
                                selectedBooking.billing.bookingType) !==
                              "HOURLY" ? (
                                <span className="inline-flex items-center rounded bg-blue-500/10 px-2 py-0.5 font-medium text-blue-700">
                                  {getBookingBillingDays(selectedBooking)} day
                                  {getBookingBillingDays(selectedBooking) > 1
                                    ? "s"
                                    : ""}
                                </span>
                              ) : null}
                              {selectedBooking.billing.billingHours ? (
                                <span className="inline-flex items-center rounded bg-purple-500/10 px-2 py-0.5 font-medium text-purple-700">
                                  {selectedBooking.billing.billingHours} hr
                                </span>
                              ) : null}
                              {selectedBooking.billing.billingCutoffTime && (
                                <span className="inline-flex items-center rounded bg-muted px-2 py-0.5 text-muted-foreground">
                                  Cutoff {selectedBooking.billing.billingCutoffTime}
                                </span>
                              )}
                              {selectedBooking.billing.ratePerNight &&
                                selectedBooking.billing.ratePerNight > 0 && (
                                  <span className="inline-flex items-center rounded bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-700">
                                    ₹{selectedBooking.billing.ratePerNight}/night
                                  </span>
                                )}
                              {selectedBooking.billing.hourlyRate &&
                                selectedBooking.billing.hourlyRate > 0 && (
                                  <span className="inline-flex items-center rounded bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-700">
                                    ₹{selectedBooking.billing.hourlyRate}/hour
                                  </span>
                                )}
                            </div>
                          </div>
                        )}
                      </InfoCard>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <InfoCard icon={User} title="Primary guest">
                          {getCustomer(selectedBooking) ? (
                            <div className="space-y-2">
                              <button
                                onClick={() =>
                                  openCustomerDetailModal(
                                    getCustomer(selectedBooking),
                                  )
                                }
                                className="flex items-center gap-3 text-left transition-colors hover:text-primary"
                              >
                                <Avatar
                                  name={getCustomer(selectedBooking)?.name}
                                />
                                <span className="flex items-center gap-1.5 text-base font-semibold">
                                  {getCustomer(selectedBooking)?.name || "N/A"}
                                  <Info className="h-3.5 w-3.5 text-muted-foreground/60" />
                                </span>
                              </button>
                              {getCustomer(selectedBooking)?.mobile && (
                                <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                                  <Phone className="h-3.5 w-3.5" />
                                  {getCustomer(selectedBooking)?.mobile}
                                </p>
                              )}
                              {getCustomer(selectedBooking)?.email && (
                                <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                                  <Mail className="h-3.5 w-3.5" />
                                  {getCustomer(selectedBooking)?.email}
                                </p>
                              )}
                              {getCustomer(selectedBooking)?.address && (
                                <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
                                  <MapPin className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
                                  <span>
                                    {getCustomer(selectedBooking)?.address}
                                  </span>
                                </p>
                              )}
                              {getCustomer(selectedBooking)?.idProofType && (
                                <p className="text-xs text-muted-foreground">
                                  ID: {getCustomer(selectedBooking)?.idProofType}
                                  {getCustomer(selectedBooking)?.idProofNumber
                                    ? ` • ${getCustomer(selectedBooking)?.idProofNumber}`
                                    : ""}
                                </p>
                              )}
                            </div>
                          ) : (
                            <div>
                              <p className="text-base font-semibold text-foreground">
                                N/A
                              </p>
                              <p className="text-sm text-muted-foreground">
                                No customer data available
                              </p>
                            </div>
                          )}
                        </InfoCard>

                        <InfoCard icon={BedDouble} title="Room" tone="blue">
                          <div className="space-y-1.5">
                            <p className="text-base font-semibold text-foreground">
                              #{getRoom(selectedBooking)?.roomNumber || "N/A"}
                              <span className="ml-2 text-sm font-normal text-muted-foreground">
                                {getRoom(selectedBooking)?.roomType || ""}
                              </span>
                            </p>
                            <p className="text-sm text-muted-foreground">
                              Floor {getRoom(selectedBooking)?.floor ?? "—"} •
                              Capacity {getRoom(selectedBooking)?.capacity ?? "—"}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              {selectedBooking.bookingType === "HOURLY" ? (
                                <>
                                  ₹
                                  {selectedBooking.roomHourlyRate ??
                                    getRoom(selectedBooking)?.hourlyRate ??
                                    0}
                                  /hour
                                </>
                              ) : (
                                <>
                                  ₹{getRoom(selectedBooking)?.rentPerNight ?? 0}
                                  /night
                                </>
                              )}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              Guests:{" "}
                              <span className="font-medium text-foreground">
                                {selectedBooking.adults} Adult
                                {selectedBooking.adults !== 1 ? "s" : ""}
                                {selectedBooking.children > 0
                                  ? `, ${selectedBooking.children} Child${selectedBooking.children !== 1 ? "ren" : ""}`
                                  : ""}
                              </span>
                            </p>
                          </div>
                        </InfoCard>
                      </div>
                    </div>
                  )}

                  {/* ── GUESTS ── */}
                  {viewTab === "guests" && (
                    <div className="space-y-4">
                      {(() => {
                        const bookingCompany =
                          getBookingCompany(selectedBooking);
                        if (!bookingCompany) return null;
                        return (
                          <div className="rounded-2xl border border-purple-200 bg-purple-50/50 p-4 shadow-sm">
                            <div className="mb-3 flex items-center gap-2">
                              <span className="rounded-lg bg-purple-500/15 p-1.5">
                                <Building2 className="h-4 w-4 text-purple-600" />
                              </span>
                              <h4 className="text-sm font-semibold text-purple-900">
                                Corporate billing
                              </h4>
                            </div>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                              {[
                                ["Company name", bookingCompany.name || "-"],
                                ["GSTIN", bookingCompany.gstin],
                                [
                                  "Billing cycle",
                                  bookingCompany.billingCycle
                                    ? `Every ${bookingCompany.billingCycle} days`
                                    : undefined,
                                ],
                                ["Phone", bookingCompany.phone],
                                ["Email", bookingCompany.email],
                              ]
                                .filter(([, v]) => v)
                                .map(([k, v]) => (
                                  <div key={k as string}>
                                    <p className="text-[11px] font-semibold text-purple-700/80">
                                      {k}
                                    </p>
                                    <p className="break-words text-sm font-medium text-foreground">
                                      {v}
                                    </p>
                                  </div>
                                ))}
                            </div>
                          </div>
                        );
                      })()}

                      {selectedBooking.additionalCustomers &&
                      selectedBooking.additionalCustomers.length > 0 ? (
                        <InfoCard
                          icon={Users}
                          title={`Additional guests (${selectedBooking.additionalCustomers.length})`}
                          tone="indigo"
                        >
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {selectedBooking.additionalCustomers.map(
                              (guest, idx) => (
                                <div
                                  key={idx}
                                  className="flex items-start gap-3 rounded-xl border border-border/70 bg-muted/20 p-3"
                                >
                                  <Avatar
                                    name={guest.name}
                                    className="h-9 w-9 text-xs"
                                  />
                                  <div className="min-w-0">
                                    <p className="text-[11px] font-semibold text-indigo-600">
                                      Guest {idx + 2}
                                    </p>
                                    <p className="truncate text-sm font-medium text-foreground">
                                      {guest.name || "—"}
                                    </p>
                                    {guest.mobile && (
                                      <p className="text-xs text-muted-foreground">
                                        {guest.mobile}
                                      </p>
                                    )}
                                    {(guest.idProofType ||
                                      guest.idProofNumber) && (
                                      <p className="text-xs text-muted-foreground">
                                        {guest.idProofType || "ID"}
                                        {guest.idProofNumber
                                          ? ` • ${guest.idProofNumber}`
                                          : ""}
                                      </p>
                                    )}
                                  </div>
                                </div>
                              ),
                            )}
                          </div>
                        </InfoCard>
                      ) : (
                        !getBookingCompany(selectedBooking) && (
                          <div className="rounded-2xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
                            <Users className="mx-auto mb-2 h-8 w-8 opacity-40" />
                            No additional guests in this booking
                          </div>
                        )
                      )}
                    </div>
                  )}

                  {/* ── BILLING ── */}
                  {viewTab === "billing" && (
                    <div className="space-y-4">
                      <InfoCard
                        icon={IndianRupee}
                        title={
                          selectedBooking.bill
                            ? "Invoice summary"
                            : "Payment overview"
                        }
                        tone="emerald"
                        right={
                          selectedBooking.bill?.billNumber ? (
                            <span className="rounded bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
                              {selectedBooking.bill.billNumber}
                            </span>
                          ) : undefined
                        }
                      >
                        {selectedBooking.bill ? (
                          (() => {
                            const bill = selectedBooking.bill;
                            const extras = asArray(bill.extras);
                            const round2 = (value: unknown) =>
                              Math.round(
                                Math.max(0, Number(value || 0)) * 100,
                              ) / 100;
                            const formatMoney = (value: unknown) => {
                              const amount = round2(value);
                              return amount.toLocaleString("en-IN", {
                                minimumFractionDigits: Number.isInteger(amount)
                                  ? 0
                                  : 2,
                                maximumFractionDigits: 2,
                              });
                            };
                            const paymentDetails = Array.isArray(
                              bill.paymentDetails,
                            )
                              ? bill.paymentDetails
                              : [];
                            const isAdvanceEntry = (payment: {
                              mode?: string;
                              transactionId?: string;
                            }) => {
                              const mode = String(
                                payment?.mode || "",
                              ).toUpperCase();
                              const txn = String(
                                payment?.transactionId || "",
                              ).toUpperCase();
                              return (
                                mode === "ADVANCE" || txn === "PREVIOUS_ADVANCE"
                              );
                            };
                            const grossTotal = round2(
                              bill.grossTotalAmount ?? bill.grandTotal ?? 0,
                            );
                            const calculatedAdvance = round2(
                              paymentDetails.reduce(
                                (sum, payment) =>
                                  isAdvanceEntry(payment)
                                    ? sum +
                                      Math.max(0, Number(payment?.amount || 0))
                                    : sum,
                                0,
                              ),
                            );
                            const advancePaid = round2(
                              bill.advancePaidAmount ?? calculatedAdvance,
                            );
                            const calculatedSettlementPaid = round2(
                              paymentDetails.reduce(
                                (sum, payment) =>
                                  !isAdvanceEntry(payment)
                                    ? sum +
                                      Math.max(0, Number(payment?.amount || 0))
                                    : sum,
                                0,
                              ),
                            );
                            const settlementPaid = round2(
                              bill.settlementPaidAmount ??
                                calculatedSettlementPaid,
                            );
                            const totalPayable = round2(
                              bill.totalPayableAmount ??
                                Math.max(0, grossTotal - advancePaid),
                            );
                            const currentBalance = round2(
                              bill.currentBalanceAmount ??
                                bill.pendingAmount ??
                                Math.max(0, totalPayable - settlementPaid),
                            );
                            const totalPaid = round2(
                              bill.paidAmount ?? advancePaid + settlementPaid,
                            );
                            const discountAmt = round2(bill.discountAmount);
                            const showDiscount = discountAmt > 0;
                            const hasGstBreakup =
                              (bill.gstType === "CGST_SGST" ||
                                bill.gstType === "IGST") &&
                              Number(bill.gstAmount || 0) > 0;
                            const hasExtras = extras.length > 0;
                            const totalExtra = round2(
                              extras.reduce(
                                (sum, extra) =>
                                  sum +
                                  Number(extra.total ?? extra.amount ?? 0),
                                0,
                              ),
                            );
                            const billingMode =
                              bill.billingMode ||
                              bill.billingType ||
                              "INDIVIDUAL";
                            const isTieUp = billingMode === "TIE_UP";
                            const row = (
                              label: React.ReactNode,
                              value: React.ReactNode,
                              cls = "",
                            ) => (
                              <div
                                className={`flex items-center justify-between gap-3 ${cls}`}
                              >
                                <span className="text-muted-foreground">
                                  {label}
                                </span>
                                <span className="font-medium text-foreground">
                                  {value}
                                </span>
                              </div>
                            );
                            return (
                              <div>
                                {/* Summary tiles */}
                                <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
                                  {[
                                    {
                                      l: "Gross",
                                      v: grossTotal,
                                      c: "border-blue-500/20 bg-blue-500/5 text-blue-700",
                                    },
                                    {
                                      l: "Advance",
                                      v: advancePaid,
                                      c: "border-amber-500/20 bg-amber-500/5 text-amber-700",
                                    },
                                    {
                                      l: "Total payable",
                                      v: totalPayable,
                                      c: "border-indigo-500/20 bg-indigo-500/5 text-indigo-700",
                                    },
                                    {
                                      l: "Balance",
                                      v: currentBalance,
                                      c:
                                        currentBalance <= 0
                                          ? "border-emerald-500/20 bg-emerald-500/5 text-emerald-700"
                                          : "border-red-500/20 bg-red-500/5 text-red-700",
                                    },
                                  ].map((t) => (
                                    <div
                                      key={t.l}
                                      className={`rounded-xl border p-3 ${t.c}`}
                                    >
                                      <p className="text-[11px] font-medium opacity-80">
                                        {t.l}
                                      </p>
                                      <p className="text-lg font-bold">
                                        ₹{formatMoney(t.v)}
                                      </p>
                                    </div>
                                  ))}
                                </div>

                                {/* Breakdown */}
                                <div className="space-y-2 text-sm">
                                  {row(
                                    "Room charges",
                                    `₹${formatMoney(bill.roomAmount)}`,
                                  )}
                                  {Number(bill.foodAmount || 0) > 0 &&
                                    row(
                                      "Food charges",
                                      `₹${formatMoney(bill.foodAmount)}`,
                                    )}

                                  {hasExtras && (
                                    <div className="mt-1 border-t border-border/60 pt-2">
                                      <div className="flex items-center justify-between font-medium text-amber-600">
                                        <span className="flex items-center gap-1.5">
                                          <PlusCircle className="h-3.5 w-3.5" />
                                          Extra charges
                                        </span>
                                        <span>₹{formatMoney(totalExtra)}</span>
                                      </div>
                                      <div className="mt-1.5 space-y-1">
                                        {extras.map((extra, idx) => (
                                          <div
                                            key={idx}
                                            className="flex items-center justify-between pl-4 text-xs text-muted-foreground"
                                          >
                                            <span>
                                              {extra.name}
                                              {extra.quantity &&
                                              extra.quantity > 1
                                                ? ` × ${extra.quantity}`
                                                : ""}
                                              {extra.reason
                                                ? ` (${extra.reason})`
                                                : ""}
                                            </span>
                                            <span>
                                              ₹
                                              {formatMoney(
                                                extra.total ??
                                                  extra.amount ??
                                                  0,
                                              )}
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                  {showDiscount && (
                                    <div className="flex items-center justify-between text-emerald-600">
                                      <span className="flex items-center gap-1.5">
                                        Discount
                                        {bill.discountType === "PERCENTAGE" &&
                                          Number(bill.discount || 0) > 0 && (
                                            <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium">
                                              {bill.discount}%
                                            </span>
                                          )}
                                        {bill.discountType === "FIXED" && (
                                          <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium">
                                            Fixed
                                          </span>
                                        )}
                                      </span>
                                      <span className="font-medium">
                                        − ₹{formatMoney(discountAmt)}
                                      </span>
                                    </div>
                                  )}

                                  {row(
                                    "Taxable / sub total",
                                    `₹${formatMoney(bill.subTotal)}`,
                                    "mt-1 border-t border-border pt-2",
                                  )}

                                  {hasGstBreakup ? (
                                    <>
                                      {bill.gstType === "CGST_SGST" ? (
                                        <>
                                          {row(
                                            `CGST (${bill.cgstPercent ?? 0}%)`,
                                            `₹${formatMoney(bill.cgstAmount)}`,
                                          )}
                                          {row(
                                            `SGST (${bill.sgstPercent ?? 0}%)`,
                                            `₹${formatMoney(bill.sgstAmount)}`,
                                          )}
                                        </>
                                      ) : (
                                        row(
                                          `IGST (${bill.igstPercent ?? bill.gstPercent ?? 0}%)`,
                                          `₹${formatMoney(bill.igstAmount || bill.gstAmount || 0)}`,
                                        )
                                      )}
                                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                                        <span>Total GST</span>
                                        <span>₹{formatMoney(bill.gstAmount)}</span>
                                      </div>
                                    </>
                                  ) : Number(bill.gstAmount || 0) > 0 ? (
                                    row(
                                      `GST (${bill.gstPercent ?? 0}%)`,
                                      `₹${formatMoney(bill.gstAmount)}`,
                                    )
                                  ) : null}

                                  <div className="mt-2 flex items-center justify-between border-t-2 border-border pt-2.5 text-base font-bold text-foreground">
                                    <span>Gross total</span>
                                    <span>₹{formatMoney(grossTotal)}</span>
                                  </div>

                                  {advancePaid > 0 && (
                                    <div className="flex items-center justify-between font-medium text-amber-600">
                                      <span>Advance paid</span>
                                      <span className="font-semibold">
                                        − ₹{formatMoney(advancePaid)}
                                      </span>
                                    </div>
                                  )}

                                  <div className="mt-1 flex items-center justify-between border-t border-border pt-2 text-indigo-600">
                                    <div>
                                      <span className="font-bold">
                                        Total payable
                                      </span>
                                      <div className="text-[11px] text-muted-foreground">
                                        Gross total minus advance
                                      </div>
                                    </div>
                                    <span className="text-lg font-bold">
                                      ₹{formatMoney(totalPayable)}
                                    </span>
                                  </div>

                                  {settlementPaid > 0 && (
                                    <div className="flex items-center justify-between font-medium text-emerald-600">
                                      <span>Settlement paid</span>
                                      <span className="font-semibold">
                                        ₹{formatMoney(settlementPaid)}
                                      </span>
                                    </div>
                                  )}

                                  <div
                                    className={`mt-1 flex items-center justify-between border-t border-border pt-2 ${
                                      currentBalance > 0
                                        ? "text-red-600"
                                        : "text-emerald-600"
                                    }`}
                                  >
                                    <span className="font-bold">
                                      Current balance
                                    </span>
                                    <span className="text-lg font-bold">
                                      ₹{formatMoney(currentBalance)}
                                    </span>
                                  </div>
                                </div>

                                {/* Status chips */}
                                <div className="mt-4 flex flex-wrap items-center gap-2">
                                  <span
                                    className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${getPaymentStatusColor(bill.paymentStatus || "PENDING")}`}
                                  >
                                    {bill.paymentStatus || "PENDING"}
                                  </span>
                                  <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-500/10 px-2.5 py-1 text-xs font-medium text-blue-700">
                                    {billingMode.replace(/_/g, " ")}
                                  </span>
                                  {isTieUp && currentBalance > 0 && (
                                    <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-500/10 px-2.5 py-1 text-xs font-medium text-indigo-700">
                                      Settlement pending
                                    </span>
                                  )}
                                  {isTieUp && currentBalance <= 0 && (
                                    <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-700">
                                      Settlement received
                                    </span>
                                  )}
                                  {bill.paymentMode && (
                                    <span className="inline-flex items-center rounded-full border border-border bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
                                      {bill.paymentMode === "SPLIT"
                                        ? "Split payment"
                                        : bill.paymentMode}
                                    </span>
                                  )}
                                  {bill.isGstInvoice && bill.companyGstin && (
                                    <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-500/10 px-2.5 py-1 text-xs font-medium text-indigo-600">
                                      GSTIN: {bill.companyGstin}
                                    </span>
                                  )}
                                  {hasExtras && (
                                    <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-600">
                                      <PlusCircle className="mr-1 h-3 w-3" />
                                      {extras.length} extra
                                      {extras.length > 1 ? "s" : ""}
                                    </span>
                                  )}
                                </div>

                                {/* Payment breakdown */}
                                {paymentDetails.length > 0 && (
                                  <div className="mt-4 border-t border-border pt-3">
                                    <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                                      <CreditCard className="h-3.5 w-3.5" />
                                      Payment breakdown
                                    </p>
                                    <div className="space-y-1.5">
                                      {paymentDetails.map((payment, index) => {
                                        const isAdvancePayment =
                                          isAdvanceEntry(payment);
                                        const modeIcon: Record<string, string> =
                                          {
                                            CASH: "💵 ",
                                            UPI: "📱 ",
                                            CARD: "💳 ",
                                            ONLINE: "🌐 ",
                                            BANK_TRANSFER: "🏦 ",
                                            ADVANCE: "📌 ",
                                          };
                                        return (
                                          <div
                                            key={index}
                                            className={`flex items-center justify-between rounded-lg border px-3 py-2 text-sm ${
                                              isAdvancePayment
                                                ? "border-amber-200 bg-amber-50/60"
                                                : "border-border bg-muted/40"
                                            }`}
                                          >
                                            <div className="flex flex-wrap items-center gap-2">
                                              <span className="font-medium">
                                                {modeIcon[payment.mode] || ""}
                                                {payment.mode}
                                              </span>
                                              {isAdvancePayment && (
                                                <span className="rounded-full border border-amber-200 bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                                                  Advance
                                                </span>
                                              )}
                                              {payment.transactionId && (
                                                <span className="font-mono text-xs text-muted-foreground">
                                                  {payment.transactionId}
                                                </span>
                                              )}
                                              {payment.date && (
                                                <span className="text-[11px] text-muted-foreground">
                                                  {formatDateTime(payment.date)}
                                                </span>
                                              )}
                                            </div>
                                            <span
                                              className={`font-semibold ${
                                                isAdvancePayment
                                                  ? "text-amber-600"
                                                  : "text-emerald-600"
                                              }`}
                                            >
                                              ₹{formatMoney(payment.amount)}
                                            </span>
                                          </div>
                                        );
                                      })}

                                      <div className="mt-3 overflow-hidden rounded-lg border border-indigo-200 bg-indigo-50/40">
                                        {advancePaid > 0 && (
                                          <div className="flex items-center justify-between border-b border-indigo-100 px-3 py-2 text-xs">
                                            <span className="text-muted-foreground">
                                              Advance paid
                                            </span>
                                            <span className="font-semibold text-amber-600">
                                              ₹{formatMoney(advancePaid)}
                                            </span>
                                          </div>
                                        )}
                                        <div className="flex items-center justify-between border-b border-indigo-100 px-3 py-2 text-xs">
                                          <span className="text-muted-foreground">
                                            Settlement paid
                                          </span>
                                          <span className="font-semibold text-emerald-600">
                                            ₹{formatMoney(settlementPaid)}
                                          </span>
                                        </div>
                                        <div className="flex items-center justify-between bg-indigo-50 px-3 py-2.5">
                                          <div>
                                            <span className="text-sm font-bold text-foreground">
                                              Total payable
                                            </span>
                                            <div className="text-[11px] text-muted-foreground">
                                              Gross total minus advance
                                            </div>
                                          </div>
                                          <span className="text-base font-bold text-indigo-600">
                                            ₹{formatMoney(totalPayable)}
                                          </span>
                                        </div>
                                      </div>

                                      <div className="flex items-center justify-between rounded-lg bg-muted/30 px-3 py-2 text-xs">
                                        <span className="text-muted-foreground">
                                          Total received
                                        </span>
                                        <span className="font-semibold text-foreground">
                                          ₹{formatMoney(totalPaid)}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                )}

                                {bill.notes && (
                                  <div className="mt-3 border-t border-border pt-3">
                                    <p className="mb-1 text-xs font-semibold text-muted-foreground">
                                      Bill notes
                                    </p>
                                    <p className="text-xs italic text-muted-foreground">
                                      {bill.notes}
                                    </p>
                                  </div>
                                )}
                              </div>
                            );
                          })()
                        ) : (
                          <div className="flex flex-col items-center justify-center py-4 text-center">
                            <span className="inline-flex items-center rounded-lg border border-amber-200 bg-amber-500/10 px-3 py-1.5 text-sm font-medium text-amber-700">
                              Full invoice is available after check-out
                            </span>
                            <p className="mt-2 text-xs text-muted-foreground">
                              Room total: ₹
                              {toFixedNumber(selectedBooking.totalAmount || 0)}
                              {(selectedBooking.paidAmount || 0) > 0 && (
                                <>
                                  {" "}
                                  • Advance paid: ₹
                                  {toFixedNumber(
                                    selectedBooking.paidAmount || 0,
                                  )}
                                </>
                              )}
                            </p>
                          </div>
                        )}
                      </InfoCard>
                    </div>
                  )}

                  {/* ── NOTES ── */}
                  {viewTab === "notes" && (
                    <div className="space-y-4">
                      {!!selectedBooking.narrations?.length && (
                        <InfoCard icon={FileText} title="Narration" tone="indigo">
                          {selectedBooking.narrations.map((item, index) => (
                            <div
                              key={item._id || index}
                              className="flex justify-between gap-3 border-b border-border py-2 last:border-0"
                            >
                              <div>
                                <p className="text-sm font-medium">
                                  {item.title}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {item.description}
                                </p>
                              </div>
                              <span className="text-sm font-semibold">
                                {item.type === "FREE"
                                  ? "FREE"
                                  : `₹${(item.amount * item.quantity).toFixed(2)}`}
                              </span>
                            </div>
                          ))}
                        </InfoCard>
                      )}
                      {selectedBooking.remarks &&
                        (() => {
                          const advanceRegex =
                            /\[Advance via ([A-Z_]+)(?:\s*-\s*Ref:\s*([^\]]+))?\]/gi;
                          const advances: {
                            mode: string;
                            ref?: string;
                          }[] = [];
                          let match;
                          let cleanRemarks = selectedBooking.remarks;
                          while (
                            (match = advanceRegex.exec(
                              selectedBooking.remarks,
                            )) !== null
                          ) {
                            advances.push({
                              mode: match[1],
                              ref: match[2]?.trim() || undefined,
                            });
                          }
                          cleanRemarks = selectedBooking.remarks
                            .replace(/\[Advance via [^\]]+\]/gi, "")
                            .replace(/\s{2,}/g, " ")
                            .trim();
                          const modeEmoji: Record<string, string> = {
                            CASH: "💵",
                            UPI: "📱",
                            CARD: "💳",
                            ONLINE: "🌐",
                            BANK_TRANSFER: "🏦",
                            ADVANCE: "📌",
                          };
                          return (
                            <div className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-sm">
                              {advances.length > 0 && (
                                <div>
                                  <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
                                    <CreditCard className="h-4 w-4 text-muted-foreground" />
                                    Advance payments
                                  </h4>
                                  <div className="flex flex-wrap gap-2">
                                    {advances.map((adv, i) => (
                                      <span
                                        key={i}
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-700"
                                      >
                                        <span>{modeEmoji[adv.mode] || "💰"}</span>
                                        <span>{adv.mode.replace(/_/g, " ")}</span>
                                        {adv.ref && (
                                          <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-600/80">
                                            {adv.ref}
                                          </span>
                                        )}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}
                              {cleanRemarks && (
                                <div>
                                  <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
                                    <FileText className="h-4 w-4 text-muted-foreground" />
                                    Remarks
                                  </h4>
                                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                                    {cleanRemarks}
                                  </p>
                                </div>
                              )}
                              {!cleanRemarks && advances.length === 0 && (
                                <p className="text-sm text-muted-foreground">
                                  No remarks
                                </p>
                              )}
                            </div>
                          );
                        })()}

                      {!selectedBooking.remarks &&
                        !selectedBooking.narrations?.length && (
                          <div className="rounded-2xl border border-dashed border-border bg-muted/20 p-8 text-center">
                            <FileText className="mx-auto h-8 w-8 text-muted-foreground/40" />
                            <p className="mt-2 text-sm font-medium text-muted-foreground">
                              No remarks or advance notes for this booking
                            </p>
                          </div>
                        )}
                    </div>
                  )}
                </div>
              ) : (
                <form
                  onSubmit={handleSubmit}
                  noValidate
                  className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]"
                >
                  <div className="min-w-0 space-y-5">
                    {/* ───────── Guest & customer ───────── */}
                    <FormSection
                      icon={User}
                      title="Guest"
                      hint="Pick the primary guest for this booking"
                      className="relative z-[5]"
                    >
                      <div className="space-y-4">
                        <div>
                          <label className={labelCls}>Customer *</label>
                          <div className="flex gap-2">
                            <div className="relative flex-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setIsCustomerDropdownOpen(
                                    !isCustomerDropdownOpen,
                                  )
                                }
                                className={`flex h-11 w-full items-center justify-between gap-2 rounded-lg border bg-background px-3 text-left text-sm outline-none transition focus:ring-2 focus:ring-primary/20 ${
                                  formErrors.customerId
                                    ? "border-red-500 bg-red-50/40"
                                    : "border-border"
                                }`}
                              >
                                {(() => {
                                  const selected = formData.customerId
                                    ? customers.find(
                                        (c) =>
                                          (c._id || c.customer_id) ===
                                          formData.customerId,
                                      )
                                    : undefined;
                                  return selected ? (
                                    <span className="flex min-w-0 items-center gap-2.5">
                                      <Avatar
                                        name={selected.name}
                                        className="h-7 w-7 text-[11px]"
                                      />
                                      <span className="truncate font-medium text-foreground">
                                        {selected.name}
                                        <span className="ml-2 font-normal text-muted-foreground">
                                          {selected.mobile}
                                        </span>
                                      </span>
                                    </span>
                                  ) : (
                                    <span className="text-muted-foreground">
                                      Select customer
                                    </span>
                                  );
                                })()}
                                <ChevronDown className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
                              </button>

                              {isCustomerDropdownOpen && (
                                <>
                                  <div
                                    className="fixed inset-0 z-40"
                                    onClick={() =>
                                      setIsCustomerDropdownOpen(false)
                                    }
                                  />
                                  <div className="absolute left-0 right-0 z-50 mt-1 flex max-h-72 flex-col overflow-hidden rounded-xl border border-border bg-card p-2 shadow-xl">
                                    <div className="relative mb-2">
                                      <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                                      <input
                                        autoFocus
                                        type="text"
                                        placeholder="Search by name or mobile"
                                        value={customerSearch}
                                        onChange={(e) =>
                                          setCustomerSearch(e.target.value)
                                        }
                                        className={`${inputCls()} pl-8`}
                                      />
                                    </div>
                                    <div className="flex-1 space-y-0.5 overflow-y-auto">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setFormData({
                                            ...formData,
                                            customerId: "",
                                            companyId: "",
                                            bookingFor: "INDIVIDUAL",
                                          });
                                          setIsCustomerDropdownOpen(false);
                                          setCustomerSearch("");
                                        }}
                                        className="w-full rounded-md px-3 py-1.5 text-left text-sm text-red-600 transition-colors hover:bg-red-50"
                                      >
                                        Clear selection
                                      </button>

                                      {customers
                                        .filter(
                                          (c) =>
                                            c.name
                                              ?.toLowerCase()
                                              .includes(
                                                customerSearch.toLowerCase(),
                                              ) ||
                                            c.mobile?.includes(customerSearch),
                                        )
                                        .map((customer) => {
                                          const cId =
                                            customer._id || customer.customer_id;
                                          return (
                                            <button
                                              key={cId}
                                              type="button"
                                              onClick={() => {
                                                const isCorporate =
                                                  customer.customerType ===
                                                    "CORPORATE" ||
                                                  customer.customerType ===
                                                    "TIE_UP_CORPORATE";
                                                let autoCompanyId = "";
                                                if (isCorporate) {
                                                  if (
                                                    typeof customer.companyId ===
                                                    "string"
                                                  ) {
                                                    autoCompanyId =
                                                      customer.companyId;
                                                  } else if (
                                                    customer.companyId &&
                                                    typeof customer.companyId ===
                                                      "object" &&
                                                    customer.companyId._id
                                                  ) {
                                                    autoCompanyId =
                                                      customer.companyId._id;
                                                  } else if (
                                                    customer.company &&
                                                    customer.company._id
                                                  ) {
                                                    autoCompanyId =
                                                      customer.company._id;
                                                  }
                                                }
                                                const finalBookingFor:
                                                  | "INDIVIDUAL"
                                                  | "CORPORATE" =
                                                  isCorporate && autoCompanyId
                                                    ? "CORPORATE"
                                                    : "INDIVIDUAL";
                                                const finalCompanyId =
                                                  finalBookingFor ===
                                                  "CORPORATE"
                                                    ? autoCompanyId
                                                    : "";
                                                setFormData({
                                                  ...formData,
                                                  customerId: cId || "",
                                                  companyId: finalCompanyId,
                                                  bookingFor: finalBookingFor,
                                                });
                                                setIsCustomerDropdownOpen(false);
                                                setCustomerSearch("");
                                              }}
                                              className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-muted ${
                                                formData.customerId === cId
                                                  ? "bg-primary/10"
                                                  : ""
                                              }`}
                                            >
                                              <Avatar
                                                name={customer.name}
                                                className="h-8 w-8 text-xs"
                                              />
                                              <span className="min-w-0 flex-1">
                                                <span className="flex items-center gap-1.5">
                                                  <span className="truncate font-medium text-foreground">
                                                    {customer.name}
                                                  </span>
                                                  {customer.customerType ===
                                                    "TIE_UP_CORPORATE" && (
                                                    <span className="inline-flex flex-shrink-0 items-center gap-0.5 rounded-full border border-indigo-200 bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">
                                                      <Building2 className="h-2.5 w-2.5" />
                                                      Tie-up
                                                    </span>
                                                  )}
                                                  {customer.customerType ===
                                                    "CORPORATE" && (
                                                    <span className="inline-flex flex-shrink-0 items-center gap-0.5 rounded-full border border-purple-200 bg-purple-500/10 px-1.5 py-0.5 text-[10px] font-bold text-purple-700">
                                                      <Building2 className="h-2.5 w-2.5" />
                                                      Corp
                                                    </span>
                                                  )}
                                                </span>
                                                <span className="block truncate text-xs text-muted-foreground">
                                                  {customer.mobile}
                                                  {customer.email
                                                    ? ` • ${customer.email}`
                                                    : ""}
                                                </span>
                                              </span>
                                            </button>
                                          );
                                        })}
                                    </div>
                                  </div>
                                </>
                              )}
                            </div>

                            {canCreateCustomers && (
                              <TooltipProvider>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        sessionStorage.setItem(
                                          "lastActiveSidebarPath",
                                          "/app/customers",
                                        );
                                        navigate({
                                          to: "/app/customers/addcustomer",
                                        });
                                      }}
                                      aria-label="Add new customer"
                                      className="inline-flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary transition hover:bg-primary/20 active:scale-95"
                                    >
                                      <UserPlus className="h-5 w-5" />
                                    </button>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    <p>Add new customer</p>
                                  </TooltipContent>
                                </Tooltip>
                              </TooltipProvider>
                            )}
                          </div>
                          {formErrors.customerId && (
                            <p className={errCls}>{formErrors.customerId}</p>
                          )}
                        </div>

                        {formData.customerId && <div className="grid gap-3 sm:grid-cols-3">
                          <label className="grid gap-1 text-sm">Guest name *<input className={`${inputBase} border-border`} readOnly value={selectedCustomer?.name || ''} />{formErrors.primaryName && <span className={errCls}>{formErrors.primaryName}</span>}</label>
                          <label className="grid gap-1 text-sm">Guest mobile *<input className={`${inputBase} border-border`} readOnly value={selectedCustomer?.mobile || ''} />{formErrors.primaryMobile && <span className={errCls}>{formErrors.primaryMobile}</span>}</label>
                          <label className="grid gap-1 text-sm">Guest ID proof number *<input className={`${inputBase} border-border`} aria-label="Guest ID proof number" aria-invalid={Boolean(formErrors.primaryIdProof)} required value={primaryIdProof} onChange={event => setPrimaryIdProof(event.target.value)} />{formErrors.primaryIdProof && <span className={errCls}>{formErrors.primaryIdProof}</span>}</label>
                        </div>}
                        {(formErrors.primaryName || formErrors.primaryMobile) && <button type="button" className="text-sm text-primary underline" onClick={() => navigate({ to: '/app/customers/addcustomer', search: { id: formData.customerId } })}>Correct the selected customer details</button>}
                        {formData.customerId && isTieUpCustomer && (
                          <div>
                            <label className={labelCls}>Booking for *</label>
                            <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted/60 p-1">
                              <button
                                type="button"
                                onClick={() =>
                                  handleBookingForChange("INDIVIDUAL")
                                }
                                className={`flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all ${
                                  formData.bookingFor === "INDIVIDUAL"
                                    ? "bg-card text-primary shadow-sm ring-1 ring-border"
                                    : "text-muted-foreground hover:text-foreground"
                                }`}
                              >
                                <User className="h-4 w-4" />
                                Individual
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleBookingForChange("CORPORATE")
                                }
                                className={`flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all ${
                                  formData.bookingFor === "CORPORATE"
                                    ? "bg-card text-purple-700 shadow-sm ring-1 ring-purple-200"
                                    : "text-muted-foreground hover:text-foreground"
                                }`}
                              >
                                <Building2 className="h-4 w-4" />
                                Tie-up
                              </button>
                            </div>
                            {formData.bookingFor === "CORPORATE" &&
                              !formData.companyId && (
                                <p className={errCls}>
                                  This customer is not linked to any company.
                                  Link a company first.
                                </p>
                              )}
                          </div>
                        )}

                        {isTieUpCustomer &&
                          formData.bookingFor === "CORPORATE" && (
                            <div className="rounded-xl border border-purple-200 bg-purple-50/60 p-4">
                              <div className="mb-3 flex items-center gap-2">
                                <span className="rounded-lg bg-purple-500/15 p-1.5">
                                  <Building2 className="h-4 w-4 text-purple-600" />
                                </span>
                                <h4 className="text-sm font-bold text-purple-900">
                                  Corporate customer
                                </h4>
                                <span className="ml-auto rounded-full bg-purple-500/15 px-2 py-0.5 text-[11px] font-semibold text-purple-700">
                                  Auto-linked
                                </span>
                              </div>
                              {selectedCompanyInfo ? (
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                  {[
                                    ["Company", selectedCompanyInfo.name || "-"],
                                    ["GSTIN", selectedCompanyInfo.gstin],
                                    [
                                      "Billing cycle",
                                      selectedCompanyInfo.billingCycle
                                        ? `Every ${selectedCompanyInfo.billingCycle} days`
                                        : undefined,
                                    ],
                                    [
                                      "Contact person",
                                      selectedCompanyInfo.contactPerson,
                                    ],
                                    ["Phone", selectedCompanyInfo.phone],
                                  ]
                                    .filter(([, v]) => v)
                                    .map(([k, v]) => (
                                      <div key={k as string}>
                                        <p className="text-[11px] font-semibold text-purple-700/80">
                                          {k}
                                        </p>
                                        <p className="break-words text-sm font-medium text-foreground">
                                          {v}
                                        </p>
                                      </div>
                                    ))}
                                </div>
                              ) : (
                                <p className="text-xs text-purple-700/80">
                                  Company details could not be loaded. The bill
                                  will be generated against this customer's
                                  linked company.
                                </p>
                              )}
                            </div>
                          )}
                      </div>
                    </FormSection>

                    {/* ───────── Stay details ───────── */}
                    <FormSection
                      icon={CalendarClock}
                      title="Stay"
                      hint="Room, booking type and dates"
                    >
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label className={labelCls}>Booking type *</label>
                          <select
                            name="bookingType"
                            value={formData.bookingType}
                            onChange={handleInputChange}
                            className={inputCls(!!formErrors.bookingType)}
                          >
                            <option value="DAILY">Daily (per night)</option>
                            <option value="HOURLY">Hourly</option>
                          </select>
                          {formData.bookingType === "HOURLY" &&
                            selectedRoom &&
                            Number(selectedRoom.hourlyRate || 0) <= 0 && (
                              <p className={errCls}>
                                This room has no hourly rate. Set one in Room
                                Management.
                              </p>
                            )}
                        </div>

                        <div>
                          <label className={labelCls}>Room *</label>
                          <div className="flex gap-2">
                            <select
                              name="roomId"
                              value={formData.roomId}
                              onChange={handleInputChange}
                              className={`${inputCls(!!formErrors.roomId)} min-w-0 flex-1`}
                            >
                              <option value="">
                                {formData.bookingType === "HOURLY"
                                  ? "Select hourly room"
                                  : "Select room"}
                              </option>
                              {(modalMode === "edit"
                                ? rooms
                                : getAvailableRooms()
                              )
                                .filter((room) => {
                                  if (formData.bookingType === "HOURLY") {
                                    return Number(room.hourlyRate || 0) > 0;
                                  }
                                  return true;
                                })
                                .map((room) => {
                                  const rId = room._id || room.room_id;
                                  return (
                                    <option key={rId} value={rId}>
                                      #{room.roomNumber} - {room.roomType}{" "}
                                      {formData.bookingType === "HOURLY"
                                        ? `(₹${room.hourlyRate}/hour)`
                                        : `(₹${room.rentPerNight}/night)`}
                                      {room.status !== "AVAILABLE" &&
                                        ` [${room.status}]`}
                                    </option>
                                  );
                                })}
                            </select>
                            <button
                              type="button"
                              onClick={() => {
                                sessionStorage.setItem(
                                  "lastActiveSidebarPath",
                                  "/app/rooms",
                                );
                                navigate({ to: "/app/rooms/addroom" });
                              }}
                              className="inline-flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary transition hover:bg-primary/20 active:scale-95"
                              title="Add new room"
                              aria-label="Add new room"
                            >
                              <Plus className="h-5 w-5" />
                            </button>
                          </div>
                          {formData.bookingType === "HOURLY" &&
                            (modalMode === "edit"
                              ? rooms
                              : getAvailableRooms()
                            ).filter((room) => Number(room.hourlyRate || 0) > 0)
                              .length === 0 && (
                              <p className={errCls}>
                                No rooms with hourly pricing are available.
                              </p>
                            )}
                          {formErrors.roomId && (
                            <p className={errCls}>{formErrors.roomId}</p>
                          )}
                          {selectedRoom && (
                            <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                              <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
                                Floor {selectedRoom.floor}
                              </span>
                              <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
                                Sleeps {selectedRoom.capacity}
                              </span>
                              {formData.bookingType === "HOURLY" ? (
                                Number(selectedRoom.hourlyRate || 0) > 0 && (
                                  <span className="rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">
                                    ₹{selectedRoom.hourlyRate}/hour
                                  </span>
                                )
                              ) : (
                                <span className="rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">
                                  ₹{selectedRoom.rentPerNight}/night
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Check in */}
                        <div>
                          <label className={labelCls}>
                            Check-in date &amp; time{" "}
                            <span className="text-red-500">*</span>
                          </label>
                          <div className="grid grid-cols-[1.35fr_1fr] gap-2">
                            <input
                              type="date"
                              value={
                                formData.checkInDate
                                  ? formData.checkInDate.slice(0, 10)
                                  : ""
                              }
                              min={
                                modalMode === "create"
                                  ? toLocalDateTimeInput(new Date()).slice(0, 10)
                                  : undefined
                              }
                              onChange={(e) =>
                                handleCheckInInputChange("date", e.target.value)
                              }
                              className={inputCls(!!formErrors.checkInDate)}
                            />
                            <input
                              type="time"
                              step={60}
                              value={
                                formData.checkInDate
                                  ? formData.checkInDate.slice(11, 16)
                                  : ""
                              }
                              min={
                                modalMode === "create" &&
                                formData.checkInDate &&
                                formData.checkInDate.slice(0, 10) ===
                                  toLocalDateTimeInput(new Date()).slice(0, 10)
                                  ? toLocalDateTimeInput(new Date()).slice(
                                      11,
                                      16,
                                    )
                                  : undefined
                              }
                              onChange={(e) =>
                                handleCheckInInputChange("time", e.target.value)
                              }
                              className={inputCls(!!formErrors.checkInDate)}
                            />
                          </div>
                          {formErrors.checkInDate ? (
                            <p className={errCls}>{formErrors.checkInDate}</p>
                          ) : (
                            <p className="mt-1 text-xs text-muted-foreground">
                              Arrival date and time, to the minute.
                            </p>
                          )}
                        </div>

                        {/* Check out */}
                        <div
                          className={`transition-opacity ${
                            formData.checkInDate
                              ? "opacity-100"
                              : "pointer-events-none opacity-50"
                          }`}
                        >
                          <label className={labelCls}>
                            Check-out date &amp; time{" "}
                            <span className="text-red-500">*</span>
                          </label>
                          <div className="grid grid-cols-[1.35fr_1fr] gap-2">
                            <input
                              type="date"
                              value={
                                formData.checkOutDate
                                  ? formData.checkOutDate.slice(0, 10)
                                  : ""
                              }
                              min={
                                formData.checkInDate
                                  ? formData.checkInDate.slice(0, 10)
                                  : undefined
                              }
                              disabled={!formData.checkInDate}
                              onChange={(e) =>
                                handleCheckOutInputChange(
                                  "date",
                                  e.target.value,
                                )
                              }
                              className={inputCls(!!formErrors.checkOutDate)}
                            />
                            <input
                              type="time"
                              step={60}
                              value={
                                formData.checkOutDate
                                  ? formData.checkOutDate.slice(11, 16)
                                  : ""
                              }
                              min={
                                formData.checkInDate &&
                                formData.checkOutDate &&
                                formData.checkOutDate.slice(0, 10) ===
                                  formData.checkInDate.slice(0, 10)
                                  ? formData.checkInDate.slice(11, 16)
                                  : undefined
                              }
                              disabled={!formData.checkInDate}
                              onChange={(e) =>
                                handleCheckOutInputChange(
                                  "time",
                                  e.target.value,
                                )
                              }
                              className={inputCls(!!formErrors.checkOutDate)}
                            />
                          </div>
                          {formErrors.checkOutDate ? (
                            <p className={errCls}>{formErrors.checkOutDate}</p>
                          ) : (
                            <p className="mt-1 text-xs text-muted-foreground">
                              {formData.bookingType === "DAILY"
                                ? `Hotel checkout cutoff is ${getHotelCutoffString()}.`
                                : "Exact departure date and time."}
                            </p>
                          )}
                        </div>
                      </div>
                    </FormSection>

                    {/* ───────── Occupancy ───────── */}
                    <FormSection
                      icon={Users}
                      title="Guests in room"
                      hint="Adults, children and details for each additional guest"
                    >
                      {(() => {
                        const roomCapacity =
                          selectedRoom && Number(selectedRoom.capacity) > 0
                            ? Number(selectedRoom.capacity)
                            : 4;
                        const currentTotalGuests =
                          1 + additionalCustomers.length;
                        const isCapacityReached =
                          currentTotalGuests >= roomCapacity;
                        const selectedPrimaryCustomer = customers.find(
                          (c) =>
                            (c._id || c.customer_id) === formData.customerId,
                        );
                        return (
                          <div className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                              <div>
                                <label className={labelCls}>
                                  Adults (max {roomCapacity})
                                </label>
                                <input
                                  type="number"
                                  name="adults"
                                  value={formData.adults}
                                  onChange={handleInputChange}
                                  min="1"
                                  max={roomCapacity}
                                  className={inputCls(!!formErrors.adults)}
                                />
                                {formErrors.adults && (
                                  <p className={errCls}>{formErrors.adults}</p>
                                )}
                              </div>
                              <div>
                                <label className={labelCls}>Children</label>
                                <input
                                  type="number"
                                  name="children"
                                  value={formData.children}
                                  onChange={handleInputChange}
                                  min="0"
                                  className={inputCls(!!formErrors.children)}
                                />
                                {formErrors.children && (
                                  <p className={errCls}>{formErrors.children}</p>
                                )}
                              </div>
                            </div>

                            <div className="rounded-xl border border-border bg-muted/20 p-3 sm:p-4">
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
                                <div>
                                  <h4 className="text-sm font-semibold text-foreground">
                                    {currentTotalGuests} of {roomCapacity}{" "}
                                    guests
                                  </h4>
                                  <p className="text-xs text-muted-foreground">
                                    {selectedRoom
                                      ? `Room #${selectedRoom.roomNumber} sleeps up to ${roomCapacity}.`
                                      : "Select a room to see its capacity."}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  disabled={isCapacityReached}
                                  onClick={() => {
                                    if (isCapacityReached) {
                                      showToast(
                                        `Room is full (max ${roomCapacity} guests)`,
                                        "warning",
                                      );
                                      return;
                                    }
                                    const nextAdults = Math.min(
                                      roomCapacity,
                                      (Number(formData.adults) || 1) + 1,
                                    );
                                    setFormData((prev) => ({
                                      ...prev,
                                      adults: nextAdults,
                                    }));
                                    setAdditionalCustomers((prev) => [
                                      ...prev,
                                      {
                                        name: "",
                                        mobile: "",
                                        gender: "MALE",
                                        idProofType: "AADHAR",
                                        idProofNumber: "",
                                        idProofImage: "",
                                        idProofFile: null,
                                        idProofPreview: null,
                                      },
                                    ]);
                                  }}
                                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold shadow-sm transition ${
                                    isCapacityReached
                                      ? "cursor-not-allowed border border-red-500/30 bg-red-500/10 text-red-600"
                                      : "bg-primary text-primary-foreground hover:bg-primary/90 active:scale-[0.98]"
                                  }`}
                                >
                                  <UserPlus className="h-3.5 w-3.5" />
                                  {isCapacityReached
                                    ? "Room is full"
                                    : "Add guest"}
                                </button>
                              </div>

                              {/* Primary */}
                              <div className="mt-3 flex items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 p-3">
                                <Avatar
                                  name={selectedPrimaryCustomer?.name}
                                  className="h-9 w-9 text-xs"
                                />
                                <div className="min-w-0">
                                  <span className="text-[11px] font-semibold text-primary">
                                    Guest 1 · Primary
                                  </span>
                                  <p className="truncate text-sm font-semibold text-foreground">
                                    {selectedPrimaryCustomer
                                      ? selectedPrimaryCustomer.name
                                      : "No primary customer selected"}
                                  </p>
                                  <p className="text-xs text-muted-foreground">
                                    {selectedPrimaryCustomer
                                      ? selectedPrimaryCustomer.mobile
                                      : "Choose a customer above"}
                                  </p>
                                </div>
                              </div>

                              {/* Additional customers */}
                              <div className="mt-3 space-y-3">
                                {additionalCustomers.map((guest, idx) => (
                                  <div
                                    key={idx}
                                    className="relative space-y-3 rounded-xl border border-border bg-card p-3.5 shadow-sm"
                                  >
                                    <div className="flex items-center justify-between border-b border-border/50 pb-2">
                                      <span className="text-xs font-semibold text-blue-600">
                                        Guest {idx + 2}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const updated = [
                                            ...additionalCustomers,
                                          ];
                                          updated.splice(idx, 1);
                                          setAdditionalCustomers(updated);
                                          setFormData((prev) => ({
                                            ...prev,
                                            adults: Math.max(
                                              1,
                                              Number(prev.adults) - 1,
                                            ),
                                          }));
                                        }}
                                        className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium text-red-500 transition-colors hover:bg-red-50 hover:text-red-700"
                                      >
                                        <X className="h-3.5 w-3.5" />
                                        Remove
                                      </button>
                                    </div>

                                    {/* Search existing */}
                                    <div className="relative">
                                      <label className={labelCls}>
                                        Fill from an existing customer
                                        (optional)
                                      </label>
                                      <div className="relative">
                                        <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                                        <input
                                          type="text"
                                          placeholder="Search by name or mobile"
                                          value={guest._search || ""}
                                          onChange={(e) => {
                                            const updated = [
                                              ...additionalCustomers,
                                            ];
                                            updated[idx]._search =
                                              e.target.value;
                                            updated[idx]._showDropdown = true;
                                            setAdditionalCustomers(updated);
                                          }}
                                          onFocus={() => {
                                            const updated = [
                                              ...additionalCustomers,
                                            ];
                                            updated[idx]._showDropdown = true;
                                            setAdditionalCustomers(updated);
                                          }}
                                          className={`${inputCls(false, "sm")} pl-8`}
                                        />
                                      </div>

                                      {guest._showDropdown && guest._search && (
                                        <>
                                          <div
                                            className="fixed inset-0 z-40"
                                            onClick={() => {
                                              const updated = [
                                                ...additionalCustomers,
                                              ];
                                              updated[idx]._showDropdown = false;
                                              setAdditionalCustomers(updated);
                                            }}
                                          />
                                          <div className="absolute left-0 right-0 z-50 mt-1 max-h-48 overflow-y-auto rounded-xl border border-border bg-card shadow-xl">
                                            {(() => {
                                              const matches = customers
                                                .filter(
                                                  (c) =>
                                                    c.name
                                                      ?.toLowerCase()
                                                      .includes(
                                                        (
                                                          guest._search || ""
                                                        ).toLowerCase(),
                                                      ) ||
                                                    c.mobile?.includes(
                                                      guest._search || "",
                                                    ),
                                                )
                                                .slice(0, 8);
                                              if (matches.length === 0) {
                                                return (
                                                  <div className="px-3 py-3 text-center text-xs text-muted-foreground">
                                                    No customer found
                                                  </div>
                                                );
                                              }
                                              return matches.map((customer) => {
                                                const cId =
                                                  customer._id ||
                                                  customer.customer_id;
                                                const hasIdImage =
                                                  !!customer.idProofImage;
                                                return (
                                                  <button
                                                    key={cId}
                                                    type="button"
                                                    onClick={() => {
                                                      const updated = [
                                                        ...additionalCustomers,
                                                      ];
                                                      updated[idx] = {
                                                        name:
                                                          customer.name || "",
                                                        mobile:
                                                          customer.mobile || "",
                                                        gender:
                                                          customer.gender ||
                                                          "MALE",
                                                        idProofType:
                                                          customer.idProofType ||
                                                          "AADHAR",
                                                        idProofNumber:
                                                          customer.idProofNumber ||
                                                          "",
                                                        idProofImage:
                                                          customer.idProofImage ||
                                                          "",
                                                        idProofFile: null,
                                                        idProofPreview:
                                                          customer.idProofImage ||
                                                          null,
                                                        _search: "",
                                                        _showDropdown: false,
                                                      };
                                                      setAdditionalCustomers(
                                                        updated,
                                                      );
                                                    }}
                                                    className="flex w-full items-center gap-2 border-b border-border/50 px-3 py-2 text-left text-xs transition-colors last:border-0 hover:bg-muted"
                                                  >
                                                    <Avatar
                                                      name={customer.name}
                                                      className="h-7 w-7 text-[10px]"
                                                    />
                                                    <span className="min-w-0 flex-1">
                                                      <span className="block truncate font-medium text-foreground">
                                                        {customer.name}
                                                      </span>
                                                      <span className="block truncate text-[11px] text-muted-foreground">
                                                        {customer.mobile}
                                                        {customer.email
                                                          ? ` • ${customer.email}`
                                                          : ""}
                                                        {customer.idProofNumber
                                                          ? ` • ID: ${customer.idProofNumber}`
                                                          : ""}
                                                      </span>
                                                    </span>
                                                    {hasIdImage && (
                                                      <span className="flex-shrink-0 rounded border border-emerald-200 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-600">
                                                        ID doc
                                                      </span>
                                                    )}
                                                  </button>
                                                );
                                              });
                                            })()}
                                          </div>
                                        </>
                                      )}
                                    </div>

                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                                      <div>
                                        <label className={labelCls}>Name *</label>
                                        <input
                                          type="text"
                                          placeholder="Full name"
                                          value={guest.name}
                                          onChange={(e) => {
                                            const updated = [
                                              ...additionalCustomers,
                                            ];
                                            updated[idx].name = e.target.value;
                                            setAdditionalCustomers(updated);
                                          }}
                                          className={inputCls(
                                            !!formErrors[`additionalName_${idx}`],
                                            "sm",
                                          )}
                                        />
                                        {formErrors[`additionalName_${idx}`] && (
                                          <p className={errCls}>
                                            {formErrors[`additionalName_${idx}`]}
                                          </p>
                                        )}
                                      </div>

                                      <div>
                                        <label className={labelCls}>
                                          Mobile number *
                                        </label>
                                        <input
                                          type="tel"
                                          inputMode="numeric"
                                          placeholder="10-digit mobile"
                                          maxLength={10}
                                          value={guest.mobile}
                                          onChange={(e) => {
                                            const updated = [
                                              ...additionalCustomers,
                                            ];
                                            updated[idx].mobile =
                                              e.target.value
                                                .replace(/\D/g, "")
                                                .slice(0, 10);
                                            setAdditionalCustomers(updated);
                                          }}
                                          className={inputCls(
                                            !!formErrors[
                                              `additionalMobile_${idx}`
                                            ],
                                            "sm",
                                          )}
                                        />
                                        {formErrors[`additionalMobile_${idx}`] && (
                                          <p className={errCls}>
                                            {
                                              formErrors[
                                                `additionalMobile_${idx}`
                                              ]
                                            }
                                          </p>
                                        )}
                                      </div>

                                      <div>
                                        <label className={labelCls}>Gender</label>
                                        <select
                                          value={guest.gender || "MALE"}
                                          onChange={(e) => {
                                            const updated = [
                                              ...additionalCustomers,
                                            ];
                                            updated[idx].gender = e.target.value;
                                            setAdditionalCustomers(updated);
                                          }}
                                          className={inputCls(false, "sm")}
                                        >
                                          <option value="MALE">Male</option>
                                          <option value="FEMALE">Female</option>
                                          <option value="OTHER">Other</option>
                                        </select>
                                      </div>

                                      <div>
                                        <label className={labelCls}>
                                          ID proof type
                                        </label>
                                        <select
                                          value={guest.idProofType || "AADHAR"}
                                          onChange={(e) => {
                                            const updated = [
                                              ...additionalCustomers,
                                            ];
                                            updated[idx].idProofType =
                                              e.target.value;
                                            setAdditionalCustomers(updated);
                                          }}
                                          className={inputCls(false, "sm")}
                                        >
                                          <option value="AADHAR">
                                            Aadhar Card
                                          </option>
                                          <option value="NATIONAL_ID">
                                            National ID
                                          </option>
                                          <option value="PAN">PAN Card</option>
                                          <option value="PASSPORT">
                                            Passport
                                          </option>
                                          <option value="DRIVING_LICENSE">
                                            Driving License
                                          </option>
                                          <option value="VOTER_ID">
                                            Voter ID
                                          </option>
                                          <option value="OTHER">Other</option>
                                        </select>
                                      </div>

                                      <div>
                                        <label className={labelCls}>
                                          ID proof number
                                        </label>
                                        <input
                                          type="text"
                                          placeholder="ID number"
                                          value={guest.idProofNumber || ""}
                                          onChange={(e) => {
                                            const updated = [
                                              ...additionalCustomers,
                                            ];
                                            updated[idx].idProofNumber =
                                              e.target.value;
                                            setAdditionalCustomers(updated);
                                          }}
                                          className={inputCls(
                                            !!formErrors[
                                              `additionalIdProofNumber_${idx}`
                                            ],
                                            "sm",
                                          )}
                                        />
                                        {formErrors[
                                          `additionalIdProofNumber_${idx}`
                                        ] && (
                                          <p className={errCls}>
                                            {
                                              formErrors[
                                                `additionalIdProofNumber_${idx}`
                                              ]
                                            }
                                          </p>
                                        )}
                                      </div>

                                      <div>
                                        <label className={labelCls}>
                                          ID proof document
                                        </label>
                                        {guest.idProofPreview ||
                                        guest.idProofImage ? (
                                          <div className="relative inline-block">
                                            <img
                                              src={
                                                guest.idProofPreview ||
                                                guest.idProofImage ||
                                                ""
                                              }
                                              alt="ID Proof"
                                              className="h-[50px] w-auto max-w-[50px] cursor-pointer rounded-md border border-border bg-muted/30 object-contain"
                                              onClick={() => {
                                                const imageUrl =
                                                  guest.idProofPreview ||
                                                  guest.idProofImage;
                                                if (imageUrl) {
                                                  window.open(
                                                    imageUrl,
                                                    "_blank",
                                                    "noopener,noreferrer",
                                                  );
                                                }
                                              }}
                                              onError={(e) => {
                                                (
                                                  e.target as HTMLImageElement
                                                ).style.display = "none";
                                              }}
                                            />
                                            <button
                                              type="button"
                                              onClick={() => {
                                                const updated = [
                                                  ...additionalCustomers,
                                                ];
                                                updated[idx].idProofFile = null;
                                                updated[idx].idProofPreview =
                                                  null;
                                                updated[idx].idProofImage = "";
                                                setAdditionalCustomers(updated);
                                              }}
                                              className="absolute -right-1.5 -top-1.5 rounded-full bg-red-500 p-0.5 text-white shadow hover:bg-red-600"
                                              title="Remove ID document"
                                              aria-label="Remove ID document"
                                            >
                                              <X className="h-3 w-3" />
                                            </button>
                                            <p className="mt-1 text-[11px] font-medium text-emerald-600">
                                              Document attached
                                            </p>
                                          </div>
                                        ) : (
                                          <input
                                            type="file"
                                            accept="image/*"
                                            onChange={(e) => {
                                              const file = e.target.files?.[0];
                                              if (file) {
                                                const updated = [
                                                  ...additionalCustomers,
                                                ];
                                                updated[idx].idProofFile = file;
                                                updated[idx].idProofPreview =
                                                  URL.createObjectURL(file);
                                                updated[idx].idProofImage = "";
                                                setAdditionalCustomers(updated);
                                              }
                                            }}
                                            className="w-full text-[11px] text-muted-foreground file:mr-2 file:rounded-md file:border-0 file:bg-primary/10 file:px-2.5 file:py-1.5 file:text-xs file:font-medium file:text-primary hover:file:bg-primary/20"
                                          />
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </FormSection>

                    {/* ───────── Payment ───────── */}
                    <FormSection
                      icon={CreditCard}
                      title="Advance payment"
                      hint="Total is calculated from the stay and cannot be edited"
                    >
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label className={labelCls}>Total amount (₹)</label>
                          <input
                            type="number"
                            name="totalAmount"
                            value={currentPricing ? currentPricing.roomAmount : ""}
                            readOnly
                            className={`${inputCls()} cursor-not-allowed bg-muted/50`}
                          />
                          {formData.bookingType === "HOURLY" &&
                            selectedRoom &&
                            Number(selectedRoom.hourlyRate || 0) > 0 && (
                              <p className="mt-1 text-xs text-muted-foreground">
                                ₹{selectedRoom.hourlyRate}/hour × duration
                              </p>
                            )}
                          {formData.bookingType === "DAILY" && selectedRoom && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              ₹{selectedRoom.rentPerNight}/day ×{" "}
                              {currentPricing?.billingDays ?? "—"} billing days
                            </p>
                          )}
                        </div>
                        <div>
                          <label className={labelCls}>Paid amount (₹)</label>
                          <input
                            type="number"
                            name="paidAmount"
                            value={formData.paidAmount}
                            onChange={handleInputChange}
                            className={inputCls(!!formErrors.paidAmount)}
                          />
                          {formErrors.paidAmount && (
                            <p className={errCls}>{formErrors.paidAmount}</p>
                          )}
                        </div>

                        {Number(formData.paidAmount) > 0 && (
                          <div className="grid grid-cols-1 gap-4 rounded-xl border border-border bg-muted/30 p-4 sm:col-span-2 sm:grid-cols-2">
                            <div>
                              <label className={labelCls}>Payment mode</label>
                              <select
                                value={tempPaymentMode}
                                onChange={(e) => {
                                  setTempPaymentMode(
                                    e.target.value as typeof tempPaymentMode,
                                  );
                                  if (formErrors.paidAmount)
                                    setFormErrors({
                                      ...formErrors,
                                      paidAmount: "",
                                    });
                                }}
                                className={inputCls()}
                              >
                                <option value="CASH">💵 Cash</option>
                                <option value="UPI">📱 UPI</option>
                                <option value="CARD">💳 Card</option>
                              </select>
                            </div>
                            {tempPaymentMode !== "CASH" && (
                              <div>
                                <label className={labelCls}>
                                  Transaction ID / UTR
                                </label>
                                <input
                                  type="text"
                                  value={tempTransactionId}
                                  onChange={(e) => {
                                    setTempTransactionId(e.target.value);
                                    if (formErrors.paidAmount)
                                      setFormErrors({
                                        ...formErrors,
                                        paidAmount: "",
                                      });
                                  }}
                                  className={inputCls(!!formErrors.paidAmount)}
                                  placeholder="Enter reference number"
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </FormSection>

                    {/* ───────── Narration ───────── */}
                    <FormSection
                      icon={FileText}
                      title="Narration"
                      hint="Chargeable services appear in bill extras. Complimentary services don't affect the bill. Paid and completed stays can't change narration."
                    >
                      <div className="space-y-3">
                        {formData.narrations.map((item, index) => {
                          const update = (change: Partial<Narration>) =>
                            setFormData((prev) => ({
                              ...prev,
                              narrations: prev.narrations.map((row, i) =>
                                i === index ? { ...row, ...change } : row,
                              ),
                            }));
                          return (
                            <div
                              key={item._id || index}
                              className="grid gap-3 rounded-xl border border-border bg-muted/20 p-3 sm:grid-cols-2"
                            >
                              <label className="text-xs font-medium text-muted-foreground">
                                Title
                                <input
                                  required
                                  maxLength={200}
                                  value={item.title}
                                  onChange={(e) =>
                                    update({ title: e.target.value })
                                  }
                                  className={`${inputCls()} mt-1.5`}
                                />
                              </label>
                              <label className="text-xs font-medium text-muted-foreground">
                                Type
                                <select
                                  value={item.type}
                                  onChange={(e) =>
                                    update({
                                      type: e.target.value as Narration["type"],
                                      amount: 0,
                                    })
                                  }
                                  className={`${inputCls()} mt-1.5`}
                                >
                                  <option value="FREE">
                                    Free / complimentary
                                  </option>
                                  <option value="CHARGEABLE">Chargeable</option>
                                </select>
                              </label>
                              <label className="text-xs font-medium text-muted-foreground">
                                Description
                                <input
                                  maxLength={2000}
                                  value={item.description}
                                  onChange={(e) =>
                                    update({ description: e.target.value })
                                  }
                                  className={`${inputCls()} mt-1.5`}
                                />
                              </label>
                              <label className="text-xs font-medium text-muted-foreground">
                                Quantity
                                <input
                                  required
                                  type="number"
                                  min={1}
                                  max={10000}
                                  step={1}
                                  value={item.quantity}
                                  onChange={(e) =>
                                    update({ quantity: Number(e.target.value) })
                                  }
                                  className={`${inputCls()} mt-1.5`}
                                />
                              </label>
                              {item.type === "CHARGEABLE" && (
                                <label className="text-xs font-medium text-muted-foreground">
                                  Price (₹)
                                  <input
                                    required
                                    type="number"
                                    min="0.01"
                                    max={10000000}
                                    step="0.01"
                                    value={item.amount}
                                    onChange={(e) =>
                                      update({ amount: Number(e.target.value) })
                                    }
                                    className={`${inputCls()} mt-1.5`}
                                  />
                                </label>
                              )}
                              <div className="flex items-center justify-between text-sm sm:col-span-2">
                                <span className="font-semibold text-foreground">
                                  {item.type === "FREE"
                                    ? "FREE"
                                    : `₹${(item.amount * item.quantity).toFixed(2)}`}
                                </span>
                                <button
                                  type="button"
                                  className="rounded-md px-2 py-1 text-xs font-medium text-red-500 transition hover:bg-red-50"
                                  onClick={() =>
                                    setFormData((prev) => ({
                                      ...prev,
                                      narrations: prev.narrations.filter(
                                        (_, i) => i !== index,
                                      ),
                                    }))
                                  }
                                >
                                  Remove
                                </button>
                              </div>
                            </div>
                          );
                        })}
                        {formErrors.narrations && (
                          <p className={errCls}>{formErrors.narrations}</p>
                        )}
                        <button
                          type="button"
                          className={`${ghostBtn} w-full border-dashed text-primary`}
                          disabled={formData.narrations.length >= 50}
                          onClick={() =>
                            setFormData((prev) => ({
                              ...prev,
                              narrations: [
                                ...prev.narrations,
                                {
                                  title: "",
                                  description: "",
                                  type: "FREE",
                                  amount: 0,
                                  quantity: 1,
                                },
                              ],
                            }))
                          }
                        >
                          <Plus className="h-4 w-4" />
                          Add narration
                        </button>
                      </div>
                    </FormSection>

                    <FormSection icon={Info} title="Police report / travel details">
                      <div className="grid gap-4 sm:grid-cols-2">
                        {[["arrivingFrom", "Coming from"], ["destination", "Going to"], ["purpose", "Visit purpose"], ["transport", "Transport"]].map(([field, label]) => (
                          <label key={field} className="grid gap-2 text-sm">
                            {label} *
                            <input required aria-label={label} aria-invalid={Boolean(formErrors[`travelDetails.${field}`])} aria-describedby={formErrors[`travelDetails.${field}`] ? `travel-error-${field}` : undefined} maxLength={200} className={`${inputBase} border-border`} value={formData.travelDetails[field] || ""}
                              onChange={event => setFormData(prev => ({ ...prev, travelDetails: { ...prev.travelDetails, [field]: event.target.value } }))} />
                            {formErrors[`travelDetails.${field}`] && <span id={`travel-error-${field}`} className={errCls}>{formErrors[`travelDetails.${field}`]}</span>}
                          </label>
                        ))}
                      </div>
                      <p className="text-xs text-muted-foreground">Guest identification from the selected customer and additional guests is included automatically in the police report.</p>
                    </FormSection>
                    {/* ───────── Remarks ───────── */}
                    <FormSection icon={Info} title="Remarks">
                      <textarea
                        name="remarks"
                        value={formData.remarks}
                        onChange={handleInputChange}
                        rows={3}
                        className={`${inputBase} border-border py-2`}
                        placeholder="Special requests or remarks"
                      />
                    </FormSection>
                  </div>

                  {/* ───────── Sticky summary sidebar ───────── */}
                  <aside
                    aria-live="polite"
                    className={`h-fit space-y-4 lg:sticky lg:self-start ${
                      editor ? "lg:top-28" : "lg:top-0"
                    }`}
                  >
                    <div className="overflow-hidden rounded-2xl border border-primary/25 bg-card shadow-sm">
                      <div className="flex items-center justify-between gap-2 bg-primary/10 px-4 py-3">
                        <h3 className="text-sm font-bold text-foreground">
                          Stay summary
                        </h3>
                        <span className="text-[11px] text-muted-foreground">
                          Times in IST
                        </span>
                      </div>
                      <div className="space-y-4 p-4">
                        <div className="flex items-center gap-2 rounded-lg bg-muted/40 px-3 py-2 text-xs font-medium text-foreground">
                          <span className="truncate">
                            {formData.checkInDate
                              ? formData.checkInDate.replace("T", " ")
                              : "—"}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                          <span className="truncate">
                            {formData.checkOutDate
                              ? formData.checkOutDate.replace("T", " ")
                              : "—"}
                          </span>
                        </div>

                        {currentPricing ? (
                          <>
                            <div>
                              <p className="text-xs text-muted-foreground">
                                Room total
                              </p>
                              <p className="text-3xl font-bold tracking-tight text-foreground">
                                ₹{currentPricing.roomAmount.toLocaleString("en-IN")}
                              </p>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                {formData.bookingType === "DAILY"
                                  ? `${currentPricing.billingDays} billing day${currentPricing.billingDays === 1 ? "" : "s"}`
                                  : `${currentPricing.billingHours} hours`}{" "}
                                × ₹
                                {(formData.bookingType === "DAILY"
                                  ? currentPricing.ratePerNight
                                  : currentPricing.hourlyRate
                                ).toLocaleString("en-IN")}{" "}
                                / {formData.bookingType === "DAILY" ? "day" : "hour"}
                              </p>
                            </div>

                            <dl className="space-y-2 border-t border-border pt-3 text-sm">
                              <div className="flex justify-between">
                                <dt className="text-muted-foreground">
                                  Room + narration
                                </dt>
                                <dd className="font-semibold">
                                  ₹
                                  {currentPricing.totalAmount.toLocaleString(
                                    "en-IN",
                                  )}
                                </dd>
                              </div>
                              <div className="flex justify-between">
                                <dt className="text-muted-foreground">
                                  Advance
                                </dt>
                                <dd className="font-semibold text-emerald-600">
                                  ₹
                                  {Number(
                                    formData.paidAmount || 0,
                                  ).toLocaleString("en-IN")}
                                </dd>
                              </div>
                              <div className="flex justify-between border-t border-border pt-2">
                                <dt className="font-medium text-foreground">
                                  Pending
                                </dt>
                                <dd className="font-bold text-foreground">
                                  ₹
                                  {Math.max(
                                    0,
                                    currentPricing.totalAmount -
                                      Number(formData.paidAmount || 0),
                                  ).toLocaleString("en-IN")}
                                </dd>
                              </div>
                            </dl>

                            {currentPricing.nextBillingCutoff && (
                              <div className="space-y-1 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
                                <p className="font-semibold">
                                  Next billing cutoff:{" "}
                                  {new Date(
                                    currentPricing.nextBillingCutoff,
                                  ).toLocaleString("en-IN", {
                                    timeZone: "Asia/Kolkata",
                                    dateStyle: "medium",
                                    timeStyle: "short",
                                  })}
                                </p>
                                <p>
                                  {currentPricing.billingDays === 1
                                    ? `Checkout is before the ${currentPricing.billingCutoffTime} billing cutoff on the next day, so this stay is billed as 1 day. No additional day charged.`
                                    : `Checkout reaches or crosses the ${currentPricing.billingCutoffTime} billing cutoff. An additional billing day applies at each cutoff reached.`}
                                </p>
                              </div>
                            )}
                            <p className="text-xs text-muted-foreground">
                              Other charges, discounts and tax are settled on
                              the bill.
                            </p>
                          </>
                        ) : (
                          <p className="rounded-lg bg-muted/40 px-3 py-4 text-center text-sm text-muted-foreground">
                            {pricingError ||
                              (formData.roomId
                                ? "Calculating stay…"
                                : "Select a room and valid dates to see billing.")}
                          </p>
                        )}
                      </div>
                    </div>
                  </aside>
                </form>
              )}
            </div>

            {/* ── Sticky footer: create / edit ── */}
            {(modalMode === "create" || modalMode === "edit") && (
              <div
                className={`z-20 flex-shrink-0 border-t border-border bg-card/95 px-4 py-3 backdrop-blur sm:px-6 ${
                  editor
                    ? "sticky bottom-0 rounded-b-2xl"
                    : "rounded-b-none sm:rounded-b-2xl"
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="flex items-baseline justify-between gap-3 sm:flex-1 sm:justify-start">
                    <span className="text-xs text-muted-foreground">
                      Room total
                    </span>
                    <span className="text-lg font-bold text-foreground">
                      {currentPricing
                        ? `₹${currentPricing.roomAmount.toLocaleString("en-IN")}`
                        : "—"}
                    </span>
                  </div>
                  <div className="flex gap-2 sm:w-auto">
                    <button
                      onClick={() =>
                        editor
                          ? navigate({ to: "/app/bookings", search: {} })
                          : setIsModalOpen(false)
                      }
                      disabled={isCreatingBooking}
                      className={`${ghostBtn} flex-1 sm:flex-none sm:px-6`}
                    >
                      Cancel
                    </button>
                    <button
                      onClick={saveBooking}
                      disabled={
                        isCreatingBooking || isActionPending("saveBooking")
                      }
                      className={`${primaryBtn} flex-[2] sm:flex-none sm:px-8`}
                    >
                      {isCreatingBooking ? (
                        <>
                          <RefreshCw className="h-4 w-4 animate-spin" />
                          {modalMode === "edit" ? "Updating…" : "Creating…"}
                        </>
                      ) : modalMode === "edit" ? (
                        "Update booking"
                      ) : (
                        "Create booking"
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ── Footer: view ── */}
            {modalMode === "view" && (
              <div className="z-20 flex flex-shrink-0 flex-col-reverse gap-2 rounded-b-none border-t border-border bg-card/95 px-4 py-3 backdrop-blur sm:flex-row sm:items-center sm:justify-end sm:rounded-b-2xl sm:px-6">
                {selectedBooking && <button type="button" className={`${ghostBtn} w-full sm:w-auto`} onClick={() => {
                  let hotel: Record<string, unknown> = {};
                  try { hotel = JSON.parse(localStorage.getItem('hotel-data') || '{}'); } catch { /* Profile fallbacks below. */ }
                  printBookingRegistration(selectedBooking as unknown as Record<string, unknown>, getCustomer(selectedBooking) as unknown as Record<string, unknown>, getRoom(selectedBooking) as unknown as Record<string, unknown>, {
                    ...hotel, hotelName: hotel.hotelName || localStorage.getItem('hotel-name') || 'Hotel', logo: hotel.logo || localStorage.getItem('hotel-logo') || '',
                  });
                }}>Print booking</button>}
                {selectedBooking?.bookingStatus === "CHECKED_IN" && (
                  <button
                    type="button"
                    onClick={() => openCheckOutPage(selectedBooking)}
                    className={`${primaryBtn} w-full sm:w-auto`}
                  >
                    <LogOut className="h-4 w-4" />
                    {isEarlyCheckoutBooking(selectedBooking)
                      ? "Early check-out"
                      : "Check out"}
                  </button>
                )}
                <button
                  onClick={() =>
                    editor
                      ? navigate({ to: "/app/bookings", search: {} })
                      : setIsModalOpen(false)
                  }
                  className={`${ghostBtn} w-full sm:w-auto sm:px-6`}
                >
                  Close
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── CANCEL BOOKING CONFIRMATION MODAL ───────────────────────────── */}
      {isCancelModalOpen && selectedBooking && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsCancelModalOpen(false);
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="Cancel booking"
            className="w-full max-w-md overflow-hidden rounded-t-3xl bg-card shadow-2xl sm:rounded-2xl"
          >
            <ApiErrorAlert error={actionError} />

            <div className="p-6">
              <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-100">
                <AlertTriangle className="h-6 w-6 text-red-600" />
              </span>
              <h3 className="mb-2 text-center text-lg font-bold text-foreground">
                Cancel this booking?
              </h3>
              <p className="mb-6 text-center text-sm text-muted-foreground">
                Booking{" "}
                <span className="font-semibold text-foreground">
                  {selectedBooking.bookingNumber}
                </span>{" "}
                will be cancelled. This can't be undone.
              </p>
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <button
                  onClick={() => setIsCancelModalOpen(false)}
                  className={`${ghostBtn} flex-1`}
                >
                  Keep booking
                </button>
                <button
                  onClick={() => handleCancelBooking(selectedBooking)}
                  disabled={
                    isProcessing || isActionPending("handleCancelBooking")
                  }
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 active:scale-[0.98] disabled:opacity-50"
                >
                  {isProcessing ? "Cancelling…" : "Cancel booking"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {isActionPending("handleCheckIn") && <Loader message="Processing check-in..." detail="Please wait while booking and room status are updated." />}
      {checkoutBooking && (
        <CheckoutConfirmation
          booking={checkoutBooking}
          roomId={typeof checkoutBooking.roomId === "string" ? checkoutBooking.roomId : getRoom(checkoutBooking)?._id || getRoom(checkoutBooking)?.room_id || ""}
          onCancel={() => setCheckoutBooking(null)}
          onContinue={async (checkoutAt) => {
            const bookingId = checkoutBooking._id || checkoutBooking.booking_id;
            await navigate({
              to: "/app/bookings/checkout",
              search: { bookingId, checkoutAt },
            });
            setCheckoutBooking(null);
            setIsModalOpen(false);
          }}
        />
      )}
      <InvoiceModel
        open={isBillModalOpen}
        onClose={() => {
          setIsBillModalOpen(false);
          setSelectedBooking(null);
        }}
        booking={selectedBooking}
        customer={selectedBooking ? getCustomer(selectedBooking) : null}
        room={selectedBooking ? getRoom(selectedBooking) : null}
        formatDateTime={formatDateTime}
      />
    </div>
  );
}