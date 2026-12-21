import Loader from "@/components/Loader";
import { validCheckoutIso } from "@/lib/checkout-time";
import {
  computeHourlyBillingHours,
  isEarlyDeparture,
} from "@/lib/stay-billing";
import { ApiErrorAlert } from "@/components/ApiErrorAlert";
import { ExtraChargesModal } from "@/components/bookings/ExtraChargesModal";
import { FoodGstModal } from "@/components/bookings/FoodGstModal";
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
import type { ExtraCharge, KitchenOrder } from "@/types/checkout";
// src/routes/app/bookings/checkout.tsx

import InvoiceModel from "@/components/InvoiceModel";
import {
  bill_create_update,
  booking_check_out,
  booking_list,
  server_post_json,
  verify_gstin,
} from "@/services/Serviceconnection";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Building2,
  Calendar,
  CreditCard as CardIcon,
  Check,
  Clock,
  CreditCard,
  DoorOpen,
  FileText,
  Hotel,
  Landmark,
  LogOut,
  MapPin,
  PiggyBank,
  Plus,
  PlusCircle,
  QrCode,
  Receipt,
  RefreshCw,
  Smartphone,
  User,
  Utensils,
  Wallet,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

export const Route = createFileRoute("/app/bookings/checkout")({
  component: RouteComponent,
  beforeLoad: ({ search }) => {
    if (search.bookingId && !search.checkoutAt) throw redirect({ to: "/app/bookings/checkout", search: { bookingId: search.bookingId, checkoutAt: new Date().toISOString() }, replace: true });
  },
  validateSearch: (
    search: Record<string, unknown>,
  ): { bookingId?: string; checkoutAt?: string } => {
    return {
      bookingId:
        typeof search.bookingId === "string" ? search.bookingId : undefined,
      checkoutAt:
        typeof search.checkoutAt === "string" ? search.checkoutAt : undefined,
    };
  },
});

// ─── Types ──────────────────────────────────────────────────────────────────

type BillingMode = "INDIVIDUAL" | "CORPORATE" | "TIE_UP" | "URP";
type SettlementStatus = "NOT_APPLICABLE" | "PENDING" | "PARTIAL" | "RECEIVED";

interface Bill {
  bill_id?: string;
  bookingType?: "DAILY" | "HOURLY";
  checkInDate?: string;
  checkOutDate?: string;
  actualCheckIn?: string | null;
  actualCheckOut?: string | null;
  billingCutoffTime?: string;
  checkoutType?: "EARLY" | "NORMAL";
  isEarlyCheckout?: boolean;
  refundDue?: number;

  roomRatePerDay?: number;
  roomRatePerHour?: number;
  hourlyRate?: number;
  _id: string;
  billNumber: string;
  bookingId: string;

  roomAmount: number;
  foodAmount: number;
  extraAmount: number;
  extras: ExtraCharge[];

  stayType?: "DAILY" | "HOURLY";
  billingType?: "INDIVIDUAL" | "CORPORATE" | "TIE_UP" | "HOURLY";
  billingDays?: number;
  billingHours?: number;
  rentPerNight?: number;

  discount: number;
  discountType?: "PERCENTAGE" | "FIXED";
  discountAmount?: number;

  gstPercent: number;
  gstAmount: number;
  gstType?: "NONE" | "CGST_SGST" | "IGST";
  cgstPercent?: number;
  cgstAmount?: number;
  sgstPercent?: number;
  sgstAmount?: number;
  igstPercent?: number;
  igstAmount?: number;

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

  billingMode?: BillingMode;
  companyBillingCycle?: number | null;
  billingDueDate?: string | null;
  settlementStatus?: SettlementStatus;

  notes?: string;
  createdAt: string;
}

interface CompanyInfo {
  _id?: string;
  companyId?: string;
  name?: string;
  companyName?: string;
  gstNumber?: string;
  gstin?: string;
  legalName?: string;
  tradeName?: string;
  state?: string;
  stateCode?: string;
  address?: string;
  registeredAddress?: string;
  billingCycle?: number;
  gstVerificationStatus?: "NOT_PROVIDED" | "VERIFIED" | "FAILED";
}

interface HotelInfo {
  _id?: string;
  hotel_id?: string;
  hotelName?: string;
  hotelCode?: string;
  ownerName?: string;
  mobile?: string;
  email?: string;
  address?: string;
  city?: string;
  state?: string;
  stateCode?: string;
  country?: string;
  gstNumber?: string;
}

interface Customer {
  _id: string;
  customer?: string;
  customer_id?: string;
  name: string;
  mobile: string;
  email?: string;
  address?: string;
  gender?: string;
  idProofType?: string;
  idProofNumber?: string;
  idProofImage?: string;
  state?: string;
  stateCode?: string;
  gstNumber?: string;
  companyLegalName?: string;
  companyTradeName?: string;
  gstVerificationStatus?: "NOT_PROVIDED" | "VERIFIED" | "FAILED";
  customerType?: "INDIVIDUAL" | "CORPORATE" | "TIE_UP_CORPORATE";
  companyId?: string | { _id: string };
}

interface Room {
  rent?: number;
  hourlyRate?: number;
  _id: string;
  room_id?: string;
  roomNumber: string;
  roomType: string;
  floor: number;
  capacity: number;
  rentPerNight: number;
  status: "AVAILABLE" | "OCCUPIED" | "MAINTENANCE" | "RESERVED";
}

interface Booking {
  checkIn?: string;
  hotel?: HotelInfo;
  _id: string;
  booking_id?: string;
  bookingNumber?: string;
  bookingStatus: "BOOKED" | "CHECKED_IN" | "CHECKED_OUT" | "CANCELLED";
  bookingType?: "DAILY" | "HOURLY";
  billingType?: "DAILY" | "HOURLY";
  customerId?: Customer | string;
  customer?: Customer;
  roomId?: Room | string;
  room?: Room;
  companyId?: CompanyInfo | string | null;
  company?: CompanyInfo | null;
  checkInDate: string;
  checkOutDate: string;
  actualCheckIn?: string | null;
  actualCheckOut?: string | null;
  totalAmount: number;
  paidAmount: number;
  totalFoodAmount?: number;
  kitchenOrders?: KitchenOrder[];
  bill?: Bill | null;
  createdAt: string;
  billingCutoffTime?: string;

  billing?: {
    bookingType?: "DAILY" | "HOURLY";
    billingDays?: number;
    billingHours?: number;
    billingCutoffTime?: string;
    ratePerNight?: number;
    hourlyRate?: number;
  };
}

interface ToastState {
  show: boolean;
  message: string;
  type: "success" | "error" | "warning";
}

// ─── GST State Code → Name Mapping ───────────────────────────────────────
const GST_STATE_CODE_MAP: Record<string, string> = {
  "01": "Jammu & Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "26": "Dadra and Nagar Haveli and Daman and Diu",
  "27": "Maharashtra",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman and Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh",
  "38": "Ladakh",
  "97": "Other Territory",
};

// ─── Toast Component ──────────────────────────────────────────────────────

function ToastNotification({
  toast,
  setToast,
}: {
  toast: ToastState;
  setToast: (toast: ToastState) => void;
}) {
  if (!toast.show) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed top-4 right-4 z-50 p-4 rounded-2xl shadow-xl flex items-center gap-3 min-w-[280px] max-w-[90vw] sm:max-w-[480px] backdrop-blur-md transition-all ${
        toast.type === "success"
          ? "bg-green-50/95 border border-green-200 text-green-900"
          : toast.type === "warning"
            ? "bg-amber-50/95 border border-amber-200 text-amber-900"
            : "bg-red-50/95 border border-red-200 text-red-900"
      }`}
    >
      <div
        className={`p-1.5 rounded-xl shrink-0 ${
          toast.type === "success"
            ? "bg-green-100"
            : toast.type === "warning"
              ? "bg-amber-100"
              : "bg-red-100"
        }`}
      >
        {toast.type === "success" ? (
          <Check className="w-4 h-4 text-green-600" />
        ) : toast.type === "warning" ? (
          <AlertTriangle className="w-4 h-4 text-amber-600" />
        ) : (
          <AlertCircle className="w-4 h-4 text-red-600" />
        )}
      </div>
      <span className="text-xs sm:text-sm font-medium flex-1 leading-snug">
        {toast.message}
      </span>
      <button
        type="button"
        aria-label="Close notification"
        onClick={() => setToast({ show: false, message: "", type: "success" })}
        className="p-1 hover:bg-black/5 rounded-lg shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <X className="w-4 h-4 text-gray-500 hover:text-gray-700" />
      </button>
    </div>
  );
}

// ─── Payment Mode Icon ────────────────────────────────────────────────────

function getPaymentModeIcon(mode: string) {
  switch (mode) {
    case "CASH":
      return <Banknote className="w-4 h-4" />;
    case "UPI":
      return <QrCode className="w-4 h-4" />;
    case "CARD":
      return <CardIcon className="w-4 h-4" />;
    case "ONLINE":
      return <Smartphone className="w-4 h-4" />;
    case "BANK_TRANSFER":
      return <Landmark className="w-4 h-4" />;
    case "ADVANCE":
      return <Wallet className="w-4 h-4" />;
    default:
      return <PiggyBank className="w-4 h-4" />;
  }
}

function getPaymentModeColor(mode: string) {
  switch (mode) {
    case "CASH":
      return "bg-emerald-100 text-emerald-700 border-emerald-200";
    case "UPI":
      return "bg-blue-100 text-blue-700 border-blue-200";
    case "CARD":
      return "bg-purple-100 text-purple-700 border-purple-200";
    case "ONLINE":
      return "bg-cyan-100 text-cyan-700 border-cyan-200";
    case "BANK_TRANSFER":
      return "bg-indigo-100 text-indigo-700 border-indigo-200";
    case "ADVANCE":
      return "bg-amber-100 text-amber-700 border-amber-200";
    default:
      return "bg-gray-100 text-gray-700 border-gray-200";
  }
}

// ─── Extra Charges Modal ──────────────────────────────────────────────────

// ─── Food & GST Details Modal ─────────────────────────────────────────────

// ─── Main Component ──────────────────────────────────────────────────────

function RouteComponent() {
  const { bookingId, checkoutAt } = Route.useSearch();
  return <CheckoutPage key={`${bookingId || ""}:${checkoutAt || ""}`} />;
}

function CheckoutPage() {
  const scheduleTimeout = useSafeTimeout();
  const showToast = useCallback(
    (message: string, type: "success" | "error" | "warning" = "success") => {
      setToastState({ show: true, message, type });
      scheduleTimeout(
        () => setToastState({ show: false, message: "", type: "success" }),
        4500,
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
  const getCheckoutAmounts = useLatestCallback(
    (
      b: Booking | null,
      currentDiscountType = discountType,
      currentDiscountValue = Number(discountValue || 0),
      currentExtras: ExtraCharge[] = extraCharges,
    ) => {
      // ============================================================
      // EMPTY RESPONSE
      // ============================================================
  
      const empty = {
        roomAmount: 0,
        foodAmount: 0,
        extraAmount: 0,
        extraChargesList: [] as ExtraCharge[],
  
        subTotal: 0,
        discountAmount: 0,
        taxableAmount: 0,
  
        gstAmount: 0,
        grandTotal: 0,
  
        alreadyPaid: 0,
        totalDue: 0,
        refundDue: 0,
  
        billingType: "DAILY" as "DAILY" | "HOURLY",
  
        billingDays: 0,
        billingHours: 0,
  
        rentPerNight: 0,
        hourlyRate: 0,
  
        gstRate: 0,
  
        cgstPercent: 0,
        cgstAmount: 0,
  
        sgstPercent: 0,
        sgstAmount: 0,
  
        igstPercent: 0,
        igstAmount: 0,
  
        gstType: "NONE" as "NONE" | "CGST_SGST" | "IGST",
  
        isEarlyCheckout: false,
  
        scheduledCheckOut: null as string | null,
  
        effectiveCheckIn: null as string | null,
  
        effectiveCheckOut: null as string | null,
  
        billingCutoffTime: "10:00 AM",
      };
  
      if (!b || (checkoutAt && !validCheckoutIso(checkoutAt))) {
        return empty;
      }
  
      // ============================================================
      // BILL
      // ============================================================
  
      const bill =
        generatedBill ||
        b.bill ||
        null;
  
      const hasStaySnapshot =
        (!checkoutAt ||
          (bill?.actualCheckOut &&
            new Date(
              bill.actualCheckOut,
            ).getTime() ===
              new Date(
                checkoutAt,
              ).getTime())) &&
        !!bill?.actualCheckOut &&
        (Number(
          bill.billingDays,
        ) > 0 ||
          Number(
            bill.billingHours,
          ) > 0);
  
      // ============================================================
      // STAY / BOOKING TYPE
      // ============================================================
  
      const billingType:
        | "DAILY"
        | "HOURLY" =
        b.bookingType ===
          "HOURLY" ||
        b.billing
          ?.bookingType ===
          "HOURLY" ||
        b.billingType ===
          "HOURLY" ||
        bill?.bookingType ===
          "HOURLY" ||
        bill?.stayType ===
          "HOURLY" ||
        bill?.billingType ===
          "HOURLY"
          ? "HOURLY"
          : "DAILY";
  
      // ============================================================
      // EFFECTIVE CHECK-IN
      // ============================================================
  
      const effectiveCheckInRaw =
        b.actualCheckIn ||
        bill?.actualCheckIn ||
        b.checkInDate ||
        b.checkIn ||
        null;
  
      // ============================================================
      // EFFECTIVE CHECK-OUT
      // ============================================================
  
      const now =
        new Date();
  
      const effectiveCheckOutDate =
        new Date(
          checkoutAt ||
            (hasStaySnapshot
              ? bill?.actualCheckOut
              : null) ||
            b.actualCheckOut ||
            now,
        );
  
      const effectiveCheckOut =
        effectiveCheckOutDate.toISOString();
  
      // ============================================================
      // EARLY CHECKOUT
      // ============================================================
  
      const isEarlyCheckout =
        isEarlyDeparture(
          b,
          effectiveCheckOutDate,
        );
  
      // ============================================================
      // BOOKING-SPECIFIC CUTOFF
      // ============================================================
  
      const topLevelBillingCutoff =
        (
          b as Booking & {
            billingCutoffTime?: string;
          }
        ).billingCutoffTime;
  
      const billingCutoffTime =
        bill?.billingCutoffTime ||
        topLevelBillingCutoff ||
        b.billing
          ?.billingCutoffTime ||
        "10:00 AM";
  
      // ============================================================
      // BILLING DAYS
      // ============================================================
  
      // A selected departure needs its own server snapshot; never reuse a live list count.
      const computedBillingDays = 0;
  
      // ============================================================
      // BILLING HOURS
      // ============================================================
  
      let computedBillingHours =
        0;
  
      if (
        billingType ===
        "HOURLY"
      ) {
        computedBillingHours =
          Math.max(
            1,
            Number(
              computeHourlyBillingHours(
                effectiveCheckInRaw,
                effectiveCheckOut,
              ) || 1,
            ),
          );
      }
  
      const billingDays =
        hasStaySnapshot
          ? Number(
              bill?.billingDays ||
                0,
            )
          : computedBillingDays;
  
      const billingHours =
        hasStaySnapshot
          ? Number(
              bill?.billingHours ||
                0,
            )
          : computedBillingHours;
  
      // ============================================================
      // ROOM
      // ============================================================
  
      const room =
        getRoom(b);
  
      // ============================================================
      // DAILY RATE
      // ============================================================
  
      const roomRentPerNight =
        Math.max(
          0,
          Number(
            (hasStaySnapshot
              ? bill?.roomRatePerDay
              : undefined) ??
              (bill?.rentPerNight ||
                bill?.roomRatePerDay ||
                undefined) ??
              b.billing
                ?.ratePerNight ??
              room?.rentPerNight ??
              room?.rent ??
              0,
          ),
        );
  
      // ============================================================
      // HOURLY RATE
      // ============================================================
  
      const roomHourlyRate =
        Math.max(
          0,
          Number(
            (hasStaySnapshot
              ? bill?.roomRatePerHour
              : undefined) ??
              (bill?.hourlyRate ||
                bill?.roomRatePerHour ||
                undefined) ??
              b.billing
                ?.hourlyRate ??
              room?.hourlyRate ??
              0,
          ),
        );
  
      // ============================================================
      // ROOM AMOUNT
      // ============================================================
  
      let roomAmount = 0;
  
      if (hasStaySnapshot) {
        roomAmount =
          Number(
            bill?.roomAmount ||
              0,
          );
      } else if (
        billingType ===
        "DAILY"
      ) {
        if (
          roomRentPerNight >
          0
        ) {
          roomAmount =
            Math.round(
              billingDays *
                roomRentPerNight *
                100,
            ) / 100;
        } else {
          roomAmount =
            Math.round(
              Number(
                bill?.roomAmount ??
                  b.totalAmount ??
                  0,
              ) * 100,
            ) / 100;
        }
      } else {
        if (
          roomHourlyRate >
          0
        ) {
          roomAmount =
            Math.round(
              billingHours *
                roomHourlyRate *
                100,
            ) / 100;
        } else {
          roomAmount =
            Math.round(
              Number(
                bill?.roomAmount ??
                  b.totalAmount ??
                  0,
              ) * 100,
            ) / 100;
        }
      }
  
      // ============================================================
      // DISPLAY RATES
      // ============================================================
  
      const rentPerNight =
        billingType ===
        "DAILY"
          ? Math.round(
              roomRentPerNight,
            )
          : 0;
  
      const hourlyRate =
        billingType ===
        "HOURLY"
          ? Math.round(
              roomHourlyRate,
            )
          : 0;
  
      // ============================================================
      // FOOD
      // ============================================================
  
      const foodAmount =
        Math.round(
          Number(
            bill?.foodAmount ??
              getTotalFoodAmount(
                b,
              ) ??
              0,
          ) * 100,
        ) / 100;
  
      // ============================================================
      // EXTRAS
      // ============================================================
  
      const extrasFromBackend =
        bill &&
        Array.isArray(
          bill.extras,
        )
          ? bill.extras
          : null;
  
      const extraChargesList:
        ExtraCharge[] =
        extrasFromBackend &&
        !previewLoading
          ? extrasFromBackend.map(
              (e) => ({
                ...e,
  
                amount:
                  Number(
                    e.amount ||
                      0,
                  ),
  
                quantity:
                  Number(
                    e.quantity ||
                      1,
                  ),
  
                total:
                  Math.round(
                    Number(
                      e.total ??
                        Number(
                          e.amount ||
                            0,
                        ) *
                          Number(
                            e.quantity ||
                              1,
                          ),
                    ) * 100,
                  ) / 100,
              }),
            )
          : currentExtras.map(
              (e) => ({
                ...e,
  
                amount:
                  Number(
                    e.amount ||
                      0,
                  ),
  
                quantity:
                  Number(
                    e.quantity ||
                      1,
                  ),
  
                total:
                  Math.round(
                    Number(
                      e.total ??
                        Number(
                          e.amount ||
                            0,
                        ) *
                          Number(
                            e.quantity ||
                              1,
                          ),
                    ) * 100,
                  ) / 100,
              }),
            );
  
      const extraAmount =
        Math.round(
          extraChargesList.reduce(
            (
              sum,
              e,
            ) =>
              sum +
              Number(
                e.total ||
                  0,
              ),
            0,
          ) * 100,
        ) / 100;
  
      // ============================================================
      // SUB TOTAL
      // ============================================================
  
      const subTotal =
        hasStaySnapshot
          ? Number(
              bill?.subTotal ||
                0,
            )
          : Math.round(
              Math.max(
                0,
                roomAmount +
                  foodAmount +
                  extraAmount,
              ) * 100,
            ) / 100;
  
      // ============================================================
      // DISCOUNT
      // ============================================================
      //
      // FIX:
      //
      // Current checkout input should immediately control discount.
      //
      // Example:
      //
      // Type = PERCENTAGE
      // Value = 30
      // Subtotal = 1000
      //
      // Discount = 300 immediately.
      //
      // Old generated bill discount must NOT overwrite the value
      // while booking is still CHECKED_IN.
      // ============================================================
  
      const safeDiscountValue =
        Math.max(
          0,
          Number(
            currentDiscountValue ||
              0,
          ),
        );
  
      let discountAmount =
        0;
  
      if (
        currentDiscountType ===
        "PERCENTAGE"
      ) {
        const safePercentage =
          Math.min(
            safeDiscountValue,
            100,
          );
  
        discountAmount =
          (subTotal *
            safePercentage) /
          100;
      } else {
        discountAmount =
          Math.min(
            safeDiscountValue,
            subTotal,
          );
      }
  
      discountAmount =
        Math.round(
          Math.max(
            0,
            discountAmount,
          ) * 100,
        ) / 100;
  
      // ============================================================
      // FINALIZED BILL DISCOUNT
      // ============================================================
      //
      // Only completed checkout should use saved discount snapshot.
      //
      // CHECKED_IN:
      // current form discount wins.
      //
      // CHECKED_OUT:
      // persisted backend discount wins.
      // ============================================================
  
      const usePersistedDiscount =
        b.bookingStatus ===
          "CHECKED_OUT" &&
        hasStaySnapshot &&
        !!bill;
  
      if (
        usePersistedDiscount
      ) {
        discountAmount =
          Math.round(
            Math.max(
              0,
              Number(
                bill?.discountAmount ||
                  0,
              ),
            ) * 100,
          ) / 100;
      }
  
      // ============================================================
      // TAXABLE
      // ============================================================
  
      const taxableAmount =
        Math.round(
          Math.max(
            0,
            subTotal -
              discountAmount,
          ) * 100,
        ) / 100;
  
      // ============================================================
      // GST
      // ============================================================
  
      const gstRate =
        Math.max(
          0,
          Number(
            bill?.gstPercent ||
              0,
          ),
        );
  
      const gstAmount =
        Math.round(
          Math.max(
            0,
            Number(
              bill?.gstAmount ||
                0,
            ),
          ) * 100,
        ) / 100;
  
      const cgstPercent =
        Number(
          bill?.cgstPercent ||
            0,
        );
  
      const cgstAmount =
        Math.round(
          Number(
            bill?.cgstAmount ||
              0,
          ) * 100,
        ) / 100;
  
      const sgstPercent =
        Number(
          bill?.sgstPercent ||
            0,
        );
  
      const sgstAmount =
        Math.round(
          Number(
            bill?.sgstAmount ||
              0,
          ) * 100,
        ) / 100;
  
      const igstPercent =
        Number(
          bill?.igstPercent ||
            0,
        );
  
      const igstAmount =
        Math.round(
          Number(
            bill?.igstAmount ||
              0,
          ) * 100,
        ) / 100;
  
      const gstType =
        (bill?.gstType ||
          "NONE") as
          | "NONE"
          | "CGST_SGST"
          | "IGST";
  
      // ============================================================
      // GRAND TOTAL
      // ============================================================
  
      const grandTotal =
        hasStaySnapshot &&
        b.bookingStatus ===
          "CHECKED_OUT"
          ? Number(
              bill?.grandTotal ||
                0,
            )
          : Math.round(
              Math.max(
                0,
                taxableAmount +
                  gstAmount,
              ) * 100,
            ) / 100;
  
      // ============================================================
      // SAVED PAYMENT DETAILS TOTAL
      // ============================================================
  
      const paymentDetailsTotal =
        Array.isArray(
          bill?.paymentDetails,
        )
          ? bill.paymentDetails.reduce(
              (
                sum: number,
                payment,
              ) =>
                sum +
                Math.max(
                  0,
                  Number(
                    payment?.amount ||
                      0,
                  ),
                ),
              0,
            )
          : 0;
  
      // ============================================================
      // BILL PAID AMOUNT
      // ============================================================
  
      const billPaidAmount =
        Math.max(
          0,
          Number(
            bill?.paidAmount ||
              0,
          ),
        );
  
      // ============================================================
      // BOOKING PAID AMOUNT FALLBACK
      // ============================================================
  
      const bookingPaidAmount =
        Math.max(
          0,
          Number(
            b.paidAmount ||
              b.bill
                ?.paidAmount ||
              0,
          ),
        );
  
      // ============================================================
      // RESOLVE ALREADY PAID
      // ============================================================
  
      let resolvedAlreadyPaid =
        0;
  
      if (
        paymentDetailsTotal >
          0 ||
        billPaidAmount > 0
      ) {
        resolvedAlreadyPaid =
          Math.max(
            paymentDetailsTotal,
            billPaidAmount,
          );
      } else if (
        bookingPaidAmount >
        0
      ) {
        resolvedAlreadyPaid =
          bookingPaidAmount;
      }
  
      const alreadyPaid =
        Math.round(
          Math.max(
            0,
            resolvedAlreadyPaid,
          ) * 100,
        ) / 100;
  
      // ============================================================
      // TOTAL DUE
      // ============================================================
  
      let totalDue =
        Math.round(
          (grandTotal -
            alreadyPaid) *
            100,
        ) / 100;
  
      if (
        Math.abs(
          totalDue,
        ) < 0.01
      ) {
        totalDue = 0;
      }
  
      totalDue =
        Math.max(
          0,
          totalDue,
        );
  
      // ============================================================
      // RETURN
      // ============================================================
  
      return {
        roomAmount,
  
        foodAmount,
  
        extraAmount,
  
        extraChargesList,
  
        subTotal,
  
        discountAmount,
  
        taxableAmount,
  
        gstAmount,
  
        grandTotal,
  
        alreadyPaid,
  
        totalDue,
  
        refundDue:
          Math.max(
            0,
            Math.round(
              (alreadyPaid -
                grandTotal) *
                100,
            ) / 100,
          ),
  
        billingType,
  
        billingDays,
  
        billingHours,
  
        rentPerNight,
  
        hourlyRate,
  
        gstRate,
  
        cgstPercent,
  
        cgstAmount,
  
        sgstPercent,
  
        sgstAmount,
  
        igstPercent,
  
        igstAmount,
  
        gstType,
  
        // ==========================================================
        // CHECKOUT INFORMATION
        // ==========================================================
  
        isEarlyCheckout,
  
        scheduledCheckOut:
          b.checkOutDate ||
          null,
  
        effectiveCheckIn:
          effectiveCheckInRaw
            ? new Date(
                effectiveCheckInRaw,
              ).toISOString()
            : null,
  
        effectiveCheckOut,
  
        billingCutoffTime,
      };
    },
  );
  const getHotel = useLatestCallback((): HotelInfo | null => {
    const storedHotel = getStoredHotel();
    const bookingHotel = booking?.hotel || null;
    if (!bookingHotel && !storedHotel) return null;

    return {
      ...(bookingHotel || {}),
      ...(storedHotel || {}),
      country: storedHotel?.country || bookingHotel?.country || "",
      city: storedHotel?.city || bookingHotel?.city || "",
      state: storedHotel?.state || bookingHotel?.state || "",
      stateCode: storedHotel?.stateCode || bookingHotel?.stateCode || "",
      hotelName: storedHotel?.hotelName || bookingHotel?.hotelName || "",
      gstNumber: storedHotel?.gstNumber || bookingHotel?.gstNumber || "",
    };
  });

  const navigate = useNavigate();
  const { bookingId, checkoutAt } = Route.useSearch();

  const [loading, setLoading] = useState<boolean>(true);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isGeneratingBill, setIsGeneratingBill] = useState<boolean>(false);
  const [toastState, setToastState] = useState<ToastState>({
    show: false,
    message: "",
    type: "success",
  });
  const checkoutProcessingRef = useRef(false);

  // Payment states
  const [paymentEntries, setPaymentEntries] = useState<
    Array<{
      mode: "CASH" | "UPI" | "CARD" | "ONLINE" | "BANK_TRANSFER";
      amount: number;
      transactionId: string;
      date: string;
    }>
  >([]);
  const [newPaymentMode, setNewPaymentMode] = useState<
    "CASH" | "UPI" | "CARD" | "ONLINE" | "BANK_TRANSFER"
  >("CASH");
  const [newPaymentAmount, setNewPaymentAmount] = useState<string>("");
  const [newTransactionId, setNewTransactionId] = useState<string>("");
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [companyAddress, setCompanyAddress] = useState<string>("");

  // Billing mode
  const [billingMode, setBillingMode] = useState<BillingMode>("INDIVIDUAL");
  const [applyGst, setApplyGst] = useState<boolean>(true);
  // Corporate / Tie-Up states
  const [companyGstin, setCompanyGstin] = useState<string>("");
  const [companyLegalName, setCompanyLegalName] = useState<string>("");
  const [companyTradeName, setCompanyTradeName] = useState<string>("");
  const [companyState, setCompanyState] = useState<string>("");
  const [companyStateCode, setCompanyStateCode] = useState<string>("");
  const [companyVerified, setCompanyVerified] = useState<boolean>(false);
  const [gstVerifying, setGstVerifying] = useState<boolean>(false);
  const [gstVerificationError, setGstVerificationError] = useState<
    string | null
  >(null);

  // Tie-Up settlement
  const [companyBillingCycle, setCompanyBillingCycle] = useState<number>(15);
  const [settlementStatus, setSettlementStatus] =
    useState<SettlementStatus>("PENDING");

  // Discount states
  const [discountType, setDiscountType] = useState<"PERCENTAGE" | "FIXED">(
    "PERCENTAGE",
  );
  const [discountValue, setDiscountValue] = useState<string>("");

  // Extra charges states
  const [extraCharges, setExtraCharges] = useState<ExtraCharge[]>([]);
  const [isExtraModalOpen, setIsExtraModalOpen] = useState<boolean>(false);
  const [isFoodGstModalOpen, setIsFoodGstModalOpen] = useState<boolean>(false);
  const [isBillModalOpen, setIsBillModalOpen] = useState<boolean>(false);
  const [generatedBill, setGeneratedBill] = useState<Bill | null>(null);
  const [previewLoading, setPreviewLoading] = useState<boolean>(false);

  // ─── Toast Helper ────────────────────────────────────────────────────

  // ─── Helpers ─────────────────────────────────────────────────────────

  const getCustomer = (b: Booking | null): Customer | null => {
    if (!b) return null;
    return (
      (b.customer as Customer) ||
      (typeof b.customerId === "object" ? (b.customerId as Customer) : null)
    );
  };

  const getRoom = (b: Booking | null): Room | null => {
    if (!b) return null;
    return (
      (b.room as Room) ||
      (typeof b.roomId === "object" ? (b.roomId as Room) : null)
    );
  };

  const getTotalFoodAmount = (b: Booking | null): number => {
    if (!b) return 0;
    return b.totalFoodAmount || 0;
  };

  const getKitchenOrders = (b: Booking | null): KitchenOrder[] => {
    if (!b) return [];
    return asArray(b.kitchenOrders);
  };

  const extractCompanyInfo = (
    b: Booking | null,
  ): (CompanyInfo & { name?: string }) | null => {
    if (!b) return null;

    const raw =
      (typeof b.companyId === "object" && b.companyId) ||
      (typeof b.company === "object" && b.company) ||
      null;

    if (!raw) return null;

    const c = raw as CompanyInfo;
    return {
      ...c,
      name: c.name || c.companyName || "",
      gstNumber: c.gstNumber || c.gstin || "",
      legalName: c.legalName || c.companyName || c.name || "",
      tradeName: c.tradeName || c.companyName || "",
      address: c.address || c.registeredAddress || "",
    };
  };

  const getStoredHotel = (): HotelInfo | null => {
    try {
      const read = (key: string) =>
        String(localStorage.getItem(key) || "").trim();

      const hotelName = read("hotel-name");
      const hotelGst = read("hotel-gst");
      const country = read("hotel-country");
      const city = read("hotel-city");
      const state = read("hotel-state");
      const stateCode = read("hotel-state-code");

      let storedObject: HotelInfo = {};
      for (const key of ["hotel-data", "hotel", "hotelInfo"]) {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw);
          const hotel = parsed?.hotel || parsed?.data?.hotel || parsed;
          if (hotel && typeof hotel === "object") {
            storedObject = hotel;
            break;
          }
        } catch {
          /* No additional action is required. */
        }
      }

      const hotel: HotelInfo = {
        ...storedObject,
        hotelName: hotelName || storedObject.hotelName || "",
        gstNumber: hotelGst || storedObject.gstNumber || "",
        country: country || storedObject.country || "",
        city: city || storedObject.city || "",
        state: state || storedObject.state || "",
        stateCode: stateCode || storedObject.stateCode || "",
      };

      if (
        hotel.hotelName ||
        hotel.gstNumber ||
        hotel.hotel_id ||
        hotel.country ||
        hotel.city ||
        hotel.state ||
        hotel.stateCode
      ) {
        return hotel;
      }
      return null;
    } catch {
      return null;
    }
  };

  useEffect(() => {
    if (!booking) return;

    const hotelContext = getHotel();

    const hasHotelGst = Boolean(String(hotelContext?.gstNumber || "").trim());

    // Hotel GST registered hai to default GST ON
    setApplyGst(hasHotelGst);
  }, [booking, getHotel]);
  const getGstTypeLabel = (
    bill: Bill | null = generatedBill || booking?.bill || null,
  ) => {
    if (!bill?.gstType || bill.gstType === "NONE") return "GST not applicable";
    if (bill.gstType === "IGST") return "IGST";
    return "CGST + SGST";
  };

  const toFixedNumber = (amount: number): number => {
    if (typeof amount !== "number" || isNaN(amount)) return 0;
    return Math.round(amount);
  };

  const formatDate = (dateString: string) => {
    if (!dateString) return "-";
    const d = new Date(dateString);
    if (Number.isNaN(d.getTime())) return "-";
    return d.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const getStatusLabel = (status: string): string => {
    if (!status) return "-";
    return status.replace(/_/g, " ");
  };

  const computeDueDate = (base: Date, cycleDays: number): string => {
    const safeCycle =
      Number.isInteger(cycleDays) && cycleDays >= 1 && cycleDays <= 365
        ? cycleDays
        : 15;
    const due = new Date(base);
    due.setDate(due.getDate() + safeCycle);
    return due.toISOString();
  };

  const clearCompanyBilling = () => {
    setCompanyGstin("");
    setCompanyLegalName("");
    setCompanyTradeName("");
    setCompanyState("");
    setCompanyStateCode("");
    setCompanyAddress("");
    setCompanyVerified(false);
    setGstVerificationError(null);
  };

  // ─── Extra Charges Handlers ──────────────────────────────────────────

  const handleAddExtra = (extra: ExtraCharge) =>
    setExtraCharges((prev) => [...prev, extra]);

  const handleRemoveExtra = (id: string) =>
    setExtraCharges((prev) => prev.filter((e) => e.id !== id));

  const handleUpdateExtra = (id: string, updates: Partial<ExtraCharge>) =>
    setExtraCharges((prev) =>
      prev.map((e) => (e.id === id ? { ...e, ...updates } : e)),
    );

  // ─── Checkout Calculations ───────────────────────────────────────────────

  // ─── Company GST Verification ────────────────────────────────────────

  const handleVerifyCompanyGstin = async () => {
    const request = startRequest("handleVerifyCompanyGstin");
    clearActionError();

    const gstin = companyGstin.trim().toUpperCase();
    const gstinRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

    if (!gstin) {
      const errMsg = "Company GSTIN is required.";
      setGstVerificationError(errMsg);
      showToast(errMsg, "error");
      return;
    }
    if (!gstinRegex.test(gstin)) {
      const errMsg = "Enter a valid 15-character GSTIN.";
      setGstVerificationError(errMsg);
      showToast(errMsg, "error");
      return;
    }

    try {
      setGstVerifying(true);
      setCompanyVerified(false);
      setGstVerificationError(null);

      const response = await server_post_json(
        verify_gstin,
        { gstin },
        { signal: request.signal },
      );
      if (!request.isCurrent()) return;

      if (!response?.data?.success) {
        const errorMsg =
          response?.data?.message || "Company GSTIN verification failed.";
        setGstVerificationError(errorMsg);
        showToast(errorMsg, "error");
        return;
      }

      const result =
        response?.data?.data || response?.data?.result || response?.data || {};

      const legalName =
        result.legalName ||
        result.companyLegalName ||
        result.legal_name ||
        result.lgnm ||
        result.name ||
        "";

      const tradeName =
        result.tradeName ||
        result.companyTradeName ||
        result.trade_name ||
        result.tradeNam ||
        "";

      let stateCode =
        result.stateCode || result.companyStateCode || result.state_code || "";

      if (!stateCode || String(stateCode).length !== 2) {
        stateCode = gstin.substring(0, 2);
      }
      stateCode = String(stateCode).trim().padStart(2, "0");

      let state = result.state || result.companyState || result.stateName || "";

      if (
        !state ||
        state.toLowerCase().includes("not returned") ||
        state.trim() === ""
      ) {
        state = GST_STATE_CODE_MAP[stateCode] || "";
      }

      const fullAddress = result.address || result.registeredAddress || "";

      setCompanyGstin(String(result.gstin || gstin).toUpperCase());
      setCompanyLegalName(String(legalName || "").trim());
      setCompanyTradeName(String(tradeName || "").trim());
      setCompanyState(String(state || "").trim());
      setCompanyStateCode(String(stateCode || "").trim());
      setCompanyAddress(String(fullAddress || "").trim());
      setCompanyVerified(true);
      setGstVerificationError(null);

      showToast(`Company GSTIN verified • ${state || stateCode}`, "success");
    } catch (error: unknown) {
      if (!request.isCurrent()) return;

      if (normalizeApiError(error).kind === "cancelled") return;
      reportActionError(error);

      logClientError("Dashboard operation failed", error);
      const errorMsg = getApiErrorMessage(
        error,
        "Company GSTIN verification failed.",
      );
      setCompanyVerified(false);
      setGstVerificationError(errorMsg);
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

  // ─── Authoritative Bill Preview ──────────────────────────────────────
  // ─── Authoritative Bill Preview ──────────────────────────────────────

  const refreshBillPreview = useCallback(async () => {
    const request = startRequest("refreshBillPreview");
    clearActionError();
    setPreviewLoading(false);

    const currentBookingId = booking?._id || booking?.booking_id;

    if (!currentBookingId || booking?.bookingStatus !== "CHECKED_IN") return;

    const hotelContext = getHotel();

    const hasHotelGst = Boolean(String(hotelContext?.gstNumber || "").trim());

    const shouldApplyGst = applyGst && hasHotelGst;

    // Corporate GST verification is required
    // ONLY when GST is being applied.
    if (shouldApplyGst && billingMode === "CORPORATE" && !companyVerified) {
      setGeneratedBill(null);
      return;
    }

    try {
      setPreviewLoading(true);

      const amounts = getCheckoutAmounts(
        booking,
        discountType,
        Number(discountValue || 0),
        extraCharges,
      );

      const formattedExtras = extraCharges.map((e) => ({
        name: e.name,
        ...(e.narrationId ? { narrationId: e.narrationId } : {}),
        ...(e.laundryId ? { laundryId: e.laundryId } : {}),

        amount: Math.round(Number(e.amount || 0) * 100) / 100,

        quantity: Number(e.quantity || 1),

        total:
          Math.round(
            Number(e.total ?? Number(e.amount || 0) * Number(e.quantity || 1)) *
              100,
          ) / 100,

        ...(e.reason && {
          reason: e.reason,
        }),

        ...(e.category && {
          category: e.category,
        }),
      }));

      const payload: Record<string, unknown> = {
        bill_id: generatedBill?._id || booking?.bill?._id || undefined,

        booking_id: currentBookingId,
        ...(checkoutAt ? { checkout_at: checkoutAt } : {}),

        customer_id:
          typeof booking?.customerId === "string"
            ? booking.customerId
            : booking?.customerId?._id || booking?.customer?._id || undefined,

        // ============================================================
        // BILLING
        // ============================================================

        billingMode,

        billingType: amounts.billingType,

        billingDays: amounts.billingDays,

        billingHours: amounts.billingHours,

        // ============================================================
        // AMOUNTS
        // ============================================================

        roomAmount: amounts.roomAmount,

        foodAmount: amounts.foodAmount,

        extraAmount: amounts.extraAmount,

        extras: formattedExtras,

        // ============================================================
        // DISCOUNT
        // ============================================================

        discount: Math.max(0, Number(discountValue || 0)),

        discountType,

        // ============================================================
        // GST
        // ============================================================

        isGstInvoice: shouldApplyGst,

        // IMPORTANT:
        // Preview must NOT modify existing payments.
        // paidAmount / paymentDetails intentionally omitted.

        notes: `Bill preview for ${booking?.bookingNumber || ""}`,

        // ============================================================
        // HOTEL CONTEXT
        // ============================================================

        hotelCountry: hotelContext?.country || "",

        hotelCity: hotelContext?.city || "",

        hotelState: hotelContext?.state || "",

        hotelStateCode: hotelContext?.stateCode || "",
      };

      // ============================================================
      // TIE-UP
      // ============================================================

      if (billingMode === "TIE_UP") {
        payload.companyGstin = companyGstin.trim().toUpperCase();

        payload.companyLegalName = companyLegalName.trim();

        payload.companyTradeName = companyTradeName.trim();

        payload.companyState = companyState.trim();

        payload.companyStateCode = companyStateCode.trim();

        payload.gstVerificationStatus = shouldApplyGst
          ? "VERIFIED"
          : "NOT_PROVIDED";

        const safeCycle =
          Number.isInteger(companyBillingCycle) &&
          companyBillingCycle >= 1 &&
          companyBillingCycle <= 365
            ? companyBillingCycle
            : 15;

        payload.companyBillingCycle = safeCycle;

        payload.billingDueDate = computeDueDate(new Date(), safeCycle);

        payload.settlementStatus = settlementStatus;
      }

      // ============================================================
      // CORPORATE
      // ============================================================
      else if (billingMode === "CORPORATE") {
        if (shouldApplyGst) {
          payload.companyGstin = companyGstin.trim().toUpperCase();

          payload.companyLegalName = companyLegalName.trim();

          payload.companyTradeName = companyTradeName.trim();

          payload.companyState = companyState.trim();

          payload.companyStateCode = companyStateCode.trim();

          payload.gstVerificationStatus = companyVerified
            ? "VERIFIED"
            : "NOT_PROVIDED";
        } else {
          payload.companyGstin = "";

          payload.companyLegalName = "";

          payload.companyTradeName = "";

          payload.companyState = "";

          payload.companyStateCode = "";

          payload.gstVerificationStatus = "NOT_PROVIDED";
        }

        payload.companyBillingCycle = null;

        payload.billingDueDate = null;

        payload.settlementStatus = "NOT_APPLICABLE";
      }

      // ============================================================
      // INDIVIDUAL / URP
      // ============================================================
      else {
        payload.companyGstin = "";

        payload.companyLegalName = "";

        payload.companyTradeName = "";

        payload.companyState = "";

        payload.companyStateCode = "";

        payload.gstVerificationStatus = "NOT_PROVIDED";

        payload.companyBillingCycle = null;

        payload.billingDueDate = null;

        payload.settlementStatus = "NOT_APPLICABLE";
      }

      const response = await server_post_json(bill_create_update, payload, {
        signal: request.signal,
      });
      if (!request.isCurrent()) return;

      if (!response?.data?.success) {
        const errorMsg = response?.data?.message || "Unable to calculate bill.";

        showToast(errorMsg, "error");

        throw new Error(errorMsg);
      }

      const bill = response?.data?.data?.bill || response?.data?.data || null;

      if (!bill) {
        throw new Error("Bill calculation response is empty.");
      }

      setGeneratedBill({ ...bill, _id: bill._id || bill.bill_id });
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
        setPreviewLoading(false);
      }
    }
  }, [
    billingMode,
    applyGst,
    companyVerified,
    companyGstin,
    companyLegalName,
    companyTradeName,
    companyState,
    companyStateCode,
    companyBillingCycle,
    settlementStatus,
    discountType,
    discountValue,
    extraCharges,
    checkoutAt,
    generatedBill?._id,
    reportActionError,
    showToast,
    booking,
    getHotel,
    getCheckoutAmounts,
    startRequest,
    clearActionError,
  ]);
  // ─── Fetch Booking ───────────────────────────────────────────────────

  const fetchBooking = useCallback(async () => {
    const request = startRequest("fetchBooking");
    clearActionError();

    if (!bookingId) {
      setLoading(false);
      showToast("No booking ID provided", "error");
      scheduleTimeout(() => navigate({ to: "/app/bookings", search: {} }), 1500);
      return;
    }

    try {
      setLoading(true);
      if (checkoutAt && !validCheckoutIso(checkoutAt))
        throw new Error(
          "Invalid checkout date/time. Please confirm it from bookings again.",
        );
      const branchId = localStorage.getItem("branch-id");
      const payload: Record<string, unknown> = {};
      if (branchId) payload.branch_id = branchId;

      const response = await server_post_json(booking_list, payload, {
        signal: request.signal,
        cache: "no-store",
      });
      if (!request.isCurrent()) return;

      if (response?.data?.success) {
        const bookings: Booking[] = asArray(response.data.data?.bookings);
        const found = bookings.find(
          (b) => b._id === bookingId || b.booking_id === bookingId,
        );

        if (found) {
          if (found.bookingStatus !== "CHECKED_IN") {
            showToast(
              `Booking is ${found.bookingStatus}. Only CHECKED_IN bookings can be checked out.`,
              "warning",
            );
            scheduleTimeout(() => navigate({ to: "/app/bookings", search: {} }), 2000);
            setLoading(false);
            return;
          }

          if (
            checkoutAt &&
            new Date(checkoutAt) <
              new Date(found.actualCheckIn || found.checkInDate)
          )
            throw new Error("Checkout cannot be before check-in.");
          setBooking(found);

          if (found.bill?.extras && Array.isArray(found.bill.extras)) {
            setExtraCharges(found.bill.extras);
          }

          // FIX 2: Handle INDIVIDUAL, CORPORATE, and TIE_UP_CORPORATE correctly
          const customerObj = getCustomer(found);
          const customerType = String(
            customerObj?.customerType || "INDIVIDUAL",
          ).toUpperCase();
          const companyData = extractCompanyInfo(found);

          if (customerType === "TIE_UP_CORPORATE" && companyData) {
            setBillingMode("TIE_UP");
            setCompanyGstin(companyData.gstNumber || "");
            setCompanyLegalName(companyData.legalName || "");
            setCompanyTradeName(companyData.tradeName || "");
            setCompanyState(companyData.state || "");
            setCompanyStateCode(companyData.stateCode || "");
            setCompanyAddress(companyData.address || "");
            setCompanyVerified(true);
            setGstVerificationError(null);
            setSettlementStatus("PENDING");

            if (companyData.billingCycle) {
              setCompanyBillingCycle(Number(companyData.billingCycle) || 15);
            }

            showToast(
              `Tie-up corporate booking detected — ${companyData.name || "Company"}`,
              "success",
            );
          } else if (customerType === "CORPORATE") {
            setBillingMode("CORPORATE");
            if (companyData) {
              setCompanyGstin(companyData.gstNumber || "");
              setCompanyLegalName(companyData.legalName || "");
              setCompanyTradeName(companyData.tradeName || "");
              setCompanyState(companyData.state || "");
              setCompanyStateCode(companyData.stateCode || "");
              setCompanyAddress(companyData.address || "");
            }
            // CORPORATE requires MANUAL GST verify even if data was pre-filled
            setCompanyVerified(false);
            setGstVerificationError(null);
            setSettlementStatus("NOT_APPLICABLE");

            showToast(
              "Corporate booking detected — please verify GSTIN to proceed",
              "warning",
            );
          } else {
            setBillingMode("INDIVIDUAL");
            clearCompanyBilling();
            setSettlementStatus("NOT_APPLICABLE");
            showToast(`Booking ${found.bookingNumber} loaded`, "success");
          }
        } else {
          showToast(`Booking with ID ${bookingId} not found`, "error");
          scheduleTimeout(() => navigate({ to: "/app/bookings", search: {} }), 2000);
        }
      } else {
        const errMsg =
          response?.data?.message || "Failed to fetch booking details";
        showToast(errMsg, "error");
        scheduleTimeout(() => navigate({ to: "/app/bookings", search: {} }), 2000);
      }
    } catch (error: unknown) {
      if (!request.isCurrent()) return;

      if (normalizeApiError(error).kind === "cancelled") return;
      reportActionError(error);

      logClientError("Dashboard operation failed", error);
      const errMsg = getApiErrorMessage(
        error,
        "Error fetching booking details",
      );
      showToast(
        getApiErrorMessage(
          error,
          "Unable to complete this request. Please try again.",
        ),
        "error",
      );
      scheduleTimeout(() => navigate({ to: "/app/bookings", search: {} }), 2000);
    } finally {
      if (request.isCurrent()) {
        setLoading(false);
      }
    }
  }, [
    bookingId,
    checkoutAt,
    navigate,
    reportActionError,
    startRequest,
    scheduleTimeout,
    showToast,
    clearActionError,
  ]);

  useEffect(() => {
    if (bookingId) fetchBooking();
    else {
      setLoading(false);
      showToast("No booking ID provided", "error");
      scheduleTimeout(() => navigate({ to: "/app/bookings", search: {} }), 1500);
    }
  }, [bookingId, fetchBooking, navigate, scheduleTimeout, showToast]);

  // ─── Debounced auto-refresh for preview ───────────────────────────────

  useEffect(() => {
    const currentId = booking?._id || booking?.booking_id;

    if (!currentId || booking?.bookingStatus !== "CHECKED_IN") return;
    startRequest("refreshBillPreview");
    setPreviewLoading(true);

    const timer = scheduleTimeout(() => {
      refreshBillPreview();
    }, 300);

    return () => {
      clearTimeout(timer);
    };
  }, [
    billingMode,
    applyGst,
    companyVerified,
    companyBillingCycle,
    settlementStatus,
    discountType,
    discountValue,
    extraCharges,
    refreshBillPreview,
    scheduleTimeout,
    booking,
    booking?.bookingStatus,
    startRequest,
  ]);

  // ─── Tab Switching Handler ───────────────────────────────────────────

  const handleSelectBillingMode = (mode: BillingMode) => {
    setBillingMode(mode);

    if (mode === "TIE_UP") {
      const companyData = extractCompanyInfo(booking);
      if (companyData) {
        setCompanyGstin(companyData.gstNumber || "");
        setCompanyLegalName(companyData.legalName || "");
        setCompanyTradeName(companyData.tradeName || "");
        setCompanyState(companyData.state || "");
        setCompanyStateCode(companyData.stateCode || "");
        setCompanyAddress(companyData.address || "");
        if (companyData.billingCycle) {
          setCompanyBillingCycle(Number(companyData.billingCycle) || 15);
        }
      }
      setCompanyVerified(true);
      setGstVerificationError(null);
      setSettlementStatus("PENDING");
    } else if (mode === "CORPORATE") {
      clearCompanyBilling();
      setSettlementStatus("NOT_APPLICABLE");
    } else {
      // INDIVIDUAL or URP
      clearCompanyBilling();
      setSettlementStatus("NOT_APPLICABLE");
    }

    setPaymentEntries([]);
    setPaymentError(null);
  };

  // ─── Payment Handlers ────────────────────────────────────────────────
  const addPaymentEntry = () => {
    const roundMoney = (value: number) =>
      Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;

    setPaymentError(null);

    const amount = roundMoney(Number.parseFloat(newPaymentAmount || "0"));

    const { totalDue } = getCheckoutAmounts(
      booking,
      discountType,
      Number(discountValue || 0),
      extraCharges,
    );

    const alreadyEnteredPayment = roundMoney(
      paymentEntries.reduce(
        (sum, payment) => sum + Number(payment?.amount || 0),
        0,
      ),
    );

    const remaining = roundMoney(
      Math.max(0, Number(totalDue || 0) - alreadyEnteredPayment),
    );

    if (!Number.isFinite(amount) || amount <= 0) {
      setPaymentError("Please enter a valid payment amount.");
      return;
    }

    if (remaining <= 0.01) {
      setPaymentError("Full payment has already been collected.");
      return;
    }

    /*
     * UI rupee ko rounded form me dikhata hai.
     *
     * Example:
     * actual remaining = 1017.52
     * UI = ₹1018
     *
     * User 1018 enter kare to usko over-payment nahi maana jayega.
     * Internally exact 1017.52 save karenge.
     */
    const enteredRoundedRupee = Math.round(amount);
    const remainingRoundedRupee = Math.round(remaining);

    const isDisplayedFullAmount = enteredRoundedRupee === remainingRoundedRupee;

    if (amount > remaining && !isDisplayedFullAmount) {
      setPaymentError(
        `Amount cannot exceed remaining balance of ₹${toFixedNumber(remaining)}.`,
      );
      return;
    }

    const finalAmount = isDisplayedFullAmount ? remaining : amount;

    const transactionId =
      newPaymentMode === "CASH" ? "" : newTransactionId.trim();

    const paymentEntry = {
      mode: newPaymentMode,
      amount: roundMoney(finalAmount),
      transactionId,
      date: new Date().toISOString(),
    };

    setPaymentEntries((prev) => [...prev, paymentEntry]);

    setNewPaymentAmount("");
    setNewTransactionId("");
    setPaymentError(null);
  };

  const handleFullPayment = () => {
    const roundMoney = (value: number) =>
      Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;

    const { totalDue } = getCheckoutAmounts(
      booking,
      discountType,
      Number(discountValue || 0),
      extraCharges,
    );

    const alreadyEnteredPayment = roundMoney(
      paymentEntries.reduce(
        (sum, payment) => sum + Number(payment?.amount || 0),
        0,
      ),
    );

    const remainingAmount = roundMoney(
      Math.max(0, Number(totalDue || 0) - alreadyEnteredPayment),
    );

    if (remainingAmount <= 0.01) {
      setPaymentError(null);
      return;
    }

    const transactionId =
      newPaymentMode === "CASH" ? "" : newTransactionId.trim();

    setPaymentEntries((prev) => [
      ...prev,
      {
        mode: newPaymentMode,
        amount: remainingAmount,
        transactionId,
        date: new Date().toISOString(),
      },
    ]);

    setNewPaymentAmount("");
    setNewTransactionId("");
    setPaymentError(null);
  };

  const removePaymentEntry = (index: number) =>
    setPaymentEntries((prev) => prev.filter((_, i) => i !== index));

  const resetPaymentForm = () => {
    setPaymentEntries([]);
    setNewPaymentAmount("");
    setNewTransactionId("");
    setNewPaymentMode("CASH");
    setPaymentError(null);
    setDiscountType("PERCENTAGE");
    setDiscountValue("");
  };

  const handleCheckOut = async () => {
    return runAction("handleCheckOut", async () => {
      if (
        checkoutProcessingRef.current ||
        isProcessing ||
        previewLoading ||
        !booking ||
        booking.bookingStatus !== "CHECKED_IN"
      ) {
        return;
      }

      const roundMoney = (value: number) =>
        Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;

      const hotelContext = getHotel();

      const hasHotelGst = Boolean(String(hotelContext?.gstNumber || "").trim());

      const shouldApplyGst = applyGst && hasHotelGst;

      // ============================================================
      // CORPORATE GST VERIFICATION
      // ============================================================

      if (shouldApplyGst && billingMode === "CORPORATE" && !companyVerified) {
        showToast("Verify the company GSTIN before checkout.", "warning");
        return;
      }

      if (!generatedBill) {
        showToast("Please wait for the bill calculation to finish.", "warning");
        return;
      }

      checkoutProcessingRef.current = true;
      let billSaved = false;

      try {
        setIsProcessing(true);
        setIsGeneratingBill(true);

        const {
          grandTotal,
          alreadyPaid,
          extraChargesList,

          billingType,
          billingDays,
          billingHours,

          roomAmount,
          foodAmount,
          extraAmount,

          subTotal,
          discountAmount,
        } = getCheckoutAmounts(
          booking,
          discountType,
          Number(discountValue || 0),
          extraCharges,
        );

        const finalGrandTotal = roundMoney(grandTotal);

        // ============================================================
        // EXISTING SAVED PAYMENTS
        // ============================================================

        const existingPaymentDetails = Array.isArray(
          generatedBill?.paymentDetails,
        )
          ? generatedBill.paymentDetails
              .map((payment) => ({
                mode: payment.mode || "CASH",

                amount: roundMoney(Math.max(0, Number(payment.amount || 0))),

                transactionId: payment.transactionId || "",

                date: payment.date || new Date().toISOString(),
              }))
              .filter((payment) => payment.amount > 0)
          : [];

        // ============================================================
        // LEGACY PAYMENT FALLBACK
        // ============================================================

        const legacyPaidAmount = roundMoney(
          Math.max(0, Number(generatedBill?.paidAmount || alreadyPaid || 0)),
        );

        const fallbackExistingPayments =
          existingPaymentDetails.length === 0 && legacyPaidAmount > 0
            ? [
                {
                  mode: generatedBill?.paymentMode || "ADVANCE",

                  amount: legacyPaidAmount,

                  transactionId: "PREVIOUS_PAYMENT",

                  date:
                    generatedBill?.createdAt ||
                    booking.createdAt ||
                    new Date().toISOString(),
                },
              ]
            : [];

        const savedPaymentDetails =
          existingPaymentDetails.length > 0
            ? existingPaymentDetails
            : fallbackExistingPayments;

        // ============================================================
        // CURRENT PAYMENT ENTRIES
        // ============================================================

        const currentPaymentDetails = paymentEntries
          .map((payment) => ({
            mode: payment.mode || "CASH",

            amount: roundMoney(Math.max(0, Number(payment.amount || 0))),

            transactionId: payment.transactionId || "",

            date: payment.date || new Date().toISOString(),
          }))
          .filter((payment) => payment.amount > 0);

        const currentPaymentTotal = roundMoney(
          currentPaymentDetails.reduce(
            (sum: number, payment) => sum + Number(payment.amount || 0),
            0,
          ),
        );

        const savedPaymentTotal = roundMoney(
          savedPaymentDetails.reduce(
            (sum: number, payment) => sum + Number(payment.amount || 0),
            0,
          ),
        );

        let finalTotalPaid = roundMoney(
          Math.max(savedPaymentTotal, legacyPaidAmount) + currentPaymentTotal,
        );

        const isTieUpMode = billingMode === "TIE_UP";

        // ============================================================
        // NORMALIZE FULL PAYMENT
        // ============================================================
        // Agar ₹5000 payable hai aur UPI ₹5000 collect hua hai,
        // to payment FULL maana jayega.
        //
        // Small floating point difference bhi ignore hogi.

        const paymentDifference = roundMoney(finalGrandTotal - finalTotalPaid);

        if (!isTieUpMode && Math.abs(paymentDifference) <= 0.01) {
          finalTotalPaid = Math.max(finalTotalPaid, finalGrandTotal);
        }

        const finalRemaining = roundMoney(
          Math.max(0, finalGrandTotal - finalTotalPaid),
        );

        // ============================================================
        // PAYMENT VALIDATION
        // ============================================================

        if (!isTieUpMode && finalRemaining > 0.01) {
          showToast(
            `Please collect full payment of ₹${toFixedNumber(finalRemaining)} before checkout.`,
            "warning",
          );

          return;
        }

        // ============================================================
        // OVERPAYMENT VALIDATION
        // ============================================================

        const maxNewPayment = Math.max(
          0,
          finalGrandTotal - Math.max(savedPaymentTotal, legacyPaidAmount),
        );
        const overPayment = roundMoney(currentPaymentTotal - maxNewPayment);

        if (!isTieUpMode && overPayment > 0.01) {
          showToast(
            `New payment cannot exceed remaining balance of ₹${toFixedNumber(maxNewPayment)}.`,
            "warning",
          );

          return;
        }

        // ============================================================
        // FINAL PAYMENT DETAILS
        // ============================================================

        const combinedPaymentDetails = [
          ...savedPaymentDetails,
          ...currentPaymentDetails,
        ];

        let paymentMode = "CASH";

        if (combinedPaymentDetails.length === 1) {
          paymentMode = combinedPaymentDetails[0].mode;
        } else if (combinedPaymentDetails.length > 1) {
          paymentMode = "SPLIT";
        } else if (isTieUpMode) {
          paymentMode = generatedBill?.paymentMode || "CASH";
        }

        // ============================================================
        // EXTRAS
        // ============================================================

        const sourceExtras =
          generatedBill?.extras && generatedBill.extras.length > 0
            ? generatedBill.extras
            : extraChargesList;

        const formattedExtras = sourceExtras.map((e) => {
          const amount = Math.max(0, Number(e.amount || 0));

          const quantity = Math.max(1, Number(e.quantity || 1));

          const total = roundMoney(Number(e.total ?? amount * quantity));

          return {
            name: e.name,
        ...(e.narrationId ? { narrationId: e.narrationId } : {}),
        ...(e.laundryId ? { laundryId: e.laundryId } : {}),

            amount: roundMoney(amount),

            quantity,

            total,

            ...(e.reason && {
              reason: e.reason,
            }),

            ...(e.category && {
              category: e.category,
            }),
          };
        });

        // ============================================================
        // FINAL BILL PAYLOAD
        // ============================================================

        const billPayload: Record<string, unknown> = {
          bill_id: generatedBill._id,

          booking_id: booking._id || booking.booking_id,
          ...(checkoutAt ? { checkout_at: checkoutAt } : {}),

          customer_id:
            typeof booking.customerId === "string"
              ? booking.customerId
              : booking.customerId?._id || booking.customer?._id || undefined,

          billingMode,

          billingType,
          billingDays,
          billingHours,

          roomAmount,
          foodAmount,
          extraAmount,

          extras: formattedExtras,

          discount: Math.max(0, Number(discountValue || 0)),

          discountType,
          discountAmount,
          subTotal,

          // Normal checkout me full payment hone ke baad
          // exact grand total save hoga.
          paidAmount: finalTotalPaid,

          paymentMode,

          paymentDetails: combinedPaymentDetails,

          isGstInvoice: shouldApplyGst,

          hotelCountry: hotelContext?.country || "",

          hotelCity: hotelContext?.city || "",

          hotelState: hotelContext?.state || "",

          hotelStateCode: hotelContext?.stateCode || "",

          notes: `Bill for checkout ${booking.bookingNumber}`,
        };

        // ============================================================
        // TIE-UP
        // ============================================================

        if (billingMode === "TIE_UP") {
          billPayload.companyGstin = companyGstin.trim().toUpperCase();

          billPayload.companyLegalName = companyLegalName.trim();

          billPayload.companyTradeName = companyTradeName.trim();

          billPayload.companyState = companyState.trim();

          billPayload.companyStateCode = companyStateCode.trim();

          billPayload.gstVerificationStatus = shouldApplyGst
            ? "VERIFIED"
            : "NOT_PROVIDED";

          const safeCycle =
            Number.isInteger(companyBillingCycle) &&
            companyBillingCycle >= 1 &&
            companyBillingCycle <= 365
              ? companyBillingCycle
              : 15;

          billPayload.companyBillingCycle = safeCycle;

          billPayload.billingDueDate = computeDueDate(new Date(), safeCycle);

          billPayload.settlementStatus = settlementStatus;
        }

        // ============================================================
        // CORPORATE
        // ============================================================
        else if (billingMode === "CORPORATE") {
          if (shouldApplyGst) {
            billPayload.companyGstin = companyGstin.trim().toUpperCase();

            billPayload.companyLegalName = companyLegalName.trim();

            billPayload.companyTradeName = companyTradeName.trim();

            billPayload.companyState = companyState.trim();

            billPayload.companyStateCode = companyStateCode.trim();

            billPayload.gstVerificationStatus = companyVerified
              ? "VERIFIED"
              : "NOT_PROVIDED";
          } else {
            billPayload.companyGstin = "";
            billPayload.companyLegalName = "";
            billPayload.companyTradeName = "";
            billPayload.companyState = "";
            billPayload.companyStateCode = "";

            billPayload.gstVerificationStatus = "NOT_PROVIDED";
          }

          billPayload.companyBillingCycle = null;

          billPayload.billingDueDate = null;

          billPayload.settlementStatus = "NOT_APPLICABLE";
        }

        // ============================================================
        // INDIVIDUAL / URP
        // ============================================================
        else {
          billPayload.companyGstin = "";
          billPayload.companyLegalName = "";
          billPayload.companyTradeName = "";
          billPayload.companyState = "";
          billPayload.companyStateCode = "";

          billPayload.gstVerificationStatus = "NOT_PROVIDED";

          billPayload.companyBillingCycle = null;

          billPayload.billingDueDate = null;

          billPayload.settlementStatus = "NOT_APPLICABLE";
        }

        // ============================================================
        // SAVE FINAL BILL
        // ============================================================

        const billResponse = await server_post_json(
          bill_create_update,
          billPayload,
        );

        if (!billResponse?.data?.success) {
          const errorMsg =
            billResponse?.data?.message ||
            "Unable to calculate final bill. Checkout was not completed.";

          showToast(errorMsg, "error");

          return;
        }

        const savedBill =
          billResponse?.data?.data?.bill || billResponse?.data?.data || null;

        if (!savedBill) {
          showToast("Bill was not returned by the server.", "error");

          return;
        }

        billSaved = true;
        setGeneratedBill({
          ...savedBill,
          _id: savedBill._id || savedBill.bill_id,
        });
        // These entries are now persisted; a checkout retry must not collect them again.
        setPaymentEntries([]);

        // ============================================================
        // CHECKOUT
        // ============================================================
        const checkOutResponse = await server_post_json(booking_check_out, {
          booking_id: booking._id || booking.booking_id,
          ...(checkoutAt ? { checkout_at: checkoutAt } : {}),
        });
        if (!checkOutResponse?.data?.success) {
          const errorMsg =
            checkOutResponse?.data?.message ||
            "Final bill saved, but check-out was not completed. Retry without adding payment again.";

          showToast(errorMsg, "error");

          return;
        }

        const checkoutData = checkOutResponse?.data?.data || null;

        const checkedOutBooking = checkoutData?.booking || checkoutData || null;

        const checkoutBill =
          checkoutData?.bill || checkedOutBooking?.bill || null;

        if (checkoutBill) {
          setGeneratedBill({
            ...checkoutBill,
            _id: checkoutBill._id || checkoutBill.bill_id,
          });
          setBooking((previous) =>
            previous
              ? {
                  ...previous,
                  ...checkedOutBooking,
                  bookingStatus: "CHECKED_OUT",
                  actualCheckOut:
                    checkoutData.actualCheckOut || checkoutBill.actualCheckOut,
                  bill: checkoutBill,
                  billing: { ...previous.billing, ...checkoutData.billing },
                }
              : previous,
          );
        }

        showToast(
          isTieUpMode
            ? "Tie-up Check-Out successful! Bill will be settled per cycle."
            : `Check-Out successful! Final bill ₹${toFixedNumber(checkoutBill?.grandTotal ?? finalGrandTotal)}.`,
          "success",
        );

        clearActionError();
        setIsBillModalOpen(true);
      } catch (error: unknown) {
        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);

        logClientError("Dashboard operation failed", error);

        const context = billSaved
          ? "Final bill saved, but check-out was not completed. Retry without adding payment again."
          : "Unable to calculate final bill. Checkout was not completed.";
        showToast(`${context} ${getApiErrorMessage(error, "Please try again.")}`, "error");
      } finally {
        checkoutProcessingRef.current = false;

        setIsGeneratingBill(false);
        setIsProcessing(false);
      }
    });
  };

  const isEarlyCheckout = booking
    ? isEarlyDeparture(booking, checkoutAt ? new Date(checkoutAt) : new Date())
    : false;
  // ─── Navigation ─────────────────────────────────────────────────────

  const goBack = () => navigate({ to: "/app/bookings", search: {} });

  // ─── Loading / Empty States ─────────────────────────────────────────

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50/30 flex items-center justify-center p-4">
        <div className="text-center">
          <div className="relative w-16 h-16 sm:w-20 sm:h-20 mx-auto mb-4 sm:mb-6">
            <div className="absolute inset-0 border-4 border-primary/20 rounded-full"></div>
            <div className="absolute inset-0 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
            <Hotel className="absolute inset-0 m-auto w-6 h-6 sm:w-8 sm:h-8 text-primary" />
          </div>
          <h3 className="text-base sm:text-lg font-semibold text-foreground">
            Loading Booking...
          </h3>
        </div>
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50/30 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl p-6 sm:p-8 max-w-md w-full text-center border border-border">
          <div className="w-16 h-16 sm:w-20 sm:h-20 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-8 h-8 sm:w-10 sm:h-10 text-red-500" />
          </div>
          <h3 className="text-lg sm:text-xl font-bold text-foreground">
            Booking Not Found
          </h3>
          <button
            type="button"
            onClick={goBack}
            className="mt-6 w-full sm:w-auto h-12 px-6 bg-primary text-primary-foreground rounded-xl flex items-center justify-center gap-2 mx-auto text-sm font-semibold shadow-sm hover:shadow-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ArrowLeft className="w-4 h-4" /> Go Back to Bookings
          </button>
        </div>
        <ToastNotification toast={toastState} setToast={setToastState} />
      </div>
    );
  }

  if (booking.bookingStatus !== "CHECKED_IN" && !isBillModalOpen) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50/30 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl p-6 sm:p-8 max-w-md w-full text-center border border-border">
          <div className="w-16 h-16 sm:w-20 sm:h-20 bg-yellow-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-8 h-8 sm:w-10 sm:h-10 text-yellow-500" />
          </div>
          <h3 className="text-lg sm:text-xl font-bold text-foreground">
            Booking is {getStatusLabel(booking.bookingStatus)}
          </h3>
          <p className="text-muted-foreground mt-2 text-xs sm:text-sm">
            Only CHECKED_IN bookings can be checked out.
          </p>
          <button
            type="button"
            onClick={goBack}
            className="mt-6 w-full sm:w-auto h-12 px-6 bg-primary text-primary-foreground rounded-xl flex items-center justify-center gap-2 mx-auto text-sm font-semibold shadow-sm hover:shadow-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ArrowLeft className="w-4 h-4" /> Go Back to Bookings
          </button>
        </div>
        <ToastNotification toast={toastState} setToast={setToastState} />
      </div>
    );
  }

  const customer = getCustomer(booking);
  const customerType = String(
    customer?.customerType || "INDIVIDUAL",
  ).toUpperCase();

  const isTieUpCustomer = customerType === "TIE_UP_CORPORATE";
  const room = getRoom(booking);

  const amounts = getCheckoutAmounts(
    booking,
    discountType,
    Number(discountValue || 0),
    extraCharges,
  );

  const {
    roomAmount,
    foodAmount,
    extraAmount,
    extraChargesList,
    subTotal,
    discountAmount,
    taxableAmount,
    gstAmount,
    grandTotal,
    alreadyPaid,
    totalDue,
    refundDue,
    billingType,
    billingDays,
    billingHours,
    rentPerNight,
    gstRate,
    cgstPercent,
    cgstAmount,
    sgstPercent,
    sgstAmount,
    igstPercent,
    igstAmount,
    gstType,
  } = amounts;
  const currentBill = generatedBill || booking.bill || null;

  const billReady = Boolean(currentBill?.actualCheckOut && checkoutAt && new Date(currentBill.actualCheckOut).getTime() === new Date(checkoutAt).getTime() && !previewLoading);

  const hotel = getHotel();

  const roundMoney = (value: number) =>
    Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;

  const totalPaid = roundMoney(
    paymentEntries.reduce((sum, entry) => sum + Number(entry?.amount || 0), 0),
  );

  const remaining = roundMoney(Math.max(0, Number(totalDue || 0) - totalPaid));

  // 1 paisa tolerance
  const isPaymentComplete = remaining <= 0.01;

  const isTieUp = billingMode === "TIE_UP";

  const isCorporateMode = billingMode === "CORPORATE";

  const isIndividualMode = billingMode === "INDIVIDUAL";

  const isUrpMode = billingMode === "URP";

  const canCheckout =
    booking.bookingStatus === "CHECKED_IN" &&
    billReady &&
    !isGeneratingBill &&
    !isProcessing &&
    !previewLoading &&
    (isTieUp
      ? true
      : isCorporateMode
        ? (!applyGst || companyVerified) && isPaymentComplete
        : isPaymentComplete);
  const tieUpDueDate = computeDueDate(new Date(), companyBillingCycle);
  const tieUpCompanyName =
    companyLegalName ||
    companyTradeName ||
    extractCompanyInfo(booking)?.name ||
    "Tie-up Company";

  const kitchenOrders = getKitchenOrders(booking);
  const deliveredCount = kitchenOrders.filter(
    (o) => o.orderStatus === "DELIVERED",
  ).length;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50/30">
      {(isProcessing || isActionPending("handleCheckOut")) && <Loader message="Processing check-out..." detail="Calculating final bill and updating room status." />}
      <ApiErrorAlert error={actionError} />
      {checkoutAt && (
        <p className="mx-auto max-w-7xl px-4 pt-3 text-sm text-muted-foreground">
          Confirmed Checkout (IST):{" "}
          {new Date(checkoutAt).toLocaleString("en-IN", {
            timeZone: "Asia/Kolkata",
          })}
        </p>
      )}

      <ToastNotification toast={toastState} setToast={setToastState} />

      <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6 py-4 sm:py-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 sm:gap-4 mb-5 sm:mb-6">
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <button
              type="button"
              aria-label="Go back to bookings"
              onClick={goBack}
              className="p-2 sm:p-2.5 bg-white rounded-xl shadow-sm hover:shadow border border-border shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all"
            >
              <ArrowLeft className="w-5 h-5 text-gray-600" />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="text-xl sm:text-2xl font-bold text-foreground flex items-center gap-2">
                <LogOut className="w-5 h-5 sm:w-6 sm:h-6 text-yellow-600 shrink-0" />
                <span className="truncate">
                  {isTieUp
                    ? isEarlyCheckout
                      ? "Tie-Up Early Checkout"
                      : "Tie-Up Corporate Check-Out"
                    : isCorporateMode
                      ? isEarlyCheckout
                        ? "Corporate Early Checkout"
                        : "Corporate Check-Out"
                      : isEarlyCheckout
                        ? "Early Checkout"
                        : "Guest Check-Out"}
                </span>
              </h1>
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mt-1">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-primary/10 text-primary rounded-full text-[11px] sm:text-xs font-medium">
                  <Hotel className="w-3 h-3" />
                  {booking.bookingNumber}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-gray-100 text-gray-700 rounded-full text-[11px] sm:text-xs font-medium">
                  <DoorOpen className="w-3 h-3" />
                  Room #{room?.roomNumber || "N/A"}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-amber-100 text-amber-800 rounded-full text-[11px] sm:text-xs font-medium">
                  <Clock className="w-3 h-3" />
                  {!billReady ? "Calculating stay…" : billingType === "DAILY"
                    ? `${billingDays} Day${billingDays !== 1 ? "s" : ""}`
                    : `${billingHours} Hr${billingHours !== 1 ? "s" : ""}`}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={goBack}
            className="w-full sm:w-auto px-4 py-2 text-gray-600 bg-white border border-border rounded-xl hover:bg-gray-50 flex items-center justify-center gap-2 text-xs sm:text-sm font-medium shadow-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X className="w-4 h-4" /> Cancel Check-Out
          </button>
        </div>

        {/* Quick Context Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 mb-5 sm:mb-6">
          <div className="bg-white rounded-2xl shadow-sm border border-border p-3 sm:p-4 flex items-start gap-2.5 sm:gap-3">
            <div className="p-2 sm:p-2.5 bg-blue-50 rounded-xl shrink-0">
              <User className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] sm:text-xs font-medium text-muted-foreground uppercase">
                Guest
              </p>
              <p className="font-semibold text-foreground text-xs sm:text-sm truncate">
                {customer?.name || "N/A"}
              </p>
              <p className="text-[11px] text-muted-foreground truncate">
                {customer?.mobile || ""}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-border p-3 sm:p-4 flex items-start gap-2.5 sm:gap-3">
            <div className="p-2 sm:p-2.5 bg-emerald-50 rounded-xl shrink-0">
              <MapPin className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] sm:text-xs font-medium text-muted-foreground uppercase">
                Guest State
              </p>
              <p className="font-semibold text-foreground text-xs sm:text-sm truncate">
                {customer?.state || "Not provided"}
              </p>
              <p className="text-[11px] text-muted-foreground truncate">
                Code: {customer?.stateCode || "-"}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-border p-3 sm:p-4 flex items-start gap-2.5 sm:gap-3">
            <div className="p-2 sm:p-2.5 bg-purple-50 rounded-xl shrink-0">
              <DoorOpen className="w-4 h-4 sm:w-5 sm:h-5 text-purple-600" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] sm:text-xs font-medium text-muted-foreground uppercase">
                Room
              </p>
              <p className="font-semibold text-foreground text-xs sm:text-sm truncate">
                {room?.roomNumber || "N/A"}
              </p>
              <p className="text-[11px] text-muted-foreground truncate">
                {room?.roomType} • Flr {room?.floor || "-"}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-border p-3 sm:p-4 flex items-start gap-2.5 sm:gap-3">
            <div className="p-2 sm:p-2.5 bg-green-50 rounded-xl shrink-0">
              <Calendar className="w-4 h-4 sm:w-5 sm:h-5 text-green-600" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] sm:text-xs font-medium text-muted-foreground uppercase">
                Stay
              </p>
              <p className="font-semibold text-foreground text-xs sm:text-sm truncate">
                {formatDate(booking.checkInDate)}
              </p>
              <p className="text-[11px] text-muted-foreground truncate">
                Scheduled Out: {formatDate(booking.checkOutDate)}
              </p>
            </div>
          </div>
        </div>

        {/* Main Grid: Left 2 Cols (Bill Preview), Right 1 Col (Payment / Settlement) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6 items-start">
          {/* Bill Preview Column */}
          <div className="lg:col-span-2 space-y-4 sm:space-y-5 lg:sticky lg:top-6">
            <div className="bg-white rounded-2xl shadow-sm border border-border overflow-hidden">
              <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-border bg-gradient-to-r from-gray-50 to-white flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-primary/10 rounded-xl text-primary shrink-0">
                    <Receipt className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-foreground text-base sm:text-lg">
                      Bill Preview
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      Tax and GST breakup calculated automatically by backend.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-center">
                  {previewLoading ? (
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/10 text-primary text-xs font-medium">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Calculating…</span>
                    </div>
                  ) : (
                    <span
                      className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                        applyGst && hotel?.gstNumber
                          ? "bg-green-100 text-green-700"
                          : "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {applyGst && hotel?.gstNumber
                        ? `GST ${billReady ? `${gstRate}%` : "Auto"}`
                        : "GST Off"}
                    </span>
                  )}
                </div>
              </div>

              <div className="p-4 sm:p-5 space-y-4">
                {/* ─── Bill To / Billing Mode Selector ─────────────────────── */}
                <div className="rounded-xl border border-gray-200 overflow-hidden">
                  <div className="p-3 sm:p-4 bg-gray-50 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs sm:text-sm font-semibold text-foreground flex items-center gap-1.5">
                        <Building2 className="w-4 h-4 text-primary" />
                        Bill To
                      </p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Select legal invoice recipient & billing contract.
                      </p>
                    </div>

                    {/* FIX 3: Robust Tab Rendering for both Tie-up and Non-Tie-up */}
                    <div className="grid grid-cols-3 sm:inline-flex rounded-xl bg-gray-200/80 p-1 gap-1">
                      {isTieUpCustomer ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleSelectBillingMode("TIE_UP")}
                            className={`py-2 px-2 sm:px-4 rounded-lg text-xs font-semibold transition-all text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 ${
                              billingMode === "TIE_UP"
                                ? "bg-white text-purple-700 shadow-sm"
                                : "text-gray-600 hover:text-gray-900"
                            }`}
                          >
                            Tie-up
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleSelectBillingMode("INDIVIDUAL")
                            }
                            className={`py-2 px-2 sm:px-4 rounded-lg text-xs font-semibold transition-all text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                              billingMode === "INDIVIDUAL"
                                ? "bg-white text-blue-600 shadow-sm"
                                : "text-gray-600 hover:text-gray-900"
                            }`}
                          >
                            Individual
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectBillingMode("URP")}
                            className={`py-2 px-2 sm:px-4 rounded-lg text-xs font-semibold transition-all text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
                              billingMode === "URP"
                                ? "bg-white text-amber-700 shadow-sm"
                                : "text-gray-600 hover:text-gray-900"
                            }`}
                          >
                            URP
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              handleSelectBillingMode("INDIVIDUAL")
                            }
                            className={`py-2 px-2 sm:px-4 rounded-lg text-xs font-semibold transition-all text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                              billingMode === "INDIVIDUAL"
                                ? "bg-white text-blue-600 shadow-sm"
                                : "text-gray-600 hover:text-gray-900"
                            }`}
                          >
                            Individual
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectBillingMode("CORPORATE")}
                            className={`py-2 px-2 sm:px-4 rounded-lg text-xs font-semibold transition-all text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 ${
                              billingMode === "CORPORATE"
                                ? "bg-white text-purple-700 shadow-sm"
                                : "text-gray-600 hover:text-gray-900"
                            }`}
                          >
                            Corporate
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectBillingMode("URP")}
                            className={`py-2 px-2 sm:px-4 rounded-lg text-xs font-semibold transition-all text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
                              billingMode === "URP"
                                ? "bg-white text-amber-700 shadow-sm"
                                : "text-gray-600 hover:text-gray-900"
                            }`}
                          >
                            URP
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* ─── Mode Panel: INDIVIDUAL ─────────────────────────────── */}
                  {billingMode === "INDIVIDUAL" && (
                    <div className="p-4 flex items-start gap-3 bg-blue-50/40 border-t border-blue-100">
                      <div className="p-2 bg-blue-100 rounded-lg shrink-0">
                        <User className="w-4 h-4 text-blue-600" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-foreground text-xs sm:text-sm">
                          {customer?.name || "N/A"}
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5 truncate">
                          {customer?.mobile || ""}
                          {customer?.email ? ` • ${customer.email}` : ""}
                        </p>
                        <p className="text-[11px] text-blue-700/80 mt-1.5">
                          Individual tax invoice. Full payment required before
                          checkout.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* ─── Mode Panel: URP ────────────────────────────────────── */}
                  {billingMode === "URP" && (
                    <div className="p-4 flex items-start gap-3 bg-amber-50/40 border-t border-amber-100">
                      <div className="p-2 bg-amber-100 rounded-lg shrink-0">
                        <Receipt className="w-4 h-4 text-amber-600" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-foreground text-xs sm:text-sm">
                          Unregistered Person (URP)
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Guest: {customer?.name || "N/A"} (
                          {customer?.mobile || ""})
                        </p>
                        <p className="text-[11px] text-amber-800/80 mt-1.5">
                          No GSTIN required. Full payment required before
                          checkout.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* ─── Mode Panel: CORPORATE ──────────────────────────────── */}
                  {billingMode === "CORPORATE" && (
                    <div className="p-4 space-y-3.5 bg-purple-50/40 border-t border-purple-100">
                      <div className="rounded-lg bg-purple-100/70 border border-purple-200 p-2.5 sm:p-3 text-xs text-purple-900 flex items-start gap-2">
                        <Building2 className="w-4 h-4 shrink-0 mt-0.5 text-purple-700" />
                        <div>
                          <b>Corporate Billing:</b> Enter and verify the
                          company's 15-digit GSTIN. Full payment is required at
                          checkout.
                        </div>
                      </div>

                      {/* GSTIN input + Verify button: Stacks on mobile, inline on sm+ */}
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          aria-label="Company GSTIN"
                          value={companyGstin}
                          onChange={(e) => {
                            const value = e.target.value
                              .toUpperCase()
                              .slice(0, 15);
                            setCompanyGstin(value);
                            setCompanyVerified(false);
                            setGstVerificationError(null);
                          }}
                          placeholder="Enter 15-char GSTIN"
                          maxLength={15}
                          className="w-full sm:flex-1 px-3 py-2.5 border border-purple-200 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 text-xs sm:text-sm font-medium tracking-wide bg-white"
                        />
                        <button
                          type="button"
                          onClick={handleVerifyCompanyGstin}
                          disabled={gstVerifying || companyGstin.length !== 15}
                          className="w-full sm:w-auto px-5 py-2.5 bg-purple-600 text-white rounded-lg text-xs sm:text-sm font-semibold hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 transition-all"
                        >
                          {gstVerifying ? (
                            <>
                              <RefreshCw className="w-4 h-4 animate-spin" />
                              <span>Verifying…</span>
                            </>
                          ) : (
                            <>
                              <Check className="w-4 h-4" />
                              <span>Verify GSTIN</span>
                            </>
                          )}
                        </button>
                      </div>

                      {/* Inline error box directly below row */}
                      {gstVerificationError && (
                        <div className="rounded-lg bg-red-50 border border-red-200 p-2.5 sm:p-3 text-xs text-red-700 flex items-start gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                          <span className="leading-snug">
                            {gstVerificationError}
                          </span>
                        </div>
                      )}

                      {/* Verified details card */}
                      {companyVerified && (
                        <div className="rounded-xl border border-green-200 bg-green-50/70 p-3 sm:p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <p className="text-xs sm:text-sm font-semibold text-green-900">
                                Company GSTIN Verified
                              </p>
                              <p className="text-xs font-mono font-medium text-green-700">
                                {companyGstin}
                              </p>
                            </div>
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-green-200 text-green-700 text-[11px] font-semibold">
                              <Check className="w-3 h-3" /> Verified
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 text-xs">
                            <div className="bg-white rounded-lg border border-green-100 p-2.5">
                              <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                                Legal Name
                              </span>
                              <p className="font-semibold text-foreground mt-0.5 break-words">
                                {companyLegalName || "—"}
                              </p>
                            </div>
                            <div className="bg-white rounded-lg border border-green-100 p-2.5">
                              <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                                Trade Name
                              </span>
                              <p className="font-semibold text-foreground mt-0.5 break-words">
                                {companyTradeName || "—"}
                              </p>
                            </div>
                            <div className="bg-white rounded-lg border border-green-100 p-2.5">
                              <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                                State
                              </span>
                              <p className="font-semibold text-foreground mt-0.5">
                                {companyState || "—"}
                              </p>
                            </div>
                            <div className="bg-white rounded-lg border border-green-100 p-2.5">
                              <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                                State Code
                              </span>
                              <p className="font-semibold text-foreground mt-0.5">
                                {companyStateCode || "—"}
                              </p>
                            </div>
                            {companyAddress && (
                              <div className="sm:col-span-2 bg-white rounded-lg border border-green-100 p-2.5">
                                <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                                  Registered Address
                                </span>
                                <p className="font-medium text-foreground mt-0.5 break-words leading-relaxed">
                                  {companyAddress}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* ─── Mode Panel: TIE_UP ─────────────────────────────────── */}
                  {billingMode === "TIE_UP" && (
                    <div className="p-4 space-y-4 bg-purple-50/40 border-t border-purple-100">
                      <div className="rounded-lg bg-purple-100/70 border border-purple-200 p-2.5 sm:p-3 text-xs text-purple-900 flex items-start gap-2">
                        <Building2 className="w-4 h-4 shrink-0 mt-0.5 text-purple-700" />
                        <div>
                          <b>Tie-up Corporate Billing:</b> Company is
                          pre-contracted. GSTIN is verified automatically.
                          Payment is <b>not collected</b> at checkout.
                        </div>
                      </div>

                      {/* Readonly GSTIN input + Pre-verified badge */}
                      <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                        <input
                          aria-label="Tie-up GSTIN"
                          value={companyGstin}
                          readOnly
                          placeholder="Tie-up GSTIN"
                          className="w-full sm:flex-1 px-3 py-2.5 border border-purple-200 rounded-lg text-xs sm:text-sm font-medium tracking-wide bg-gray-100 text-gray-700 cursor-not-allowed"
                        />
                        <span className="w-full sm:w-auto px-4 py-2.5 bg-green-100 text-green-800 border border-green-200 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shrink-0">
                          <Check className="w-4 h-4" /> Pre-verified
                        </span>
                      </div>

                      {/* Verified details card */}
                      <div className="rounded-xl border border-green-200 bg-green-50/70 p-3 sm:p-4 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 text-xs">
                          <div className="bg-white rounded-lg border border-green-100 p-2.5">
                            <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                              Legal Name
                            </span>
                            <p className="font-semibold text-foreground mt-0.5 break-words">
                              {companyLegalName || "—"}
                            </p>
                          </div>
                          <div className="bg-white rounded-lg border border-green-100 p-2.5">
                            <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                              Trade Name
                            </span>
                            <p className="font-semibold text-foreground mt-0.5 break-words">
                              {companyTradeName || "—"}
                            </p>
                          </div>
                          <div className="bg-white rounded-lg border border-green-100 p-2.5">
                            <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                              State
                            </span>
                            <p className="font-semibold text-foreground mt-0.5">
                              {companyState || "—"}
                            </p>
                          </div>
                          <div className="bg-white rounded-lg border border-green-100 p-2.5">
                            <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                              State Code
                            </span>
                            <p className="font-semibold text-foreground mt-0.5">
                              {companyStateCode || "—"}
                            </p>
                          </div>
                          {companyAddress && (
                            <div className="sm:col-span-2 bg-white rounded-lg border border-green-100 p-2.5">
                              <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                                Registered Address
                              </span>
                              <p className="font-medium text-foreground mt-0.5 break-words leading-relaxed">
                                {companyAddress}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* FIX 4: UI text "Tie-Up Settlement Cycle" */}
                      <div className="rounded-xl border border-purple-200 bg-white p-3 sm:p-4 space-y-3">
                        <p className="text-xs sm:text-sm font-semibold text-purple-900 flex items-center gap-1.5">
                          <Clock className="w-4 h-4 text-purple-700" />
                          Tie-Up Settlement Cycle
                        </p>

                        {/* 3-column grid on all screen sizes */}
                        <div className="grid grid-cols-3 gap-2">
                          {[7, 15, 30].map((cycle) => (
                            <button
                              key={cycle}
                              type="button"
                              onClick={() => setCompanyBillingCycle(cycle)}
                              className={`py-2 px-1 rounded-lg text-xs font-semibold border transition-all text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 ${
                                companyBillingCycle === cycle
                                  ? "bg-purple-600 text-white border-purple-600 shadow-sm"
                                  : "bg-white text-purple-700 border-purple-200 hover:bg-purple-50"
                              }`}
                            >
                              {cycle} Days
                            </button>
                          ))}
                        </div>

                        <div>
                          <label className="block text-[10px] uppercase tracking-wider text-muted-foreground font-semibold mb-1">
                            Or Custom Cycle (1–365 Days)
                          </label>
                          <input
                            type="number"
                            aria-label="Custom billing cycle in days"
                            min={1}
                            max={365}
                            step={1}
                            value={companyBillingCycle || ""}
                            onChange={(e) => {
                              let val = parseInt(e.target.value, 10);
                              if (isNaN(val)) val = 1;
                              val = Math.max(1, Math.min(365, val));
                              setCompanyBillingCycle(val);
                            }}
                            className="w-full px-3 py-2 border border-purple-200 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 text-xs sm:text-sm font-medium bg-white"
                            placeholder="Enter days"
                          />
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-purple-100 text-xs">
                          <div>
                            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                              Due Date
                            </span>
                            <p className="font-semibold text-purple-900">
                              {formatDate(tieUpDueDate)}
                            </p>
                          </div>
                          <div className="text-right">
                            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                              Settlement Status
                            </span>
                            <p className="font-semibold text-purple-900">
                              {settlementStatus}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* ─── Extra Charges Trigger / Manager ─────────────────────── */}
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-amber-100 rounded-xl shrink-0">
                        <PlusCircle className="w-5 h-5 text-amber-600" />
                      </div>
                      <div>
                        <p className="text-xs sm:text-sm font-semibold text-amber-900">
                          Extra Charges
                        </p>
                        <p className="text-[11px] sm:text-xs text-amber-700">
                          {extraCharges.length > 0
                            ? `${extraCharges.length} extra charge${
                                extraCharges.length > 1 ? "s" : ""
                              } added`
                            : "No extra charges added"}
                        </p>
                        {extraCharges.length > 0 && (
                          <p className="text-xs font-semibold text-amber-800 mt-0.5">
                            Total: ₹
                            {Math.round(
                              extraCharges.reduce(
                                (sum, e) => sum + (e.total || e.amount || 0),
                                0,
                              ),
                            )}
                          </p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsExtraModalOpen(true)}
                      className="w-full sm:w-auto h-11 px-4 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 transition-all"
                    >
                      <Plus className="w-4 h-4" />
                      Manage Extras
                    </button>
                  </div>
                </div>

                {/* ─── Food & GST Dialog Trigger ──────────────────────────── */}
                <button
                  type="button"
                  onClick={() => setIsFoodGstModalOpen(true)}
                  className="w-full flex items-center justify-between gap-3 p-4 rounded-xl border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-100/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-emerald-100 rounded-xl shrink-0">
                      <Utensils className="w-4 h-4 text-emerald-600" />
                    </div>
                    <div className="text-left">
                      <p className="text-xs sm:text-sm font-semibold text-emerald-900">
                        View Food & GST Details
                      </p>
                      <p className="text-[11px] text-emerald-700">
                        {deliveredCount} delivered order
                        {deliveredCount !== 1 ? "s" : ""} • Food ₹
                        {Math.round(foodAmount)}
                      </p>
                    </div>
                  </div>
                  <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
                </button>

                {/* ─── Hotel GST Context ─────────────────────────────────── */}

                <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-4">
                  <div className="flex items-start gap-3">
                    <Hotel className="w-5 h-5 text-blue-600 mt-0.5 shrink-0" />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs sm:text-sm font-semibold text-blue-900">
                            Hotel GST & Place of Supply
                          </p>

                          <p className="text-[11px] text-blue-700/70 mt-0.5">
                            Choose whether GST should be applied to this
                            invoice.
                          </p>
                        </div>

                        <span
                          className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                            applyGst && hotel?.gstNumber
                              ? "bg-green-100 text-green-700 border border-green-200"
                              : "bg-gray-100 text-gray-600 border border-gray-200"
                          }`}
                        >
                          {applyGst && hotel?.gstNumber ? "GST ON" : "GST OFF"}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-x-4 gap-y-2 mt-3 text-xs">
                        <div>
                          <span className="text-blue-700/70 text-[10px] uppercase">
                            Hotel
                          </span>

                          <p className="font-semibold text-blue-950 truncate">
                            {hotel?.hotelName || "Not available"}
                          </p>
                        </div>

                        <div>
                          <span className="text-blue-700/70 text-[10px] uppercase">
                            Hotel GSTIN
                          </span>

                          <p className="font-semibold text-blue-950 truncate">
                            {hotel?.gstNumber || "Not provided"}
                          </p>
                        </div>

                        <div>
                          <span className="text-blue-700/70 text-[10px] uppercase">
                            State
                          </span>

                          <p className="font-semibold text-blue-950 truncate">
                            {hotel?.state || "Not provided"}
                          </p>
                        </div>

                        <div>
                          <span className="text-blue-700/70 text-[10px] uppercase">
                            State Code
                          </span>

                          <p className="font-semibold text-blue-950">
                            {hotel?.stateCode || "Not provided"}
                          </p>
                        </div>

                        <div className="col-span-2">
                          <span className="text-blue-700/70 text-[10px] uppercase">
                            GST Treatment
                          </span>

                          <p className="font-semibold text-blue-950">
                            {!applyGst
                              ? "GST disabled"
                              : billReady
                                ? getGstTypeLabel(currentBill)
                                : "Automatic"}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-blue-200/70">
                        <label
                          className={`flex items-start gap-3 rounded-xl border p-3 transition-all ${
                            hotel?.gstNumber
                              ? applyGst
                                ? "border-green-200 bg-green-50/80 cursor-pointer"
                                : "border-gray-200 bg-white cursor-pointer"
                              : "border-gray-200 bg-gray-50 cursor-not-allowed opacity-70"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(hotel?.gstNumber) && applyGst}
                            disabled={!hotel?.gstNumber}
                            onChange={(e) => {
                              const checked = e.target.checked;

                              setApplyGst(checked);

                              // Existing preview stale ho jayega.
                              setGeneratedBill(null);

                              // GST change hone ke baad
                              // previous entered checkout payment
                              // wrong total pe based ho sakta hai.
                              setPaymentEntries([]);

                              setNewPaymentAmount("");

                              setNewTransactionId("");

                              setPaymentError(null);
                            }}
                            className="mt-0.5 h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                          />

                          <div className="min-w-0 flex-1">
                            <p className="text-xs sm:text-sm font-semibold text-foreground">
                              Apply GST to this invoice
                            </p>

                            <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed">
                              {!hotel?.gstNumber
                                ? "Hotel GSTIN is not configured. Configure GSTIN in the hotel profile first."
                                : applyGst
                                  ? `GST will be applied using hotel GSTIN ${hotel.gstNumber}.`
                                  : "GST will not be charged on this invoice."}
                            </p>

                            {billingMode === "CORPORATE" &&
                              applyGst &&
                              !companyVerified && (
                                <p className="text-[11px] text-purple-700 mt-1.5 font-medium">
                                  Corporate GST invoice requires verified
                                  company GSTIN.
                                </p>
                              )}
                          </div>
                        </label>
                      </div>
                    </div>
                  </div>
                </div>

                {/* ─── Discount Input ───────────────────────────────────── */}
                <div className="bg-gray-50/80 rounded-xl p-4 border border-gray-100">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs sm:text-sm font-medium text-muted-foreground">
                      Discount
                    </span>
                    {discountAmount > 0 && (
                      <span className="text-xs sm:text-sm font-semibold text-green-600">
                        - ₹{toFixedNumber(discountAmount)}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-[1fr_90px] sm:grid-cols-[1fr_120px] gap-2 sm:gap-3">
                    <input
                      type="number"
                      aria-label="Discount value"
                      min="0"
                      max={discountType === "PERCENTAGE" ? 100 : subTotal}
                      step="0.01"
                      value={discountValue}
                      onChange={(e) => {
                        let value =
                          e.target.value;
                      
                        const numericValue =
                          Number(value || 0);
                      
                        if (numericValue < 0) {
                          value = "0";
                        }
                      
                        if (
                          discountType ===
                            "PERCENTAGE" &&
                          numericValue > 100
                        ) {
                          value = "100";
                        }
                      
                        if (
                          discountType ===
                            "FIXED" &&
                          numericValue > subTotal
                        ) {
                          value =
                            subTotal.toString();
                        }
                      
                        setDiscountValue(value);
                      
                        // Old preview ko immediately stale mark karo.
                        setGeneratedBill(null);
                      
                        setPaymentEntries([]);
                        setNewPaymentAmount("");
                        setNewTransactionId("");
                        setPaymentError(null);
                      }}
                      placeholder={
                        discountType === "PERCENTAGE"
                          ? "Discount %"
                          : "Discount ₹"
                      }
                      className="w-full px-3 py-2 border border-gray-200 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary text-xs sm:text-sm bg-white"
                    />
                    <select
                      aria-label="Discount type"
                      value={discountType}
                      onChange={(e) => {
                        setDiscountType(
                          e.target.value as "PERCENTAGE" | "FIXED",
                        );
                        setDiscountValue("");
                        setPaymentEntries([]);
                        setPaymentError(null);
                      }}
                      className="w-full px-3 py-2 border border-gray-200 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary bg-white text-xs sm:text-sm font-medium"
                    >
                      <option value="PERCENTAGE">%</option>
                      <option value="FIXED">₹</option>
                    </select>
                  </div>
                </div>

                {/* ─── GST Breakup Display ──────────────────────────────── */}
                <div className="rounded-xl border border-gray-200 bg-white overflow-hidden text-xs sm:text-sm">
                  <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-foreground">
                        GST Breakup
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {previewLoading
                          ? "Refreshing GST calculation…"
                          : billReady
                            ? `${gstRate}% total GST • ${getGstTypeLabel(currentBill)}`
                            : "Waiting for automatic calculation…"}
                      </p>
                    </div>
                    {previewLoading && (
                      <div className="flex items-center gap-1.5 text-xs text-primary font-medium">
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      </div>
                    )}
                  </div>

                  <div className="p-4 space-y-1.5">
                    {!billReady || previewLoading ? (
                      <div className="rounded-lg border border-blue-100 bg-blue-50/70 px-3 py-3 text-center">
                        <RefreshCw className="w-4 h-4 text-primary animate-spin mx-auto mb-1" />
                        <p className="text-xs font-medium text-blue-800">
                          {previewLoading
                            ? "Updating GST breakup…"
                            : "GST breakup will appear here automatically."}
                        </p>
                      </div>
                    ) : gstType === "CGST_SGST" ? (
                      <>
                        <div className="flex justify-between py-1">
                          <span className="text-gray-600">
                            CGST ({cgstPercent}%)
                          </span>
                          <span className="font-medium">
                            ₹{toFixedNumber(cgstAmount)}
                          </span>
                        </div>
                        <div className="flex justify-between py-1 border-t border-gray-100">
                          <span className="text-gray-600">
                            SGST ({sgstPercent}%)
                          </span>
                          <span className="font-medium">
                            ₹{toFixedNumber(sgstAmount)}
                          </span>
                        </div>
                        <div className="flex justify-between py-1 border-t border-gray-100 font-semibold">
                          <span>Total GST</span>
                          <span>₹{toFixedNumber(gstAmount)}</span>
                        </div>
                      </>
                    ) : gstType === "IGST" ? (
                      <>
                        <div className="flex justify-between py-1">
                          <span className="text-gray-600">
                            IGST ({igstPercent}%)
                          </span>
                          <span className="font-medium">
                            ₹{toFixedNumber(igstAmount)}
                          </span>
                        </div>
                        <div className="flex justify-between py-1 border-t border-gray-100 font-semibold">
                          <span>Total GST</span>
                          <span>₹{toFixedNumber(gstAmount)}</span>
                        </div>
                      </>
                    ) : (
                      <div className="flex justify-between py-1 text-gray-500">
                        <span>GST</span>
                        <span>Not applicable</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* ─── Grand Totals Breakup ────────────────────────────── */}
                <div className="space-y-2 text-xs sm:text-sm">
                  <div className="flex justify-between py-1.5 border-b border-gray-100">
                    <span className="text-gray-600">
                      Room Charges
                      {billingType === "DAILY" && billingDays > 0 && (
                        <span className="ml-1 text-[11px] text-muted-foreground">
                          ({billingDays} {billingDays === 1 ? "day" : "days"} ×
                          ₹{toFixedNumber(rentPerNight)})
                        </span>
                      )}
                      {billingType === "HOURLY" && billingHours > 0 && (
                        <span className="ml-1 text-[11px] text-muted-foreground">
                          ({billingHours}{" "}
                          {billingHours === 1 ? "hour" : "hours"})
                        </span>
                      )}
                    </span>
                    <span className="font-medium">
                      ₹{toFixedNumber(roomAmount)}
                    </span>
                  </div>

                  {foodAmount > 0 && (
                    <div className="flex justify-between py-1.5 border-b border-gray-100">
                      <span className="text-gray-600">Food Charges</span>
                      <span className="font-medium">
                        ₹{toFixedNumber(foodAmount)}
                      </span>
                    </div>
                  )}

                  {extraChargesList.length > 0 && (
                    <div className="border-b border-gray-100 py-1.5">
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-gray-600 font-medium">
                          Extra Charges
                        </span>
                        <span className="font-medium">
                          ₹{toFixedNumber(extraAmount)}
                        </span>
                      </div>
                      <div className="space-y-0.5 pl-3">
                        {extraChargesList.map((extra, idx) => (
                          <div
                            key={extra.id || idx}
                            className="flex justify-between text-[11px] text-muted-foreground"
                          >
                            <span>
                              {extra.name}
                              {extra.quantity &&
                                extra.quantity > 1 &&
                                ` × ${extra.quantity}`}
                              {extra.reason && ` (${extra.reason})`}
                            </span>
                            <span>
                              ₹{toFixedNumber(extra.total || extra.amount || 0)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex justify-between py-1.5 border-t border-gray-200 pt-2 font-medium">
                    <span className="text-gray-600">Sub Total</span>
                    <span>₹{toFixedNumber(subTotal)}</span>
                  </div>

                  {discountAmount > 0 && (
                    <>
                      <div className="flex justify-between py-1 text-green-600">
                        <span>Discount</span>
                        <span>- ₹{toFixedNumber(discountAmount)}</span>
                      </div>
                      <div className="flex justify-between py-1 text-gray-600">
                        <span>Taxable Amount</span>
                        <span>₹{toFixedNumber(taxableAmount)}</span>
                      </div>
                    </>
                  )}

                  <div className="flex justify-between py-1 text-gray-600">
                    <span>Total GST</span>
                    <span>₹{toFixedNumber(gstAmount)}</span>
                  </div>

                  <div className="flex justify-between py-2.5 border-t-2 border-gray-200 mt-1">
                    <span className="text-base sm:text-lg font-bold text-foreground">
                      Grand Total
                    </span>
                    <span className="text-lg sm:text-xl font-bold text-primary">
                      ₹{toFixedNumber(grandTotal)}
                    </span>
                  </div>

                  {refundDue > 0 && (
                    <div className="flex justify-between py-2 text-amber-700">
                      <span>Refund Due / Excess Advance</span>
                      <span>₹{toFixedNumber(refundDue)}</span>
                    </div>
                  )}
                  {alreadyPaid > 0 && (
                    <div className="flex justify-between py-2 text-green-700 bg-green-50/70 rounded-lg px-3">
                      <span className="flex items-center gap-1.5 font-medium">
                        <Wallet className="w-4 h-4" />
                        Advance Paid
                      </span>
                      <span className="font-semibold">
                        - ₹{toFixedNumber(alreadyPaid)}
                      </span>
                    </div>
                  )}

                  <div
                    className={`flex justify-between py-2 px-3 rounded-lg ${
                      totalDue <= 0 ? "bg-green-50" : "bg-amber-50"
                    }`}
                  >
                    <span
                      className={`font-semibold ${
                        totalDue <= 0 ? "text-green-700" : "text-amber-700"
                      }`}
                    >
                      {totalDue <= 0 ? "✅ Fully Paid" : "Net Payable Now"}
                    </span>
                    <span
                      className={`font-bold ${totalDue <= 0 ? "text-green-700" : "text-amber-700"}`}
                    >
                      ₹{toFixedNumber(totalDue)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Payment Form OR Tie-up Settlement Panel */}
          <div className="space-y-4 sm:space-y-5 lg:sticky lg:top-6">
            {/* Payment Entries List (shared across modes if payments exist) */}
            {paymentEntries.length > 0 && (
              <div className="bg-white rounded-2xl shadow-sm border border-border overflow-hidden">
                <div className="px-4 py-3 bg-gradient-to-r from-green-50 to-white border-b border-border flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-green-600" />
                    <h4 className="font-bold text-foreground text-xs sm:text-sm">
                      Collected Payments
                    </h4>
                  </div>
                  <span className="text-xs sm:text-sm font-bold text-green-600">
                    ₹{toFixedNumber(totalPaid)}
                  </span>
                </div>
                <div className="p-4 space-y-2 max-h-48 overflow-y-auto">
                  {paymentEntries.map((entry, index) => (
                    <div
                      key={index}
                      className={`flex items-center justify-between p-2 rounded-lg border text-xs sm:text-sm ${getPaymentModeColor(
                        entry.mode,
                      )}`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {getPaymentModeIcon(entry.mode)}
                        <div className="truncate">
                          <span className="font-medium">{entry.mode}</span>
                          {entry.transactionId && (
                            <p className="text-[10px] text-muted-foreground truncate max-w-[120px]">
                              ID: {entry.transactionId}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-bold">
                          ₹{toFixedNumber(entry.amount)}
                        </span>
                        <button
                          type="button"
                          aria-label="Remove payment"
                          onClick={() => removePaymentEntry(index)}
                          className="p-1 text-red-500 hover:text-red-700 hover:bg-red-50 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Payment Collection Form (Only for INDIVIDUAL, CORPORATE, and URP) */}
            {!isTieUp && billReady && !isPaymentComplete && (
              <div className="bg-white rounded-2xl shadow-sm border border-border overflow-hidden">
                {/* Header */}
                <div className="px-4 py-3.5 bg-gradient-to-r from-blue-50 to-white border-b border-border">
                  <h4 className="font-bold text-foreground text-xs sm:text-sm flex items-center gap-2">
                    <Plus className="w-4 h-4 text-blue-600" />
                    Add Payment
                  </h4>
                </div>

                <div className="p-4 space-y-4">
                  {/* Remaining Amount */}
                  <div className="rounded-xl border border-blue-100 bg-blue-50/60 px-3 py-2.5 flex items-center justify-between">
                    <span className="text-xs text-blue-700 font-medium">
                      Remaining Amount
                    </span>

                    <span className="text-sm font-bold text-blue-800">
                      ₹{toFixedNumber(remaining)}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {/* PAYMENT MODE */}
                    <select
                      aria-label="Payment Mode"
                      value={newPaymentMode}
                      onChange={(e) => {
                        setNewPaymentMode(
                          e.target.value as typeof newPaymentMode,
                        );
                        setNewPaymentAmount("");
                        setNewTransactionId("");
                        setPaymentError(null);
                      }}
                      className="w-full px-3 py-2.5 border border-gray-200 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary bg-white text-xs sm:text-sm font-medium"
                    >
                      <option value="CASH">💵 Cash</option>

                      <option value="UPI">📱 UPI</option>

                      <option value="CARD">💳 Card</option>

                      <option value="ONLINE">🌐 Online</option>

                      <option value="BANK_TRANSFER">🏛️ Bank Transfer</option>
                    </select>

                    {/* PAYMENT AMOUNT */}
                    <input
                      type="number"
                      aria-label="Payment Amount"
                      value={newPaymentAmount}
                      onChange={(e) => {
                        setNewPaymentAmount(e.target.value);
                        setPaymentError(null);
                      }}
                      className="w-full px-3 py-2.5 border border-gray-200 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary text-xs sm:text-sm bg-white"
                      placeholder={`Amount (Remaining: ₹${toFixedNumber(remaining)})`}
                      min="0"
                      step="0.01"
                    />

                    {/* TRANSACTION ID */}
                    {newPaymentMode !== "CASH" && (
                      <input
                        type="text"
                        aria-label="Transaction ID / UTR"
                        value={newTransactionId}
                        onChange={(e) => {
                          setNewTransactionId(e.target.value);
                          setPaymentError(null);
                        }}
                        className="w-full px-3 py-2.5 border border-gray-200 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary text-xs sm:text-sm bg-white"
                        placeholder={
                          newPaymentMode === "UPI"
                            ? "UPI Transaction ID / UTR"
                            : newPaymentMode === "CARD"
                              ? "Card Approval / Transaction ID"
                              : newPaymentMode === "BANK_TRANSFER"
                                ? "Bank UTR / Transaction ID"
                                : "Online Transaction ID"
                        }
                      />
                    )}

                    {/* ERROR */}
                    {paymentError && (
                      <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2">
                        <p className="text-xs text-red-600 font-medium">
                          {paymentError}
                        </p>
                      </div>
                    )}

                    {/* ADD PARTIAL / CUSTOM AMOUNT */}
                    <button
                      type="button"
                      onClick={addPaymentEntry}
                      disabled={
                        !newPaymentAmount ||
                        !Number.isFinite(Number.parseFloat(newPaymentAmount)) ||
                        Number.parseFloat(newPaymentAmount) <= 0 ||
                        (Number.parseFloat(newPaymentAmount) > remaining &&
                          Math.round(Number.parseFloat(newPaymentAmount)) !==
                            Math.round(remaining))
                      }
                      className="
            w-full
            py-2.5
            bg-primary
            text-white
            rounded-lg
            font-medium
            hover:bg-primary/90
            disabled:opacity-50
            disabled:cursor-not-allowed
            transition-all
            text-xs
            sm:text-sm
            flex
            items-center
            justify-center
            gap-2
            shadow-sm
            focus-visible:outline-none
            focus-visible:ring-2
            focus-visible:ring-primary
          "
                    >
                      <Plus className="w-4 h-4" />
                      Add ₹{newPaymentAmount || "0"}
                    </button>

                    {/* FULL PAYMENT BUTTON */}
                    {remaining > 0.01 && (
                      <button
                        type="button"
                        onClick={handleFullPayment}
                        className={`
              w-full
              py-3
              rounded-xl
              border
              font-semibold
              transition-all
              text-xs
              sm:text-sm
              flex
              items-center
              justify-center
              gap-2
              focus-visible:outline-none
              focus-visible:ring-2

              ${
                newPaymentMode === "CASH"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 focus-visible:ring-emerald-500"
                  : newPaymentMode === "UPI"
                    ? "bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 focus-visible:ring-blue-500"
                    : newPaymentMode === "CARD"
                      ? "bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100 focus-visible:ring-purple-500"
                      : newPaymentMode === "BANK_TRANSFER"
                        ? "bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100 focus-visible:ring-indigo-500"
                        : "bg-cyan-50 text-cyan-700 border-cyan-200 hover:bg-cyan-100 focus-visible:ring-cyan-500"
              }
            `}
                      >
                        {getPaymentModeIcon(newPaymentMode)}

                        <span>
                          Pay ₹{toFixedNumber(remaining)} in Full{" "}
                          {newPaymentMode === "BANK_TRANSFER"
                            ? "Bank Transfer"
                            : newPaymentMode === "ONLINE"
                              ? "Online"
                              : newPaymentMode}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* PAYMENT PENDING */}
                  {!isPaymentComplete && remaining > 0.01 && (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2.5 text-xs">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />

                      <div>
                        <p className="font-semibold text-amber-800">
                          Payment Pending
                        </p>

                        <p className="text-amber-700 text-[11px] mt-0.5">
                          ₹{toFixedNumber(remaining)} is still pending. You can
                          pay it using UPI, Card, Cash, Online, Bank Transfer or
                          split between multiple payment methods.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Tie-Up Settlement Panel (Replaces payment form for TIE_UP mode) */}
            {isTieUp && billReady && (
              <div className="bg-white rounded-2xl shadow-sm border-2 border-purple-200 overflow-hidden">
                <div className="px-4 py-3.5 bg-gradient-to-r from-purple-100 to-purple-50 border-b border-purple-200 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-purple-700" />
                  <h4 className="font-bold text-purple-900 text-xs sm:text-sm">
                    Tie-up Settlement Panel
                  </h4>
                </div>
                <div className="p-4 space-y-3">
                  <div className="flex items-start gap-2 rounded-lg bg-purple-50 border border-purple-100 p-2.5 text-xs text-purple-800">
                    <AlertTriangle className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                    <p className="leading-snug">
                      No payment is collected at checkout. This bill settles
                      periodically via company corporate billing.
                    </p>
                  </div>

                  <div className="space-y-2 text-xs sm:text-sm">
                    <div className="flex justify-between items-center">
                      <span className="text-muted-foreground">Company</span>
                      <span className="font-semibold text-purple-950 text-right truncate max-w-[180px]">
                        {tieUpCompanyName}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-muted-foreground">GSTIN</span>
                      <span className="font-mono font-semibold text-purple-950">
                        {companyGstin || "—"}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-muted-foreground">
                        Billing Cycle
                      </span>
                      <span className="font-semibold text-purple-950">
                        {companyBillingCycle} days
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-muted-foreground">
                        Invoice Amount
                      </span>
                      <span className="font-bold text-purple-950">
                        ₹{toFixedNumber(grandTotal)}
                      </span>
                    </div>
                    {alreadyPaid > 0 && (
                      <div className="flex justify-between items-center text-green-600">
                        <span>Advance Paid</span>
                        <span className="font-semibold">
                          ₹{toFixedNumber(alreadyPaid)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between items-center">
                      <span className="text-muted-foreground">Due Date</span>
                      <span className="font-semibold text-purple-950">
                        {formatDate(tieUpDueDate)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center pt-2 border-t border-purple-100">
                      <span className="text-muted-foreground">
                        Settlement Status
                      </span>
                      <select
                        aria-label="Settlement Status"
                        value={settlementStatus}
                        onChange={(e) =>
                          setSettlementStatus(
                            e.target.value as SettlementStatus,
                          )
                        }
                        className="px-2 py-1 border border-purple-200 rounded-lg text-xs font-semibold bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                      >
                        <option value="PENDING">PENDING</option>
                        <option value="PARTIAL">PARTIAL</option>
                        <option value="RECEIVED">RECEIVED</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {!billReady && (
              <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4 text-xs sm:text-sm text-blue-800">
                <div className="flex items-center gap-2 font-semibold">
                  <RefreshCw className="w-4 h-4 animate-spin text-primary" />
                  Calculating bill automatically…
                </div>
                <p className="text-[11px] mt-1 text-blue-700">
                  Payment and checkout controls will activate once calculations
                  are returned.
                </p>
              </div>
            )}

            {/* Action Buttons: Full width on mobile */}
            <div className="flex flex-col gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleCheckOut}
                disabled={!canCheckout || isActionPending("handleCheckOut")}
                className={`w-full h-12 sm:h-13 rounded-xl font-semibold transition-all shadow-sm hover:shadow-md disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 text-sm sm:text-base focus-visible:outline-none focus-visible:ring-2 ${
                  isTieUp
                    ? "bg-purple-600 hover:bg-purple-700 text-white focus-visible:ring-purple-600"
                    : isCorporateMode
                      ? "bg-indigo-600 hover:bg-indigo-700 text-white focus-visible:ring-indigo-600"
                      : "bg-yellow-600 hover:bg-yellow-700 text-white focus-visible:ring-yellow-600"
                }`}
              >
                {isGeneratingBill || previewLoading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Processing Check-Out…</span>
                  </>
                ) : isTieUp ? (
                  <>
                    <Building2 className="w-4 h-4" />
                    <span>
                      {isEarlyCheckout
                        ? "Early Checkout · Tie-Up"
                        : "Checkout · Tie-Up"}
                    </span>
                  </>
                ) : isCorporateMode ? (
                  <>
                    <Building2 className="w-4 h-4" />
                    <span>
                      {isEarlyCheckout
                        ? "Early Checkout · Corporate"
                        : "Checkout · Corporate"}
                    </span>
                  </>
                ) : (
                  <>
                    <LogOut className="w-4 h-4" />

                    <span>
                      {isEarlyCheckout
                        ? "Proceed with Early Checkout"
                        : "Proceed to Check-Out"}
                    </span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  resetPaymentForm();
                  goBack();
                }}
                disabled={isGeneratingBill}
                className="w-full h-12 sm:h-13 bg-white border border-border hover:bg-gray-50 rounded-xl font-semibold text-sm sm:text-base transition-colors disabled:opacity-50 text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary shadow-sm hover:shadow-md"
              >
                Cancel
              </button>
            </div>

            {/* GST Rules Callout */}
            <div className="rounded-2xl border border-red-200 bg-red-50/70 p-4 text-xs">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
                <div className="space-y-1">
                  <p className="font-bold text-red-800">
                    GST Calculation Rules
                  </p>
                  <p className="text-red-700 text-[11px] leading-relaxed">
                    • Room rate ≤ ₹7,500 / unit / day → 5% GST
                    <br />
                    • Room rate &gt; ₹7,500 / unit / day → 18% GST
                    <br />
                    • Intra-state = CGST + SGST; Inter-state = IGST
                    <br />• Place of supply is the property location.
                  </p>
                </div>
              </div>
            </div>
{/* Billing Calculation Guide */}
<div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-xs">
  <div className="flex items-start gap-2.5">
    <Receipt className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />

    <div className="space-y-2">
      <div>
        <p className="font-bold text-blue-900">
          How Final Amount is Calculated
        </p>

        <p className="text-blue-700 text-[11px] leading-relaxed mt-0.5">
          Discount is applied before GST. Advance payment is deducted only after
          the final invoice total is calculated.
        </p>
      </div>

      <div className="rounded-xl border border-blue-100 bg-white/80 p-3 space-y-1.5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-gray-600">
            1. Room + Food + Extras
          </span>
          <span className="font-semibold text-gray-900">
            = ₹{toFixedNumber(subTotal)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-gray-600">
            2. Apply Discount
          </span>
          <span className="font-semibold text-green-700">
            − ₹{toFixedNumber(discountAmount)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-gray-600">
            3. Taxable Amount
          </span>
          <span className="font-semibold text-gray-900">
            = ₹{toFixedNumber(taxableAmount)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-gray-600">
            4. Add GST
          </span>
          <span className="font-semibold text-blue-700">
            + ₹{toFixedNumber(gstAmount)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-blue-100 pt-1.5">
          <span className="font-semibold text-gray-700">
            5. Final Invoice
          </span>
          <span className="font-bold text-blue-900">
            = ₹{toFixedNumber(grandTotal)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-gray-600">
            6. Advance Already Paid
          </span>
          <span className="font-semibold text-green-700">
            − ₹{toFixedNumber(alreadyPaid)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-blue-100 pt-1.5">
          <span className="font-bold text-gray-900">
            Amount to Collect Now
          </span>
          <span className="font-bold text-amber-700">
            = ₹{toFixedNumber(totalDue)}
          </span>
        </div>
      </div>

      <div className="rounded-lg bg-blue-100/70 px-3 py-2 text-[11px] text-blue-800 leading-relaxed">
        <b>Current Example:</b>{" "}
        ₹{toFixedNumber(subTotal)} subtotal
        {discountAmount > 0 && (
          <>
            {" "}
            −{" "}
            {discountType === "PERCENTAGE"
              ? `${Number(discountValue || 0)}% discount`
              : "fixed discount"}{" "}
            (₹{toFixedNumber(discountAmount)})
            {" "} = ₹{toFixedNumber(taxableAmount)} taxable amount.
          </>
        )}

        {discountAmount <= 0 && (
          <> = ₹{toFixedNumber(taxableAmount)} taxable amount.</>
        )}

        {gstAmount > 0 ? (
          <>
            {" "}
            GST {gstRate > 0 ? `(${gstRate}%)` : ""} = ₹
            {toFixedNumber(gstAmount)}, so Grand Total = ₹
            {toFixedNumber(grandTotal)}.
          </>
        ) : (
          <> No GST applied, so Grand Total = ₹{toFixedNumber(grandTotal)}.</>
        )}

        {alreadyPaid > 0 ? (
          <>
            {" "}
            Advance ₹{toFixedNumber(alreadyPaid)} already paid, so only{" "}
            <b>₹{toFixedNumber(totalDue)}</b> remains payable.
          </>
        ) : (
          <>
            {" "}
            No advance paid, so <b>₹{toFixedNumber(totalDue)}</b> remains payable.
          </>
        )}
      </div>
    </div>
  </div>
</div>
          </div>
        </div>
      </div>

      {/* Extra Charges Modal */}
      <ExtraChargesModal
        isOpen={isExtraModalOpen}
        onClose={() => {
          setIsExtraModalOpen(false);
          refreshBillPreview();
        }}
        existingExtras={extraCharges}
        onAdd={handleAddExtra}
        onRemove={handleRemoveExtra}
        onUpdate={handleUpdateExtra}
        onSave={(extras) => {
          setExtraCharges(extras);
          setIsExtraModalOpen(false);
          refreshBillPreview();
        }}
      />

      {/* Food & GST Modal */}
      <FoodGstModal
        isOpen={isFoodGstModalOpen}
        onClose={() => setIsFoodGstModalOpen(false)}
        kitchenOrders={kitchenOrders}
        foodAmount={foodAmount}
        gstType={gstType}
        gstPercent={gstRate}
        gstAmount={gstAmount}
        cgstPercent={cgstPercent}
        cgstAmount={cgstAmount}
        sgstPercent={sgstPercent}
        sgstAmount={sgstAmount}
        igstPercent={igstPercent}
        igstAmount={igstAmount}
        taxableAmount={taxableAmount}
        grandTotal={grandTotal}
      />

      {/* Invoice Modal */}
      <InvoiceModel
        open={isBillModalOpen}
        onClose={() => {
          setIsBillModalOpen(false);
          goBack();
        }}
        booking={
          booking
            ? {
                ...booking,
                bill: generatedBill || booking.bill || null,
              }
            : null
        }
        customer={getCustomer(booking)}
        room={getRoom(booking)}
        formatDateTime={(d) => {
          if (!d) return "N/A";
          const date = new Date(d);
          if (Number.isNaN(date.getTime())) return "N/A";
          return date.toLocaleString("en-IN", {
            timeZone: "Asia/Kolkata",
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
          });
        }}
      />
    </div>
  );
}
