import {
  getBookingBillingDays,
  computeHourlyBillingHours,
  isEarlyDeparture,
} from "@/lib/stay-billing";
import { asArray } from "@/lib/data";
import { CreditCard, PlusCircle, Printer, Receipt, X } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

const FALLBACK_HOTEL_LOGO =
  "https://previews.123rf.com/images/yupiramos/yupiramos1807/yupiramos180705581/104524263-hotel-building-facade-with-trees-vector-illustration-black-and-white.jpg";

// ─────────────────────────────────────────────────────────────
// PRINT CSS  (rewritten for multi-page safety)
// ─────────────────────────────────────────────────────────────

const PRINT_CSS = `
@media print {
  /* margin 0 removes the browser's date / title / URL header & footer */
  @page {
    size: A4;
    margin: 0;
  }

  html, body {
    background: #fff !important;
    height: auto !important;
    min-height: 0 !important;
    overflow: visible !important;
    margin: 0 !important;
    padding: 0 !important;
  }

  /* Hide everything on the page */
  body * {
    visibility: hidden !important;
  }

  /* Show only the invoice portal and its children */
  #invoice-print-portal,
  #invoice-print-portal * {
    visibility: visible !important;
  }

  /* Reset portal positioning */
  #invoice-print-portal {
    position: absolute !important;
    left: 0 !important;
    top: 0 !important;
    right: 0 !important;
    width: 100% !important;
    height: auto !important;
    display: block !important;
    padding: 0 !important;
    margin: 0 !important;
    background: #fff !important;
    backdrop-filter: none !important;
    z-index: 9999 !important;
  }

  /* Remove modal fixed positioning for print */
  #invoice-print-portal .invoice-modal-wrapper {
    position: static !important;
    display: block !important;
    inset: auto !important;
    background: transparent !important;
    backdrop-filter: none !important;
    padding: 0 !important;
    margin: 0 !important;
    width: 100% !important;
    height: auto !important;
    max-height: none !important;
    overflow: visible !important;
    box-shadow: none !important;
  }

  #invoice-print-portal .invoice-modal {
    position: static !important;
    display: block !important;
    width: 100% !important;
    max-width: none !important;
    max-height: none !important;
    height: auto !important;
    overflow: visible !important;
    box-shadow: none !important;
    border-radius: 0 !important;
    border: none !important;
    margin: 0 !important;
    padding: 0 !important;
  }

  #invoice-print-portal .invoice-scroll {
    display: block !important;
    overflow: visible !important;
    max-height: none !important;
    height: auto !important;
    flex: none !important;
  }

  #invoice-print-area {
    padding: 12mm 10mm !important;
    margin: 0 !important;
    height: auto !important;
    overflow: visible !important;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }

  /* Avoid breaking rows / blocks awkwardly */
  #invoice-print-area table { page-break-inside: auto; }
  #invoice-print-area thead { display: table-header-group; }
  #invoice-print-area tfoot { display: table-footer-group; }
  #invoice-print-area tr,
  #invoice-print-area td,
  #invoice-print-area th { page-break-inside: avoid; }

  #invoice-print-area .no-print,
  #invoice-print-area .print\\:hidden {
    display: none !important;
  }
}
`;

// ─────────────────────────────────────────────────────────────
// TYPES (unchanged)
// ─────────────────────────────────────────────────────────────

export interface ExtraCharge {
  id?: string;
  _id?: string;
  name: string;
  amount: number;
  reason?: string;
  quantity?: number;
  total?: number;
  category?: string;
  isCustom?: boolean;
}

export interface BillPaymentDetail {
  mode: string;
  amount: number;
  transactionId?: string;
  date?: string;
}

export interface CompanyGst {
  gstin?: string;
  legalName?: string;
  tradeName?: string;
  state?: string;
  stateCode?: string;
  verificationStatus?: string;
}

export interface GstBreakup {
  enabled?: boolean;
  type?: "NONE" | "CGST_SGST" | "IGST" | string;
  totalPercent?: number;
  totalAmount?: number;
  cgst?: { percent: number; amount: number };
  sgst?: { percent: number; amount: number };
  igst?: { percent: number; amount: number };
}

export interface Bill {
  bookingType?: "DAILY" | "HOURLY";
  billingDays?: number;
  billingHours?: number;
  roomRatePerDay?: number;
  roomRatePerHour?: number;
  billingCutoffTime?: string;
  checkInDate?: string;
  checkOutDate?: string;
  actualCheckIn?: string | null;
  actualCheckOut?: string | null;
  checkoutType?: "EARLY" | "NORMAL";
  isEarlyCheckout?: boolean;
  refundDue?: number;

  _id?: string;
  bill_id?: string;
  billNumber?: string;
  booking_id?: string;
  bookingNumber?: string;
  branch_id?: string;
  hotel_id?: string;
  room_id?: string;
  customer_id?: string;
  roomAmount?: number;
  foodAmount?: number;
  extraAmount?: number;
  extras?: ExtraCharge[];
  discount?: number;
  discountType?: "PERCENTAGE" | "FIXED" | string;
  discountAmount?: number;
  subTotal?: number;
  taxableAmount?: number;
  grandTotal?: number;
  paidAmount?: number;
  pendingAmount?: number;
  paymentStatus?: "PENDING" | "PARTIAL" | "PAID" | string;
  billStatus?: "GENERATED" | "PAID" | string;
  paymentMode?: string;
  paymentDetails?: BillPaymentDetail[];
  grossTotalAmount?: number;
  advancePaidAmount?: number;
  totalPayableAmount?: number;
  settlementPaidAmount?: number;
  currentBalanceAmount?: number;
  gstPercent?: number;
  gstAmount?: number;
  gstType?: "NONE" | "CGST_SGST" | "IGST" | string;
  gstBreakup?: GstBreakup;
  isGstInvoice?: boolean;
  cgstPercent?: number;
  cgstAmount?: number;
  sgstPercent?: number;
  sgstAmount?: number;
  igstPercent?: number;
  igstAmount?: number;
  billingMode?: "INDIVIDUAL" | "CORPORATE" | "TIE_UP" | "URP" | string;
  billingType?: "INDIVIDUAL" | "CORPORATE" | "TIE_UP" | string;
  customerBillingType?: "INDIVIDUAL" | "CORPORATE" | string;
  companyGst?: CompanyGst;
  companyGstin?: string;
  companyLegalName?: string;
  companyTradeName?: string;
  companyState?: string;
  companyStateCode?: string;
  customerGstin?: string;
  customerLegalName?: string;
  customerTradeName?: string;
  customerGstState?: string;
  customerGstStateCode?: string;
  customerGstVerificationStatus?: string;
  gstVerificationStatus?: string;
  companyBillingCycle?: number | null;
  billingDueDate?: string | null;
  settlementStatus?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Billing {
  bookingType?: "DAILY" | "HOURLY" | string;
  billingDays?: number;
  billingHours?: number;
  ratePerNight?: number;
  hourlyRate?: number;
  roomAmount?: number;
  billingCutoffTime?: string;
  actualCheckIn?: string | null;
  actualCheckOut?: string | null;
  billingType?: string;
}

export interface InvoiceCustomer {
  gstin?: string;
  _id?: string;
  customer_id?: string;
  name?: string;
  mobile?: string;
  email?: string;
  address?: string;
  gender?: string;
  companyName?: string;
  gstNumber?: string;
  idProofType?: string;
  idProofNumber?: string;
  idProofImage?: string;
  state?: string;
  stateCode?: string;
}

export interface InvoiceRoom {
  _id?: string;
  room_id?: string;
  roomNumber?: string;
  roomType?: string;
  floor?: number;
  capacity?: number;
  rentPerNight?: number;
  hourlyRate?: number | null;
  status?: string;
}

interface InvoiceCompany {
  name?: string;
  companyName?: string;
  legalName?: string;
  tradeName?: string;
  gstin?: string;
  gstNumber?: string;
}

export interface InvoiceBooking {
  narrations?: Array<{ title: string; type: "FREE" | "CHARGEABLE" }>;
  billingDays?: number;
  _id?: string;
  booking_id?: string;
  bookingNumber?: string;
  invoiceNumber?: string;
  bookingType?: "DAILY" | "HOURLY" | string;
  bookingSource?: string;
  bookingStatus?: string;
  checkInDate?: string;
  checkOutDate?: string;
  actualCheckIn?: string | null;
  actualCheckOut?: string | null;
  adults?: number;
  children?: number;
  totalAmount?: number;
  paidAmount?: number;
  pendingAmount?: number;
  paymentStatus?: string;
  totalFoodAmount?: number;
  remarks?: string;
  bill?: Bill | null;
  billing?: Billing | null;
  customer?: InvoiceCustomer | string;
  room?: InvoiceRoom | string;
  companyId?: string | InvoiceCompany | null;
  company?: InvoiceCompany | null;
  customerName?: string;
  customerMobile?: string;
  customerEmail?: string;
  customerAddress?: string;
  customerGender?: string;
  customerGstNumber?: string;
  customerCompanyLegalName?: string;
  customerCompanyTradeName?: string;
  customerIdProofType?: string;
  customerIdProofNumber?: string;
  customerIdProofImage?: string;
  customerState?: string;
  customerStateCode?: string;
  roomNumber?: string;
  roomType?: string;
  roomFloor?: number;
  roomCapacity?: number;
  roomRentPerNight?: number;
  roomHourlyRate?: number | null;
  billNumber?: string;
  billStatus?: string;
  bill_id?: string;
  createdAt?: string;
}

export interface HotelInfo {
  name: string;
  address: string;
  phone: string;
  regName: string;
  gstNo: string;
  logo?: string;
  branchName?: string;
  city?: string;
  state?: string;
  country?: string;
  stateCode?: string;
}

export interface InvoiceModelProps {
  open: boolean;
  onClose: () => void;
  booking: InvoiceBooking | null;
  customer?: InvoiceCustomer | null;
  room?: InvoiceRoom | null;
  hotelInfo?: HotelInfo;
  formatDateTime?: (dateString?: string | null) => string;
}

// ─────────────────────────────────────────────────────────────
// LOCAL STORAGE
// ─────────────────────────────────────────────────────────────

function getFromLocal(key: string, fallback = ""): string {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function buildHotelInfoFromLocal(): HotelInfo {
  const name =
    getFromLocal("hotel-name") || getFromLocal("branch-name") || "Hotel";
  const branchName = getFromLocal("branch-name") || "";
  const city = getFromLocal("hotel-city");
  const state = getFromLocal("hotel-state");
  const country = getFromLocal("hotel-country") || "India";
  const stateCode = getFromLocal("hotel-state-code");
  const address = [city, state, country].filter(Boolean).join(", ");

  return {
    name,
    branchName,
    city,
    state,
    country,
    stateCode,
    address,
    phone: getFromLocal("hotel-phone") || getFromLocal("branch-phone") || "",
    regName: name,
    gstNo: getFromLocal("hotel-gst") || "",
    logo: getFromLocal("hotel-logo") || "",
  };
}

// ─────────────────────────────────────────────────────────────
// RESOLVERS
// ─────────────────────────────────────────────────────────────

function resolveCustomer(
  booking: InvoiceBooking,
  propCustomer?: InvoiceCustomer | null,
): InvoiceCustomer {
  if (propCustomer && (propCustomer.name || propCustomer.mobile)) {
    return propCustomer;
  }

  const nested = booking.customer;

  if (nested && typeof nested === "object") {
    return {
      _id: nested._id || nested.customer_id,
      customer_id: nested.customer_id || nested._id,
      name: nested.name || booking.customerName || "",
      mobile: nested.mobile || booking.customerMobile || "",
      email: nested.email || booking.customerEmail || "",
      address: nested.address || booking.customerAddress || "",
      gender: nested.gender || booking.customerGender || "",
      companyName:
        nested.companyName ||
        booking.customerCompanyLegalName ||
        booking.customerCompanyTradeName ||
        "",
      gstNumber:
        nested.gstNumber || nested.gstin || booking.customerGstNumber || "",
      idProofType: nested.idProofType || booking.customerIdProofType || "",
      idProofNumber:
        nested.idProofNumber || booking.customerIdProofNumber || "",
      idProofImage: nested.idProofImage || booking.customerIdProofImage || "",
      state: nested.state || booking.customerState || "",
      stateCode: nested.stateCode || booking.customerStateCode || "",
    };
  }

  return {
    name: booking.customerName || "",
    mobile: booking.customerMobile || "",
    email: booking.customerEmail || "",
    address: booking.customerAddress || "",
    gender: booking.customerGender || "",
    companyName:
      booking.customerCompanyLegalName ||
      booking.customerCompanyTradeName ||
      "",
    gstNumber: booking.customerGstNumber || "",
    idProofType: booking.customerIdProofType || "",
    idProofNumber: booking.customerIdProofNumber || "",
    idProofImage: booking.customerIdProofImage || "",
    state: booking.customerState || "",
    stateCode: booking.customerStateCode || "",
  };
}

function resolveRoom(
  booking: InvoiceBooking,
  propRoom?: InvoiceRoom | null,
): InvoiceRoom {
  if (propRoom && (propRoom.roomNumber || propRoom.roomType)) {
    return propRoom;
  }

  const nested = booking.room;

  if (nested && typeof nested === "object") {
    return {
      _id: nested._id || nested.room_id,
      room_id: nested.room_id || nested._id,
      roomNumber: nested.roomNumber || booking.roomNumber || "",
      roomType: nested.roomType || booking.roomType || "",
      floor: nested.floor ?? booking.roomFloor,
      capacity: nested.capacity ?? booking.roomCapacity,
      rentPerNight:
        nested.rentPerNight ?? booking.roomRentPerNight ?? undefined,
      hourlyRate: nested.hourlyRate ?? booking.roomHourlyRate ?? null,
      status: nested.status,
    };
  }

  return {
    roomNumber: booking.roomNumber || "",
    roomType: booking.roomType || "",
    floor: booking.roomFloor,
    capacity: booking.roomCapacity,
    rentPerNight: booking.roomRentPerNight,
    hourlyRate: booking.roomHourlyRate ?? null,
  };
}

function resolveCompany(booking: InvoiceBooking): {
  name?: string;
  gstin?: string;
} {
  const company =
    (booking.company && typeof booking.company === "object"
      ? booking.company
      : null) ||
    (booking.companyId && typeof booking.companyId === "object"
      ? booking.companyId
      : null);

  const bill = booking.bill;
  const billCompany = bill?.companyGst;

  return {
    name:
      company?.name ||
      company?.companyName ||
      company?.legalName ||
      company?.tradeName ||
      billCompany?.legalName ||
      billCompany?.tradeName ||
      bill?.companyLegalName ||
      bill?.companyTradeName ||
      "",
    gstin:
      company?.gstin ||
      company?.gstNumber ||
      billCompany?.gstin ||
      bill?.companyGstin ||
      "",
  };
}

// ─────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────

const defaultFormatDateTime = (dateString?: string | null): string => {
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

const formatDateOnly = (dateString?: string | null): string => {
  if (!dateString) return "N/A";
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "N/A";
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const round2 = (amount: number | undefined | null): number => {
  const value = Number(amount || 0);
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
};

const formatMoney = (amount: number | undefined | null): string => {
  const value = round2(amount);
  return value.toLocaleString("en-IN", {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  });
};

const getOverpayment = (bill: Bill | null | undefined): number => {
  if (!bill) return 0;
  return Math.max(
    0,
    round2(Number(bill.paidAmount || 0) - Number(bill.grandTotal || 0)),
  );
};

const getPaymentStatusColor = (status?: string): string => {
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

const getModeEmoji = (mode?: string): string => {
  switch (mode) {
    case "CASH":
      return "💵 ";
    case "UPI":
      return "📱 ";
    case "CARD":
      return "💳 ";
    case "ONLINE":
      return "🌐 ";
    case "BANK_TRANSFER":
      return "🏦 ";
    case "ADVANCE":
      return "📌 ";
    default:
      return "";
  }
};

// ─────────────────────────────────────────────────────────────
// COMPONENT
// ─────────────────────────────────────────────────────────────

export default function InvoiceModel({
  open,
  onClose,
  booking,
  customer: propCustomer,
  room: propRoom,
  hotelInfo: propHotelInfo,
  formatDateTime = defaultFormatDateTime,
}: InvoiceModelProps) {
  const [portalNode, setPortalNode] = useState<HTMLElement | null>(null);

  // Create (or reuse) the print portal element and inject print CSS
  useEffect(() => {
    let styleEl = document.getElementById(
      "invoice-print-style",
    ) as HTMLStyleElement | null;

    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = "invoice-print-style";
      document.head.appendChild(styleEl);
    }
    // always refresh so CSS changes apply (also during hot reload)
    styleEl.textContent = PRINT_CSS;

    let node = document.getElementById(
      "invoice-print-portal",
    ) as HTMLElement | null;

    if (!node) {
      node = document.createElement("div");
      node.id = "invoice-print-portal";
      document.body.appendChild(node);
    }

    setPortalNode(node);

    return () => {
      // keep node for reuse
    };
  }, []);

  // Lock body scroll when modal is open
  useEffect(() => {
    if (!open) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = original;
    };
  }, [open]);

  const hotelInfo = useMemo(() => {
    const fromLocal = buildHotelInfoFromLocal();
    if (!propHotelInfo) return fromLocal;

    return {
      name: propHotelInfo.name || fromLocal.name,
      branchName: propHotelInfo.branchName || fromLocal.branchName,
      city: propHotelInfo.city || fromLocal.city,
      state: propHotelInfo.state || fromLocal.state,
      country: propHotelInfo.country || fromLocal.country,
      stateCode: propHotelInfo.stateCode || fromLocal.stateCode,
      address: propHotelInfo.address || fromLocal.address,
      phone: propHotelInfo.phone || fromLocal.phone,
      regName: propHotelInfo.regName || fromLocal.regName || fromLocal.name,
      gstNo: propHotelInfo.gstNo || fromLocal.gstNo,
      logo: propHotelInfo.logo || fromLocal.logo,
    };
  }, [propHotelInfo]);

  if (!open || !booking || !portalNode) {
    return null;
  }

  const customer = resolveCustomer(booking, propCustomer);
  const room = resolveRoom(booking, propRoom);
  const company = resolveCompany(booking);
  const bill = booking.bill || null;
  const billing = booking.billing || null;

  const isHourly =
    bill?.bookingType === "HOURLY" ||
    booking.bookingType === "HOURLY" ||
    billing?.bookingType === "HOURLY";
  const actualCheckIn =
    bill?.actualCheckIn ||
    booking.actualCheckIn ||
    billing?.actualCheckIn ||
    null;
  const actualCheckOut =
    bill?.actualCheckOut ||
    booking.actualCheckOut ||
    billing?.actualCheckOut ||
    null;
  const plannedCheckIn = bill?.checkInDate || booking.checkInDate;
  const plannedCheckOut = bill?.checkOutDate || booking.checkOutDate;
  const displayCheckIn = actualCheckIn || plannedCheckIn;
  const displayCheckOut = actualCheckOut || plannedCheckOut;
  const nights = isHourly
    ? 0
    : bill?.billingDays ||
      booking.billingDays ||
      billing?.billingDays ||
      getBookingBillingDays(booking);
  const hours = isHourly
    ? String(
        bill?.billingHours ||
          billing?.billingHours ||
          computeHourlyBillingHours(
            displayCheckIn || null,
            displayCheckOut || "",
          ),
      )
    : "—";
  const isEarlyCheckout =
    bill?.isEarlyCheckout ?? isEarlyDeparture({ ...booking, actualCheckOut });

  const gstPercent = round2(bill?.gstPercent || 0);
  const gstAmount = round2(bill?.gstAmount || 0);
  const gstType = bill?.gstType || "NONE";

  const cgstPercent = round2(
    bill?.cgstPercent ?? (gstType === "CGST_SGST" ? gstPercent / 2 : 0),
  );
  const cgstAmount = round2(
    bill?.cgstAmount ?? (gstType === "CGST_SGST" ? gstAmount / 2 : 0),
  );
  const sgstPercent = round2(
    bill?.sgstPercent ?? (gstType === "CGST_SGST" ? gstPercent / 2 : 0),
  );
  const sgstAmount = round2(
    bill?.sgstAmount ?? (gstType === "CGST_SGST" ? gstAmount - cgstAmount : 0),
  );
  const igstPercent = round2(
    bill?.igstPercent ?? (gstType === "IGST" ? gstPercent : 0),
  );
  const igstAmount = round2(
    bill?.igstAmount ?? (gstType === "IGST" ? gstAmount : 0),
  );

  const guestName = customer.name || "N/A";
  const guestMobile = customer.mobile || "N/A";
  const guestCompany =
    customer.companyName ||
    company.name ||
    bill?.companyLegalName ||
    bill?.companyTradeName ||
    "";

  const guestGst =
    customer.gstNumber || company.gstin || bill?.companyGstin || "";

  const invoiceNo =
    booking.invoiceNumber || bill?.billNumber || booking.bookingNumber || "—";

  const roomAmount = round2(bill?.roomAmount ?? booking.totalAmount ?? 0);
  const foodAmount = round2(bill?.foodAmount ?? booking.totalFoodAmount ?? 0);

  const extras: ExtraCharge[] = asArray(bill?.extras);
  const hasExtras = extras.length > 0;

  const totalExtra = round2(
    extras.reduce(
      (sum, extra) => sum + Number(extra.total ?? extra.amount ?? 0),
      0,
    ),
  );

  const subTotal = round2(
    bill?.subTotal ?? roomAmount + foodAmount + totalExtra,
  );

  const discountAmount = round2(bill?.discountAmount || 0);
  const discountPercent =
    bill?.discountType === "PERCENTAGE" ? round2(bill?.discount || 0) : 0;

  const grandTotal = round2(
    bill?.grossTotalAmount ??
      bill?.grandTotal ??
      subTotal - discountAmount + gstAmount,
  );

  const paymentDetails = Array.isArray(bill?.paymentDetails)
    ? bill!.paymentDetails!
    : [];

  const fallbackAdvancePaid = round2(
    paymentDetails.reduce((sum, payment) => {
      const mode = String(payment?.mode || "").toUpperCase();
      const transactionId = String(payment?.transactionId || "").toUpperCase();
      const isAdvance =
        mode === "ADVANCE" || transactionId === "PREVIOUS_ADVANCE";
      return isAdvance ? sum + Math.max(0, Number(payment?.amount || 0)) : sum;
    }, 0),
  );

  const advancePaidAmount = round2(
    bill?.advancePaidAmount ?? fallbackAdvancePaid,
  );

  const fallbackSettlementPaid = round2(
    paymentDetails.reduce((sum, payment) => {
      const mode = String(payment?.mode || "").toUpperCase();
      const transactionId = String(payment?.transactionId || "").toUpperCase();
      const isAdvance =
        mode === "ADVANCE" || transactionId === "PREVIOUS_ADVANCE";
      return !isAdvance ? sum + Math.max(0, Number(payment?.amount || 0)) : sum;
    }, 0),
  );

  const settlementPaidAmount = round2(
    bill?.settlementPaidAmount ?? fallbackSettlementPaid,
  );

  const totalPayableAmount = round2(
    bill?.totalPayableAmount ?? Math.max(0, grandTotal - advancePaidAmount),
  );

  const currentBalanceAmount = round2(
    bill?.currentBalanceAmount ??
      bill?.pendingAmount ??
      Math.max(0, totalPayableAmount - settlementPaidAmount),
  );

  const paidAmount = round2(
    bill?.paidAmount ?? advancePaidAmount + settlementPaidAmount,
  );

  const refundDue = round2(
    bill?.refundDue ?? Math.max(0, paidAmount - grandTotal),
  );

  const tariff = isHourly
    ? ((bill?.roomRatePerHour || billing?.hourlyRate) ??
      room.hourlyRate ??
      booking.roomHourlyRate ??
      "—")
    : ((bill?.roomRatePerDay || billing?.ratePerNight) ??
      room.rentPerNight ??
      booking.roomRentPerNight ??
      (nights > 0 ? round2(roomAmount / nights) : roomAmount));

  const paymentModeLabel =
    bill?.paymentMode === "SPLIT" ? "Split Payment" : bill?.paymentMode || "—";

  const hasPaymentBreakdown = paymentDetails.length > 0;

  const handleLogoError = (
    event: React.SyntheticEvent<HTMLImageElement, Event>,
  ) => {
    const image = event.currentTarget;
    if (image.dataset.fallbackApplied === "true") return;
    image.dataset.fallbackApplied = "true";
    image.src = FALLBACK_HOTEL_LOGO;
  };

  const modalContent = (
    <div className="invoice-modal-wrapper fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="invoice-modal bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* HEADER */}
        <div className="flex-shrink-0 bg-card border-b border-border px-6 py-3 flex justify-between items-center rounded-t-xl print:hidden">
          <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
            <Receipt className="w-5 h-5" />
            Hotel Invoice
          </h2>
          <button
            onClick={onClose}
            type="button"
            className="p-1 hover:bg-gray-100 rounded-lg transition-all"
          >
            <X className="w-5 h-5 text-muted-foreground" />
          </button>
        </div>

        {/* SCROLLABLE BODY */}
        <div className="invoice-scroll flex-1 min-h-0 overflow-y-auto">
          <div
            id="invoice-print-area"
            className="px-6 pt-5 pb-4 bg-white text-black"
          >
            <p className="text-center text-xs tracking-[0.3em] text-gray-500 mb-2">
              INVOICE
            </p>

            {/* HOTEL HEADER */}
            <div className="flex items-stretch border border-black mb-3 overflow-hidden">
              <div className="w-[50%] min-w-[100px] max-w-[180px] flex items-center justify-center p-2 bg-white border-r border-black">
                <img
                  src={hotelInfo.logo || FALLBACK_HOTEL_LOGO}
                  alt="Hotel Logo"
                  className="w-full h-auto max-h-36 object-cover aspect-square rounded-sm"
                  onError={handleLogoError}
                />
              </div>

              <div className="flex-1 w-[50%] flex flex-col justify-center text-center px-3 py-2">
                <h1 className="text-xl sm:text-2xl font-bold tracking-wide uppercase leading-tight">
                  {hotelInfo.name || "Hotel"}
                </h1>

                {hotelInfo.branchName &&
                hotelInfo.branchName !== hotelInfo.name ? (
                  <p className="text-xs sm:text-sm font-medium mt-0.5">
                    Branch: {hotelInfo.branchName}
                  </p>
                ) : null}

                {hotelInfo.address ? (
                  <p className="text-xs sm:text-sm mt-1 leading-snug">
                    {hotelInfo.address}
                  </p>
                ) : null}

                {hotelInfo.phone ? (
                  <p className="text-xs sm:text-sm mt-0.5">
                    Ph: {hotelInfo.phone}
                  </p>
                ) : null}

                {hotelInfo.regName ? (
                  <p className="text-xs sm:text-sm mt-0.5">
                    REG. NAME – {hotelInfo.regName}
                  </p>
                ) : null}

                {hotelInfo.gstNo ? (
                  <p className="text-xs sm:text-sm font-semibold mt-0.5">
                    GST NO.– {hotelInfo.gstNo}
                  </p>
                ) : null}

                {hotelInfo.stateCode ? (
                  <p className="text-[10px] sm:text-xs text-gray-600 mt-0.5">
                    State Code: {hotelInfo.stateCode}
                  </p>
                ) : null}
              </div>
            </div>

            {/* BILLING DETAILS */}
            <div className="mb-3">
              <p className="font-bold underline mb-1">BILLING DETAILS :</p>

              <table className="w-full text-sm border border-black border-collapse">
                <tbody>
                  <tr>
                    <td className="border border-black px-2 py-1 font-medium w-1/5 bg-gray-50">
                      GUEST NAME
                    </td>
                    <td className="border border-black px-2 py-1">
                      {guestName}
                    </td>
                    <td className="border border-black px-2 py-1 font-medium w-1/5 bg-gray-50">
                      INVOICE NO.
                    </td>
                    <td className="border border-black px-2 py-1">
                      {invoiceNo}
                    </td>
                  </tr>

                  <tr>
                    <td className="border border-black px-2 py-1 font-medium bg-gray-50">
                      CONTACT DETAIL
                    </td>
                    <td className="border border-black px-2 py-1">
                      {guestMobile}
                    </td>
                    <td className="border border-black px-2 py-1 font-medium bg-gray-50">
                      INVOICE DATE
                    </td>
                    <td className="border border-black px-2 py-1">
                      {bill?.createdAt
                        ? formatDateOnly(bill.createdAt)
                        : new Date().toLocaleDateString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                    </td>
                  </tr>

                  {guestCompany ? (
                    <tr>
                      <td className="border border-black px-2 py-1 font-medium bg-gray-50">
                        REGISTERED NAME
                      </td>
                      <td className="border border-black px-2 py-1">
                        {guestCompany}
                      </td>
                      <td className="border border-black px-2 py-1 font-medium bg-gray-50">
                        PAYMENT MODE
                      </td>
                      <td className="border border-black px-2 py-1">
                        {paymentModeLabel}
                      </td>
                    </tr>
                  ) : (
                    <tr>
                      <td className="border border-black px-2 py-1 font-medium bg-gray-50">
                        PAYMENT MODE
                      </td>
                      <td className="border border-black px-2 py-1" colSpan={3}>
                        {paymentModeLabel}
                      </td>
                    </tr>
                  )}

                  {guestGst ? (
                    <tr>
                      <td className="border border-black px-2 py-1 font-medium bg-gray-50">
                        GST NO.
                      </td>
                      <td className="border border-black px-2 py-1" colSpan={3}>
                        {guestGst}
                      </td>
                    </tr>
                  ) : null}

                  <tr>
                    <td className="border border-black px-2 py-1 font-medium bg-gray-50">
                      BOOKING NO.
                    </td>
                    <td className="border border-black px-2 py-1">
                      {booking.bookingNumber || "—"}
                    </td>
                    <td className="border border-black px-2 py-1 font-medium bg-gray-50">
                      BOOKING DATES
                    </td>
                    <td className="border border-black px-2 py-1 text-xs">
                      {formatDateOnly(booking.checkInDate)} →{" "}
                      {formatDateOnly(booking.checkOutDate)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* ROOM TABLE */}
            <table className="w-full text-sm border border-black border-collapse mb-3">
              <thead>
                <tr className="bg-gray-100">
                  <th className="border border-black px-2 py-1">ROOM NO.</th>
                  <th className="border border-black px-2 py-1">PARTICULAR</th>
                  <th className="border border-black px-2 py-1">C.IN</th>
                  <th className="border border-black px-2 py-1">C.OUT</th>
                  <th className="border border-black px-2 py-1">
                    {isHourly ? "HRS" : "DAYS"}
                  </th>
                  <th className="border border-black px-2 py-1">TARIFF</th>
                  <th className="border border-black px-2 py-1">TOTAL</th>
                </tr>
              </thead>

              <tbody>
                <tr>
                  <td className="border border-black px-2 py-1 text-center">
                    {room.roomNumber || booking.roomNumber || "—"}
                  </td>
                  <td className="border border-black px-2 py-1 text-center">
                    {room.roomType || booking.roomType || "—"}
                  </td>
                  <td className="border border-black px-2 py-1 text-center text-xs">
                    {formatDateTime(displayCheckIn)}
                  </td>
                  <td className="border border-black px-2 py-1 text-center text-xs">
                    {formatDateTime(displayCheckOut)}
                  </td>
                  <td className="border border-black px-2 py-1 text-center">
                    {isHourly ? hours : nights || 1}
                  </td>
                  <td className="border border-black px-2 py-1 text-center">
                    ₹{typeof tariff === "number" ? formatMoney(tariff) : tariff}
                  </td>
                  <td className="border border-black px-2 py-1 text-center font-medium">
                    ₹{formatMoney(roomAmount)}
                  </td>
                </tr>

                {extras.map((extra, index) => (
                  <tr key={extra.id || extra._id || index}>
                    <td className="border border-black px-2 py-1" />
                    <td className="border border-black px-2 py-1 text-center">
                      {extra.name}
                      {extra.quantity && extra.quantity > 1
                        ? ` × ${extra.quantity}`
                        : ""}
                      {extra.reason ? ` (${extra.reason})` : ""}
                    </td>
                    <td className="border border-black px-2 py-1" colSpan={3} />
                    <td className="border border-black px-2 py-1" />
                    <td className="border border-black px-2 py-1 text-center font-medium">
                      ₹{formatMoney(extra.total ?? extra.amount ?? 0)}
                    </td>
                  </tr>
                ))}

                {foodAmount > 0 && (
                  <tr>
                    <td className="border border-black px-2 py-1" />
                    <td className="border border-black px-2 py-1 text-center">
                      Food Charges
                    </td>
                    <td className="border border-black px-2 py-1" colSpan={3} />
                    <td className="border border-black px-2 py-1" />
                    <td className="border border-black px-2 py-1 text-center font-medium">
                      ₹{formatMoney(foodAmount)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            {!!booking.narrations?.some((item) => item.type === "FREE") && (
              <div className="mb-3 text-sm">
                <strong>Complimentary services</strong>
                <ul className="list-disc pl-5">
                  {booking.narrations
                    .filter((item) => item.type === "FREE")
                    .map((item, index) => (
                      <li key={index}>{item.title}</li>
                    ))}
                </ul>
              </div>
            )}

            {/* PAYMENT BREAKDOWN (left)  +  TOTALS (right) */}
            <div className="flex flex-col sm:flex-row gap-4 items-start">
              <div className="w-full sm:flex-1 text-sm order-2 sm:order-1 space-y-3">
                {hasPaymentBreakdown && (
                  <div>
                    <p className="font-semibold mb-1.5 flex items-center gap-2">
                      <CreditCard className="w-4 h-4" />
                      Payment Breakdown
                    </p>

                    <div className="space-y-1">
                      {paymentDetails.map((payment, index) => (
                        <div
                          key={index}
                          className="flex justify-between items-start gap-2 border-b border-gray-200 pb-1 last:border-0"
                        >
                          <span className="text-xs leading-snug">
                            {getModeEmoji(payment.mode)}
                            {payment.mode}
                            {payment.transactionId
                              ? ` (ID: ${payment.transactionId})`
                              : ""}
                            {payment.date ? (
                              <span className="block text-[10px] text-gray-500">
                                {formatDateOnly(payment.date)}
                              </span>
                            ) : null}
                          </span>
                          <span className="font-medium text-xs whitespace-nowrap">
                            ₹{formatMoney(payment.amount)}
                          </span>
                        </div>
                      ))}

                      {getOverpayment(bill) > 0 && (
                        <div className="flex justify-between text-blue-700 font-medium pt-1 text-xs">
                          <span>Overpayment (Refund)</span>
                          <span>+ ₹{formatMoney(getOverpayment(bill))}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* STATUS */}
                <div className="flex items-center gap-2 flex-wrap print:hidden">
                  <span className="text-xs text-muted-foreground">
                    Payment Status:
                  </span>
                  <span
                    className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium ${getPaymentStatusColor(
                      bill?.paymentStatus || booking.paymentStatus || "PENDING",
                    )}`}
                  >
                    {bill?.paymentStatus || booking.paymentStatus || "PENDING"}
                  </span>

                  {bill?.paymentMode === "SPLIT" && (
                    <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-500/10 text-purple-600 border border-purple-200">
                      Split Payment
                    </span>
                  )}

                  {hasExtras && (
                    <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/10 text-amber-600 border border-amber-200">
                      <PlusCircle className="w-3 h-3 inline mr-1" />
                      {extras.length} Extra
                      {extras.length > 1 ? "s" : ""}
                    </span>
                  )}
                </div>

                {/* ACTUAL / PLANNED */}
                {(actualCheckIn || actualCheckOut) && (
                  <div className="pt-2 border-t border-gray-300 text-[11px] text-gray-600 space-y-0.5 leading-snug">
                    {isEarlyCheckout && (
                      <p className="font-semibold text-amber-700">
                        Early Checkout
                      </p>
                    )}
                    {actualCheckIn && (
                      <p>
                        <span className="font-medium">Actual Check-In:</span>{" "}
                        {formatDateTime(actualCheckIn)}
                      </p>
                    )}
                    {actualCheckOut && (
                      <p>
                        <span className="font-medium">Actual Check-Out:</span>{" "}
                        {formatDateTime(actualCheckOut)}
                      </p>
                    )}
                    <p>
                      <span className="font-medium">Planned Check-In:</span>{" "}
                      {formatDateTime(plannedCheckIn)}
                    </p>
                    <p>
                      <span className="font-medium">Planned Check-Out:</span>{" "}
                      {formatDateTime(plannedCheckOut)}
                    </p>
                  </div>
                )}
              </div>

              {/* TOTALS */}
              <div
                className="w-full sm:w-[55%] text-sm order-1 sm:order-2"
              >
                <div className="flex justify-between border-b border-black py-1">
                  <span className="font-bold text-base">TOTAL –</span>
                  <span className="font-bold text-base">
                    ₹{formatMoney(subTotal)}
                  </span>
                </div>

                {discountAmount > 0 && (
                  <div className="flex justify-between py-0.5 text-green-700">
                    <span>
                      DISCOUNT
                      {discountPercent > 0 ? ` (${discountPercent}%)` : ""}
                    </span>
                    <span>- ₹{formatMoney(discountAmount)}</span>
                  </div>
                )}

                {gstAmount > 0 && (
                  <div className="pt-1">
                    <p className="font-medium">GST :</p>

                    {gstType === "IGST" ? (
                      <div className="flex justify-between py-0.5 pl-2">
                        <span>IGST @ {igstPercent}%</span>
                        <span>₹{formatMoney(igstAmount)}</span>
                      </div>
                    ) : (
                      <>
                        <div className="flex justify-between py-0.5 pl-2">
                          <span>CGST @ {cgstPercent}%</span>
                          <span>₹{formatMoney(cgstAmount)}</span>
                        </div>
                        <div className="flex justify-between py-0.5 pl-2">
                          <span>SGST @ {sgstPercent}%</span>
                          <span>₹{formatMoney(sgstAmount)}</span>
                        </div>
                      </>
                    )}
                  </div>
                )}

                <div className="flex justify-between border-t-2 border-black mt-1.5 pt-1.5 text-lg font-bold">
                  <span>GROSS TOTAL</span>
                  <span>₹{formatMoney(grandTotal)}</span>
                </div>

                {advancePaidAmount > 0 && (
                  <div className="flex justify-between text-amber-700 font-medium pt-1">
                    <span>ADVANCE PAID</span>
                    <span>- ₹{formatMoney(advancePaidAmount)}</span>
                  </div>
                )}

                <div className="flex justify-between border-t border-black mt-1.5 pt-1.5 text-base font-bold text-indigo-700">
                  <div>
                    <span>TOTAL PAYABLE</span>
                    <p className="text-[10px] font-normal text-gray-500 leading-tight">
                      Gross total minus advance
                    </p>
                  </div>
                  <span>₹{formatMoney(totalPayableAmount)}</span>
                </div>

                {settlementPaidAmount > 0 && (
                  <div className="flex justify-between text-green-700 font-medium pt-1">
                    <span>SETTLEMENT PAID</span>
                    <span>₹{formatMoney(settlementPaidAmount)}</span>
                  </div>
                )}

                {refundDue > 0 && (
                  <div className="flex justify-between text-amber-700 font-medium pt-1">
                    <span>REFUND DUE / EXCESS ADVANCE</span>
                    <span>₹{formatMoney(refundDue)}</span>
                  </div>
                )}

                <div
                  className={`flex justify-between border-t border-black mt-1.5 pt-1.5 text-base font-bold ${
                    currentBalanceAmount > 0 ? "text-red-700" : "text-green-700"
                  }`}
                >
                  <span>CURRENT BALANCE</span>
                  <span>₹{formatMoney(currentBalanceAmount)}</span>
                </div>
              </div>
            </div>

            {/* NOTES / SIGNATURE */}
            <div className="mt-6 flex justify-between items-end text-sm">
              <div>
                <p className="text-xs text-gray-500">NOTE IF ANY –</p>
                {bill?.notes ? (
                  <p className="text-xs mt-1 max-w-xs">{bill.notes}</p>
                ) : null}
              </div>

              <p className="border-t border-black pt-1 px-6 text-right whitespace-nowrap">
                AUTHORISED SIGNATURE
              </p>
            </div>

            <p className="text-center text-xs italic text-blue-700 mt-3 border-t border-gray-300 pt-2">
              Thank You For Your Visit, Please Visit Us Again!!!!
            </p>
          </div>
        </div>

        {/* FOOTER */}
        <div className="flex-shrink-0 bg-card border-t border-border px-6 py-3 flex flex-col sm:flex-row gap-3 rounded-b-xl print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg transition-all font-medium flex items-center justify-center gap-2"
          >
            <Printer className="w-4 h-4" />
            Print Bill
          </button>

          <button
            type="button"
            onClick={onClose}
            className="flex-1 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-all"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, portalNode);
}
