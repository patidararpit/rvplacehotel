import { ApiErrorAlert } from "@/components/ApiErrorAlert";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
  forgot_password,
  profile_get,
  profile_password,
  profile_timings_update,
  profile_update,
  resend_otp,
  reset_password,
  server_post_data,
  server_post_json,
  verify_forgot_otp,
  verify_gstin,
} from "@/services/Serviceconnection";
import type { SessionUser } from "@/types/session";
import { createFileRoute } from "@tanstack/react-router";
import { Country, State } from "country-state-city";
import {
  AlertCircle,
  AlertTriangle,
  Briefcase,
  Building,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Home,
  Lock,
  Phone,
  RefreshCw,
  Save,
  Shield,
  Upload,
  User,
  UserCog,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

export const Route = createFileRoute("/app/profile/")({
  component: RouteComponent,
});

interface ProfileData {
  user: {
    user_id: string;
    name: string;
    email: string;
    mobile: string;
    role: string;
    permissions: string[];
    isActive: boolean;
    lastLogin: string | null;
    createdAt: string | null;
  };

  hotel: {
    hotel_id: string;

    hotelName: string;
    hotelLogo: string;
    hotelEmail: string;
    hotelMobile: string;

    gstNumber: string;

    gstVerificationStatus: "NOT_PROVIDED" | "VERIFIED" | "FAILED";

    gstLegalName: string;
    gstTradeName: string;
    gstStateCode: string;
    gstVerifiedAt: string | null;

    address: string;
    city: string;
    state: string;
    stateCode?: string;
    country: string;

    /** Daily check-in time, e.g. "12:00 PM" */
    checkInTime?: string;
    /** Check-out / billing cutoff time, e.g. "10:00 AM" */
    checkOutTime?: string;
  } | null;

  branch: {
    branch_id: string;
    branchName: string;
    branchCode: string;
    address: string;
    city: string;
    state: string;
    isActive: boolean;
  } | null;

  branches?: {
    branch_id: string;
    branchName: string;
    branchCode: string;
    address: string;
    city: string;
    state: string;
    isActive: boolean;
  }[];

  notifications?: {
    notification_id: string;
    type: string;
    message: string;
    isRead: boolean;
    createdAt: string | null;
  }[];
}

interface ToastState {
  show: boolean;
  message: string;
  type: "success" | "error" | "info" | "warning";
}

/** Internal 24h "HH:mm" representation of hotel timings */
interface HotelTimingSettings {
  checkInTime: string;
  checkOutTime: string;
}

const DEFAULT_TIMINGS: HotelTimingSettings = {
  checkInTime: "12:00", // 12:00 PM
  checkOutTime: "10:00", // 10:00 AM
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

/* =========================================================
   GST STATE CODES (same as booking / hotel)
========================================================= */
const GST_STATE_CODES: Record<string, string> = {
  "Jammu and Kashmir": "01",
  "Himachal Pradesh": "02",
  Punjab: "03",
  Chandigarh: "04",
  Uttarakhand: "05",
  Haryana: "06",
  Delhi: "07",
  Rajasthan: "08",
  "Uttar Pradesh": "09",
  Bihar: "10",
  Sikkim: "11",
  "Arunachal Pradesh": "12",
  Nagaland: "13",
  Manipur: "14",
  Mizoram: "15",
  Tripura: "16",
  Meghalaya: "17",
  Assam: "18",
  "West Bengal": "19",
  Jharkhand: "20",
  Odisha: "21",
  Chhattisgarh: "22",
  "Madhya Pradesh": "23",
  Gujarat: "24",
  "Dadra and Nagar Haveli and Daman and Diu": "26",
  Maharashtra: "27",
  "Andhra Pradesh": "28",
  Karnataka: "29",
  Goa: "30",
  Lakshadweep: "31",
  Kerala: "32",
  "Tamil Nadu": "33",
  Puducherry: "34",
  "Andaman and Nicobar Islands": "35",
  Telangana: "36",
  "Andhra Pradesh (New)": "37",
  Ladakh: "38",
  "Other Territory": "97",
};

const getGstStateCode = (stateName: string): string => {
  if (!stateName) return "";
  const exact = GST_STATE_CODES[stateName];
  if (exact) return exact;

  const key = Object.keys(GST_STATE_CODES).find(
    (k) => k.toLowerCase() === stateName.toLowerCase(),
  );
  return key ? GST_STATE_CODES[key] : "";
};
const getStateNameByGstCode = (code: string): string => {
  const normalizedCode = String(code || "")
    .trim()
    .padStart(2, "0");

  const entry = Object.entries(GST_STATE_CODES).find(
    ([, stateCode]) => stateCode === normalizedCode,
  );

  return entry?.[0] || "";
};

/* =========================================================
   TIME FORMAT HELPERS (24h internal  <->  12h API "h:mm AM/PM")
========================================================= */

/** Parse API / stored time ("12:00 PM", "10:00 AM", "12:00", "10:00") → "HH:mm" 24h */
function parseTimeTo24h(timeStr: string | null | undefined): string {
  if (!timeStr || typeof timeStr !== "string") return "";

  const cleaned = timeStr.trim();
  if (!cleaned) return "";

  // Already 24h "HH:mm" or "H:mm"
  const match24 = cleaned.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    const h = Math.min(23, Math.max(0, parseInt(match24[1], 10)));
    const m = Math.min(59, Math.max(0, parseInt(match24[2], 10)));
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }

  // 12h "h:mm AM/PM" or "hh:mm AM/PM"
  const match12 = cleaned.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (match12) {
    let h = parseInt(match12[1], 10);
    const m = Math.min(59, Math.max(0, parseInt(match12[2], 10)));
    const period = match12[3].toUpperCase();

    if (period === "AM") {
      if (h === 12) h = 0;
    } else {
      if (h !== 12) h += 12;
    }
    h = Math.min(23, Math.max(0, h));
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }

  return "";
}

/** Format internal "HH:mm" → API format "h:mm AM/PM" (e.g. "12:00 PM", "10:00 AM") */
function formatTimeTo12h(time24: string): string {
  if (!time24 || !/^\d{1,2}:\d{2}$/.test(time24)) return "";

  const [hStr, mStr] = time24.split(":");
  let h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return "";

  const period = h >= 12 ? "PM" : "AM";
  h = h % 12;
  if (h === 0) h = 12;

  return `${h}:${String(m).padStart(2, "0")} ${period}`;
}

/** Split "HH:mm" into picker parts: hour 01-12, minute 00-59, period AM/PM */
function splitTime24ToPicker(time24: string): {
  hour: string;
  minute: string;
  period: "AM" | "PM";
} {
  const parsed = parseTimeTo24h(time24) || "00:00";
  const [hStr, mStr] = parsed.split(":");
  let h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  const period: "AM" | "PM" = h >= 12 ? "PM" : "AM";
  h = h % 12;
  if (h === 0) h = 12;
  return {
    hour: String(h).padStart(2, "0"),
    minute: String(m).padStart(2, "0"),
    period,
  };
}

/** Combine picker hour (01-12), minute (00-59), period → "HH:mm" 24h */
function combinePickerTo24h(
  hour: string,
  minute: string,
  period: "AM" | "PM",
): string {
  let h = parseInt(hour, 10);
  const m = Math.min(59, Math.max(0, parseInt(minute || "0", 10)));
  if (Number.isNaN(h)) h = 12;

  if (period === "AM") {
    if (h === 12) h = 0;
  } else {
    if (h !== 12) h += 12;
  }
  h = Math.min(23, Math.max(0, h));
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

const HOUR_OPTIONS = Array.from({ length: 12 }, (_, i) =>
  String(i + 1).padStart(2, "0"),
);
const MINUTE_OPTIONS = Array.from({ length: 60 }, (_, i) =>
  String(i).padStart(2, "0"),
);

// ─── Main Component ──────────────────────────────────────────────────────────

function RouteComponent() {
  const scheduleTimeout = useSafeTimeout();
  const showToast = useCallback(
    (
      message: string,
      type: "success" | "error" | "info" | "warning" = "success",
    ) => {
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

  const profileResetToken = useRef("");

  // ─── State ──────────────────────────────────────────────────────────────────

  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    mobile: "",

    hotelName: "",
    hotelEmail: "",
    hotelMobile: "",

    gstNumber: "",

    gstVerificationStatus: "NOT_PROVIDED" as
      | "NOT_PROVIDED"
      | "VERIFIED"
      | "FAILED",

    gstLegalName: "",
    gstTradeName: "",
    gstStateCode: "",
    gstVerifiedAt: null as string | null,

    address: "",
    city: "",
    state: "",
    stateCode: "",
    country: "India",

    hotelLogo: "",
    hotelLogoFile: null as File | null,
  });
  const [passwordData, setPasswordData] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [showPassword, setShowPassword] = useState({
    current: false,
    new: false,
    confirm: false,
  });
  const [passwordShake, setPasswordShake] = useState(false);
  const [passwordResetMode, setPasswordResetMode] = useState<
    "change" | "email" | "otp" | "reset"
  >("change");
  const [resetEmail, setResetEmail] = useState("");
  const [resetOtp, setResetOtp] = useState(["", "", "", "", "", ""]);
  const [resetPasswordData, setResetPasswordData] = useState({
    newPassword: "",
    confirmPassword: "",
  });
  const [resetShowPassword, setResetShowPassword] = useState({
    new: false,
    confirm: false,
  });
  const [resetTimer, setResetTimer] = useState(0);
  const [resendingResetOtp, setResendingResetOtp] = useState(false);
  const resetOtpRefs = useRef<(HTMLInputElement | null)[]>([]);

  // ─── Timing tab state ───────────────────────────────────────────────────────
  const [timingSettings, setTimingSettings] =
    useState<HotelTimingSettings>(DEFAULT_TIMINGS);
  const [isTimingSaving, setIsTimingSaving] = useState(false);
  const [showReloginDialog, setShowReloginDialog] = useState(false);
  useEffect(() => {
    if (passwordResetMode !== "otp" || resetTimer <= 0) return;
    const timer = window.setInterval(
      () => setResetTimer((prev) => Math.max(0, prev - 1)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [passwordResetMode, resetTimer]);

  const triggerPasswordShake = () => {
    setPasswordShake(true);
    scheduleTimeout(() => setPasswordShake(false), 500);
  };

  const forceReloginAfterProfileSync = useCallback(() => {
    setShowReloginDialog(true);

    scheduleTimeout(() => {
      try {
        localStorage.clear();
      } catch {
        /* No additional action is required. */
      }
      window.location.href = "/login";
    }, 2000);
  }, [scheduleTimeout]);
  const sendProfileResetOtp = async () => {
    return runAction("sendProfileResetOtp", async () => {
      const email = (resetEmail || profile?.user?.email || "")
        .trim()
        .toLowerCase();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setFormErrors((prev) => ({
          ...prev,
          resetEmail: "Please enter a valid email address",
        }));
        triggerPasswordShake();
        return;
      }
      setIsSubmitting(true);
      try {
        const response = await server_post_json(forgot_password, {
          email,
        });
        if (!response?.data?.success)
          throw new Error(response?.data?.message || "Unable to send OTP");
        profileResetToken.current = "";
        setResetEmail(email);
        setResetOtp(["", "", "", "", "", ""]);
        setResetTimer(60);
        setPasswordResetMode("otp");
        setFormErrors({});
        showToast(
          response?.data?.message ||
            "If the email exists, an OTP has been sent.",
          "success",
        );
      } catch (error: unknown) {
        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);
        setFormErrors((prev) => ({
          ...prev,
          ...getApiFieldErrors(error, Object.keys(formData)),
        }));

        showToast(
          getApiErrorMessage(
            error,
            "Unable to complete this request. Please try again.",
          ),
          "error",
        );
        triggerPasswordShake();
      } finally {
        setIsSubmitting(false);
      }
    });
  };

  const handleResetOtpChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;
    const next = [...resetOtp];
    next[index] = value.slice(-1);
    setResetOtp(next);
    setFormErrors((prev) => ({ ...prev, resetOtp: "" }));
    if (value && index < 5) resetOtpRefs.current[index + 1]?.focus();
  };

  const handleResetOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 6);
    if (!pasted) return;
    setResetOtp(Array.from({ length: 6 }, (_, i) => pasted[i] || ""));
    setFormErrors((prev) => ({ ...prev, resetOtp: "" }));
    resetOtpRefs.current[Math.min(pasted.length, 5)]?.focus();
  };

  const handleResendProfileOtp = async () => {
    return runAction("handleResendProfileOtp", async () => {
      if (resetTimer > 0 || resendingResetOtp || isSubmitting) return;
      setResendingResetOtp(true);
      try {
        const response = await server_post_json(resend_otp, {
          email: resetEmail,
        });
        if (!response?.data?.success)
          throw new Error(response?.data?.message || "Unable to resend OTP");
        profileResetToken.current = "";
        setResetTimer(60);
        setResetOtp(["", "", "", "", "", ""]);
        resetOtpRefs.current[0]?.focus();
        showToast(
          response?.data?.message || "OTP resent successfully",
          "success",
        );
      } catch (error: unknown) {
        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);
        setFormErrors((prev) => ({
          ...prev,
          ...getApiFieldErrors(error, Object.keys(formData)),
        }));

        showToast(
          getApiErrorMessage(
            error,
            "Unable to complete this request. Please try again.",
          ),
          "error",
        );
        triggerPasswordShake();
      } finally {
        setResendingResetOtp(false);
      }
    });
  };

  const submitProfileResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    return runAction("submitProfileResetPassword", async () => {
      e.preventDefault();
      const errors: Record<string, string> = {};
      if (resetOtp.join("").length !== 6)
        errors.resetOtp = "Please enter the complete 6-digit OTP";
      if (!resetPasswordData.newPassword)
        errors.resetNewPassword = "New password is required";
      else if (resetPasswordData.newPassword.length < 8)
        errors.resetNewPassword = "Password must be at least 8 characters";
      if (!resetPasswordData.confirmPassword)
        errors.resetConfirmPassword = "Confirm password is required";
      else if (
        resetPasswordData.newPassword !== resetPasswordData.confirmPassword
      )
        errors.resetConfirmPassword = "Passwords do not match";
      if (Object.keys(errors).length) {
        setFormErrors((prev) => ({ ...prev, ...errors }));
        triggerPasswordShake();
        return;
      }
      setIsSubmitting(true);
      try {
        if (!profileResetToken.current) {
          const verified = await server_post_json(verify_forgot_otp, {
            email: resetEmail,
            otp: resetOtp.join(""),
          });
          const resetToken = verified.data?.data?.resetToken;
          if (typeof resetToken !== "string" || !resetToken)
            throw new Error("Please request and verify a new OTP.");
          profileResetToken.current = resetToken;
        }
        const response = await server_post_json(reset_password, {
          resetToken: profileResetToken.current,
          newPassword: resetPasswordData.newPassword,
        });
        if (!response?.data?.success)
          throw new Error(response?.data?.message || "Password reset failed");
        showToast(
          response?.data?.message ||
            "Password reset successfully. Please use your new password next time.",
          "success",
        );
        profileResetToken.current = "";
        setPasswordResetMode("change");
        setResetOtp(["", "", "", "", "", ""]);
        setResetPasswordData({ newPassword: "", confirmPassword: "" });
        setResetTimer(0);
        setFormErrors({});
      } catch (error: unknown) {
        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);
        setFormErrors((prev) => ({
          ...prev,
          ...getApiFieldErrors(error, Object.keys(formData)),
        }));

        showToast(
          getApiErrorMessage(
            error,
            "Unable to complete this request. Please try again.",
          ),
          "error",
        );
        triggerPasswordShake();
      } finally {
        setIsSubmitting(false);
      }
    });
  };
  const [toast, setToast] = useState<ToastState>({
    show: false,
    message: "",
    type: "success",
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState<
    "profile" | "password" | "branches" | "timing"
  >("profile");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [gstVerifying, setGstVerifying] = useState(false);
  const [gstVerified, setGstVerified] = useState(false);
  const [gstVerificationMessage, setGstVerificationMessage] = useState("");
  // Country / State dropdown states
  const [showCountryDropdown, setShowCountryDropdown] = useState(false);
  const [countryInput, setCountryInput] = useState("");
  const countryDropdownRef = useRef<HTMLDivElement>(null);

  const [showStateDropdown, setShowStateDropdown] = useState(false);
  const [stateInput, setStateInput] = useState("");
  const stateDropdownRef = useRef<HTMLDivElement>(null);

  const userRole = getUserRole();

  // ─── Permissions ──────────────────────────────────────────────────────────

  const canViewProfile = true;
  const canUpdateProfile =
    hasPermission("view_dashboard") ||
    userRole === "HOTEL_HEAD" ||
    userRole === "HOTEL_ADMIN";
  const canUpdateHotel =
    userRole === "HOTEL_HEAD" || userRole === "HOTEL_ADMIN";
  const canViewBranches =
    userRole === "HOTEL_HEAD" || userRole === "HOTEL_ADMIN";
  const isStaff = userRole === "STAFF";

  // All countries
  const allCountries = Country.getAllCountries();

  // States based on selected country
  const selectedCountryObj = allCountries.find(
    (c) => c.name.toLowerCase() === (formData.country || "").toLowerCase(),
  );
  const countryIso = selectedCountryObj?.isoCode || "IN";

  const allStates = State.getStatesOfCountry(countryIso);

  const filteredCountries = allCountries.filter((c) =>
    c.name.toLowerCase().includes(countryInput.toLowerCase()),
  );

  const filteredStates = allStates.filter((s) =>
    s.name.toLowerCase().includes(stateInput.toLowerCase()),
  );

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        countryDropdownRef.current &&
        !countryDropdownRef.current.contains(event.target as Node)
      ) {
        setShowCountryDropdown(false);
      }
      if (
        stateDropdownRef.current &&
        !stateDropdownRef.current.contains(event.target as Node)
      ) {
        setShowStateDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // ─── Fetch Profile ────────────────────────────────────────────────────────
  const fetchProfile = useCallback(async () => {
    const request = startRequest("fetchProfile");
    clearActionError();

    try {
      setLoading(true);

      const branchId = localStorage.getItem("branch-id");

      const hotelId = localStorage.getItem("hotel-id");

      const payload: Record<string, unknown> = {};

      if (branchId) {
        payload.branch_id = branchId;
      }

      if (hotelId) {
        payload.hotel_id = hotelId;
      }

      const response = await server_post_json(profile_get, payload, {
        signal: request.signal,
      });
      if (!request.isCurrent()) return;

      if (!response?.data?.success) {
        showToast(
          response?.data?.message || "Failed to fetch profile",
          "error",
        );

        return;
      }

      const data = response.data.data;

      setProfile(data);

      const country = data.hotel?.country || "India";

      const state = data.hotel?.state || "";

      const stateCode = data.hotel?.stateCode || getGstStateCode(state);

      const gstStatus = data.hotel?.gstVerificationStatus || "NOT_PROVIDED";

      const gstNumber = data.hotel?.gstNumber || "";

      setFormData({
        name: data.user?.name || "",

        email: data.user?.email || "",

        mobile: data.user?.mobile || "",

        hotelName: data.hotel?.hotelName || "",

        hotelEmail: data.hotel?.hotelEmail || "",

        hotelMobile: data.hotel?.hotelMobile || "",

        gstNumber,

        gstVerificationStatus: gstStatus,

        gstLegalName: data.hotel?.gstLegalName || "",

        gstTradeName: data.hotel?.gstTradeName || "",

        gstStateCode:
          data.hotel?.gstStateCode || gstNumber.substring(0, 2) || "",

        gstVerifiedAt: data.hotel?.gstVerifiedAt || null,

        address: data.hotel?.address || "",

        city: data.hotel?.city || "",

        state,

        stateCode,

        country,

        hotelLogo: data.hotel?.hotelLogo || "",

        hotelLogoFile: null,
      });

      // ─────────────────────────────────────────────
      // Restore GST verification UI
      // ─────────────────────────────────────────────

      const isVerified = gstStatus === "VERIFIED" && !!gstNumber;

      setGstVerified(isVerified);

      if (isVerified) {
        setGstVerificationMessage(
          data.hotel?.gstLegalName
            ? `Verified: ${data.hotel.gstLegalName}`
            : "GSTIN verified",
        );
      } else {
        setGstVerificationMessage("");
      }

      // Hotel logo
      if (data.hotel?.hotelLogo) {
        setPreviewUrl(data.hotel.hotelLogo);
      } else {
        setPreviewUrl(null);
      }

      // ─────────────────────────────────────────────
      // Restore check-in / check-out timings
      // ─────────────────────────────────────────────
      const rawCheckIn = data.hotel?.checkInTime || "12:00 PM";
      const rawCheckOut = data.hotel?.checkOutTime || "10:00 AM";
      setTimingSettings({
        checkInTime: parseTimeTo24h(rawCheckIn) || DEFAULT_TIMINGS.checkInTime,
        checkOutTime:
          parseTimeTo24h(rawCheckOut) || DEFAULT_TIMINGS.checkOutTime,
      });

      // Central localStorage sync
      syncLocalStorageFromProfile(data);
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
      }
    }
  }, [reportActionError, startRequest, showToast, clearActionError]);
  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  // ─── Toast ─────────────────────────────────────────────────────────────────

  // ─── Form Handlers ────────────────────────────────────────────────────────

  const handleInputChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >,
  ) => {
    const { name } = e.target;
    let { value } = e.target;

    if (name === "mobile" || name === "hotelMobile") {
      value = value.replace(/\D/g, "");
      if (value.length > 10) value = value.slice(0, 10);
    }

    setFormData((prev) => ({ ...prev, [name]: value }));

    if (formErrors[name]) {
      setFormErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  const handleVerifyGST = async () => {
    const request = startRequest("handleVerifyGST");
    clearActionError();

    const gstin = formData.gstNumber.trim().toUpperCase();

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

      if (!response?.data?.success) {
        const message = response?.data?.message || "GSTIN verification failed";

        setGstVerified(false);

        setGstVerificationMessage(message);

        showToast(message, "error");

        return;
      }

      const result = response?.data?.data || {};

      const verified =
        result?.verified === true ||
        String(result?.status || "").toUpperCase() === "ACTIVE";

      if (!verified) {
        const message = result?.status
          ? `GSTIN status: ${result.status}`
          : "GSTIN verification failed";

        setGstVerified(false);

        setGstVerificationMessage(message);

        showToast(message, "error");

        return;
      }

      // ==========================================================
      // NORMALIZED BACKEND VALUES
      // ==========================================================

      const verifiedGstin = String(result?.gstin || gstin)
        .trim()
        .toUpperCase();

      const legalName = String(result?.legalName || "").trim();

      const tradeName = String(result?.tradeName || "").trim();

      const gstStateCode = String(
        result?.stateCode || verifiedGstin.substring(0, 2) || "",
      ).trim();

      const gstState = String(
        result?.state || getStateNameByGstCode(gstStateCode) || "",
      ).trim();

      const gstCity = String(result?.city || "").trim();

      const gstAddress = String(result?.address || "").trim();

      const gstCountry = String(result?.country || "India").trim();

      const verifiedAt = new Date().toISOString();

      // ==========================================================
      // IMPORTANT:
      // Verified GST becomes source of truth for GST location.
      //
      // Do NOT preserve old city/state because that caused:
      // Address = Mumbai
      // City = Bhopal
      // ==========================================================

      setFormData((prev) => ({
        ...prev,

        gstNumber: verifiedGstin,

        gstVerificationStatus: "VERIFIED",

        gstLegalName: legalName,

        gstTradeName: tradeName,

        gstStateCode,

        gstVerifiedAt: verifiedAt,

        country: gstCountry || "India",

        state: gstState,

        stateCode: gstStateCode,

        // IMPORTANT:
        // Clear stale city when GST verification
        // cannot resolve city.
        city: gstCity,

        // Same rule for address:
        // use verified address when returned.
        address: gstAddress || prev.address,
      }));

      setCountryInput("");
      setStateInput("");

      setGstVerified(true);

      setGstVerificationMessage(
        legalName ? `Verified: ${legalName}` : "GSTIN verified successfully",
      );

      setFormErrors((prev) => ({
        ...prev,

        gstNumber: "",
        state: "",
        stateCode: "",
        city: "",
      }));

      showToast("GSTIN verified and hotel GST details auto-filled", "success");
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
  const handleCountrySelect = (countryName: string) => {
    // Reset state and city when country changes
    setFormData((prev) => ({
      ...prev,
      country: countryName,
      state: "",
      stateCode: "",
      city: "", // Reset city when country changes
    }));
    setCountryInput("");
    setShowCountryDropdown(false);
    setStateInput("");
  };

  const handleStateSelect = (stateName: string) => {
    // Reset city when state changes
    const code =
      formData.country?.toLowerCase() === "india"
        ? getGstStateCode(stateName)
        : allStates.find((s) => s.name === stateName)?.isoCode || "";

    setFormData((prev) => ({
      ...prev,
      state: stateName,
      stateCode: code,
      city: "", // Reset city when state changes
    }));
    setStateInput("");
    setShowStateDropdown(false);
  };

  const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setPasswordData((prev) => ({ ...prev, [name]: value }));

    if (formErrors[name]) {
      setFormErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          const MAX_WIDTH = 256;
          const MAX_HEIGHT = 256;
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > MAX_WIDTH) {
              height *= MAX_WIDTH / width;
              width = MAX_WIDTH;
            }
          } else {
            if (height > MAX_HEIGHT) {
              width *= MAX_HEIGHT / height;
              height = MAX_HEIGHT;
            }
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx?.drawImage(img, 0, 0, width, height);

          const dataUrl = canvas.toDataURL(file.type || "image/jpeg", 0.7);

          fetch(dataUrl)
            .then((res) => res.blob())
            .then((blob) => {
              const compressedFile = new File([blob], file.name, {
                type: file.type || "image/jpeg",
              });
              setFormData((prev) => ({
                ...prev,
                hotelLogoFile: compressedFile,
              }));
              setPreviewUrl(dataUrl);
            });
        };
        img.src = reader.result as string;
      };
      reader.readAsDataURL(file);
    }
  };

  function syncLocalStorageFromProfile(data: {
    user?: SessionUser;
    hotel?: Partial<NonNullable<ProfileData["hotel"]>> | null;
    branch?: Partial<NonNullable<ProfileData["branch"]>> | null;
  }) {
    if (!data) return;

    const userData = data.user || {};

    const hotelData = data.hotel || {};

    const branchData = data.branch || {};

    let currentUser: SessionUser = {};

    try {
      currentUser = JSON.parse(localStorage.getItem("hotel-user") || "{}");
    } catch {
      currentUser = {};
    }

    const updatedUser = {
      ...currentUser,

      user_id:
        userData.user_id ||
        userData._id ||
        currentUser.user_id ||
        currentUser._id ||
        "",

      _id:
        userData.user_id ||
        userData._id ||
        currentUser._id ||
        currentUser.user_id ||
        "",

      name: userData.name ?? currentUser.name ?? "",

      email: userData.email ?? currentUser.email ?? "",

      mobile: userData.mobile ?? currentUser.mobile ?? "",

      role: userData.role ?? currentUser.role ?? "STAFF",

      permissions: asArray(userData.permissions ?? currentUser.permissions),

      isActive:
        userData.isActive !== undefined
          ? userData.isActive
          : (currentUser.isActive ?? true),

      avatar: userData.avatar ?? currentUser.avatar ?? "",

      hotel_id:
        userData.hotel_id ||
        userData.hotelId ||
        hotelData.hotel_id ||
        currentUser.hotel_id ||
        currentUser.hotelId ||
        null,

      hotelId:
        userData.hotel_id ||
        userData.hotelId ||
        hotelData.hotel_id ||
        currentUser.hotel_id ||
        currentUser.hotelId ||
        null,

      branch_id:
        userData.branch_id ||
        userData.branchId ||
        branchData.branch_id ||
        currentUser.branch_id ||
        currentUser.branchId ||
        null,

      branchId:
        userData.branch_id ||
        userData.branchId ||
        branchData.branch_id ||
        currentUser.branch_id ||
        currentUser.branchId ||
        null,

      hotelName:
        hotelData.hotelName ||
        userData.hotelName ||
        currentUser.hotelName ||
        "",

      branchName:
        branchData.branchName ||
        userData.branchName ||
        currentUser.branchName ||
        "",

      branchCode:
        branchData.branchCode ||
        userData.branchCode ||
        currentUser.branchCode ||
        "",

      hotelLogo: hotelData.hotelLogo || currentUser.hotelLogo || "",

      // ─────────────────────────────────────────────
      // Location
      // ─────────────────────────────────────────────

      state: hotelData.state ?? currentUser.state ?? "",

      city: hotelData.city ?? currentUser.city ?? "",

      country: hotelData.country ?? currentUser.country ?? "India",

      stateCode: hotelData.stateCode ?? currentUser.stateCode ?? "",

      address: hotelData.address ?? currentUser.address ?? "",

      hotelEmail: hotelData.hotelEmail ?? currentUser.hotelEmail ?? "",

      hotelMobile: hotelData.hotelMobile ?? currentUser.hotelMobile ?? "",

      // ─────────────────────────────────────────────
      // GST
      // ─────────────────────────────────────────────

      gstNumber: hotelData.gstNumber ?? currentUser.gstNumber ?? "",

      gstVerificationStatus:
        hotelData.gstVerificationStatus ??
        currentUser.gstVerificationStatus ??
        "NOT_PROVIDED",

      gstLegalName: hotelData.gstLegalName ?? currentUser.gstLegalName ?? "",

      gstTradeName: hotelData.gstTradeName ?? currentUser.gstTradeName ?? "",

      gstStateCode: hotelData.gstStateCode ?? currentUser.gstStateCode ?? "",

      gstVerifiedAt:
        hotelData.gstVerifiedAt ?? currentUser.gstVerifiedAt ?? null,

      // ─────────────────────────────────────────────
      // Timings
      // ─────────────────────────────────────────────
      checkInTime:
        hotelData.checkInTime ?? currentUser.checkInTime ?? "12:00 PM",
      checkOutTime:
        hotelData.checkOutTime ?? currentUser.checkOutTime ?? "10:00 AM",
    };

    localStorage.setItem("hotel-user", JSON.stringify(updatedUser));

    // ─────────────────────────────────────────────
    // Common keys
    // ─────────────────────────────────────────────

    localStorage.setItem("hotel-name", updatedUser.hotelName || "");

    localStorage.setItem("hotel-email", updatedUser.email || "");

    localStorage.setItem("hotel-role", updatedUser.role || "");

    if (updatedUser.hotel_id || updatedUser.hotelId) {
      localStorage.setItem(
        "hotel-id",
        String(updatedUser.hotel_id || updatedUser.hotelId),
      );
    }

    if (updatedUser.branch_id || updatedUser.branchId) {
      localStorage.setItem(
        "branch-id",
        String(updatedUser.branch_id || updatedUser.branchId),
      );
    }

    if (updatedUser.branchName) {
      localStorage.setItem("branch-name", updatedUser.branchName);
    }

    if (updatedUser.branchCode) {
      localStorage.setItem("branch-code", updatedUser.branchCode);
    }

    if (updatedUser.user_id || updatedUser._id) {
      localStorage.setItem(
        "user-id",
        String(updatedUser.user_id || updatedUser._id),
      );
    }

    if (updatedUser.hotelLogo) {
      localStorage.setItem("hotel-logo", updatedUser.hotelLogo);
    }

    // ─────────────────────────────────────────────
    // Hotel location
    // ─────────────────────────────────────────────

    const hotelLocation = {
      state: hotelData.state || updatedUser.state || "",

      city: hotelData.city || updatedUser.city || "",

      country: hotelData.country || updatedUser.country || "India",

      stateCode: hotelData.stateCode || updatedUser.stateCode || "",
    };

    localStorage.setItem("hotel-location", JSON.stringify(hotelLocation));

    localStorage.setItem("hotel-state", hotelLocation.state);

    localStorage.setItem("hotel-city", hotelLocation.city);

    localStorage.setItem("hotel-country", hotelLocation.country);

    localStorage.setItem("hotel-state-code", hotelLocation.stateCode);

    // ─────────────────────────────────────────────
    // GST
    // ─────────────────────────────────────────────

    localStorage.setItem("hotel-gst", updatedUser.gstNumber || "");

    localStorage.setItem(
      "hotel-gst-status",
      updatedUser.gstVerificationStatus || "NOT_PROVIDED",
    );

    localStorage.setItem(
      "hotel-gst-legal-name",
      updatedUser.gstLegalName || "",
    );

    localStorage.setItem(
      "hotel-gst-trade-name",
      updatedUser.gstTradeName || "",
    );

    localStorage.setItem(
      "hotel-gst-state-code",
      updatedUser.gstStateCode || "",
    );

    localStorage.setItem(
      "hotel-gst-verified-at",
      updatedUser.gstVerifiedAt || "",
    );

    localStorage.setItem("hotel-address", updatedUser.address || "");

    // Timings
    localStorage.setItem(
      "hotel-check-in-time",
      updatedUser.checkInTime || "12:00 PM",
    );
    localStorage.setItem(
      "hotel-check-out-time",
      updatedUser.checkOutTime || "10:00 AM",
    );

    // notify other components
    window.dispatchEvent(new Event("localStorageUpdate"));

    window.dispatchEvent(new Event("storage"));
  }
  // ─── Submit Profile ───────────────────────────────────────────────────────
  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    return runAction("handleProfileSubmit", async () => {
      e.preventDefault();

      if (!canUpdateProfile) {
        showToast("You do not have permission to update profile", "error");
        return;
      }

      const errors: Record<string, string> = {};

      // ─────────────────────────────────────────────
      // USER VALIDATION
      // ─────────────────────────────────────────────

      if (!formData.name.trim()) {
        errors.name = "Name is required";
      } else if (!/^[a-zA-Z\s]+$/.test(formData.name.trim())) {
        errors.name = "Only letters and spaces are allowed in name";
      }

      if (!formData.mobile.trim()) {
        errors.mobile = "Mobile is required";
      } else if (!/^[0-9]{10}$/.test(formData.mobile.trim())) {
        errors.mobile = "Mobile number must be exactly 10 digits";
      }

      const emailRegex = /^[a-zA-Z0-9.]+@[a-zA-Z0-9.]+\.[a-zA-Z]{2,}$/;

      if (
        !isStaff &&
        formData.email &&
        !emailRegex.test(formData.email.trim())
      ) {
        errors.email = "Invalid email format";
      }

      // ─────────────────────────────────────────────
      // HOTEL VALIDATION
      // ─────────────────────────────────────────────

      if (canUpdateHotel) {
        if (!formData.hotelName.trim()) {
          errors.hotelName = "Hotel Name is required";
        }

        if (!formData.hotelEmail.trim()) {
          errors.hotelEmail = "Hotel Email is required";
        } else if (!emailRegex.test(formData.hotelEmail.trim())) {
          errors.hotelEmail = "Invalid hotel email format";
        }

        if (!formData.hotelMobile.trim()) {
          errors.hotelMobile = "Hotel Mobile is required";
        } else if (!/^[0-9]{10}$/.test(formData.hotelMobile.trim())) {
          errors.hotelMobile = "Hotel Mobile must be exactly 10 digits";
        }

        // ─────────────────────────────────────────────
        // GST VALIDATION
        // ─────────────────────────────────────────────

        if (formData.gstNumber.trim()) {
          const gstin = formData.gstNumber.trim().toUpperCase();

          const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

          if (!gstRegex.test(gstin)) {
            errors.gstNumber = "Invalid GSTIN format";
          } else {
            const existingGstin =
              profile?.hotel?.gstNumber?.trim().toUpperCase() || "";

            const isExistingGstin = existingGstin && existingGstin === gstin;

            const isBackendVerified =
              profile?.hotel?.gstVerificationStatus === "VERIFIED";

            const isCurrentVerified =
              gstVerified && formData.gstVerificationStatus === "VERIFIED";

            /*
             * Existing verified GSTIN ko dobara verify karna mandatory nahi.
             * New/changed GSTIN ko verify karna mandatory hai.
             */
            if (!isCurrentVerified && !(isExistingGstin && isBackendVerified)) {
              errors.gstNumber = "Please verify GSTIN before saving";
            }
          }
        }
      }

      // ─────────────────────────────────────────────
      // VALIDATION ERRORS
      // ─────────────────────────────────────────────

      if (Object.keys(errors).length > 0) {
        setFormErrors(errors);

        showToast(Object.values(errors)[0] as string, "error");

        return;
      }

      setFormErrors({});
      setIsSubmitting(true);
      setSaving(true);

      try {
        const formDataToSend = new FormData();

        const branchId = localStorage.getItem("branch-id");

        const hotelId = localStorage.getItem("hotel-id");

        // ─────────────────────────────────────────────
        // IDS
        // ─────────────────────────────────────────────

        if (branchId) {
          formDataToSend.append("branch_id", branchId);
        }

        if (hotelId) {
          formDataToSend.append("hotel_id", hotelId);
        }

        // ─────────────────────────────────────────────
        // USER FIELDS
        // ─────────────────────────────────────────────

        formDataToSend.append("name", formData.name.trim());

        formDataToSend.append("mobile", formData.mobile.trim());

        if (!isStaff) {
          formDataToSend.append("email", formData.email.trim());
        }

        // ─────────────────────────────────────────────
        // HOTEL FIELDS
        // ─────────────────────────────────────────────

        if (canUpdateHotel) {
          formDataToSend.append("hotelName", formData.hotelName.trim());

          formDataToSend.append("hotelEmail", formData.hotelEmail.trim());

          formDataToSend.append("hotelMobile", formData.hotelMobile.trim());

          // ─────────────────────────────────────────────
          // GST
          // ─────────────────────────────────────────────

          const normalizedGstin = formData.gstNumber.trim().toUpperCase();

          formDataToSend.append("gstNumber", normalizedGstin);

          formDataToSend.append(
            "gstVerificationStatus",
            normalizedGstin ? formData.gstVerificationStatus : "NOT_PROVIDED",
          );

          formDataToSend.append(
            "gstLegalName",
            normalizedGstin ? formData.gstLegalName.trim() : "",
          );

          formDataToSend.append(
            "gstTradeName",
            normalizedGstin ? formData.gstTradeName.trim() : "",
          );

          formDataToSend.append(
            "gstStateCode",
            normalizedGstin ? formData.gstStateCode.trim() : "",
          );

          if (normalizedGstin && formData.gstVerifiedAt) {
            formDataToSend.append("gstVerifiedAt", formData.gstVerifiedAt);
          }

          // ─────────────────────────────────────────────
          // HOTEL LOCATION
          // ─────────────────────────────────────────────

          formDataToSend.append("address", formData.address.trim());

          formDataToSend.append("city", formData.city.trim());

          formDataToSend.append("state", formData.state.trim());

          formDataToSend.append("stateCode", formData.stateCode.trim());

          formDataToSend.append("country", formData.country.trim());
        }

        // ─────────────────────────────────────────────
        // HOTEL LOGO
        // ─────────────────────────────────────────────

        if (formData.hotelLogoFile) {
          formDataToSend.append("logo", formData.hotelLogoFile);
        }

        // ─────────────────────────────────────────────
        // UPDATE PROFILE API
        // ─────────────────────────────────────────────

        const response = await server_post_data(profile_update, formDataToSend);

        if (!response?.data?.success) {
          showToast(
            response?.data?.message || "Failed to update profile",
            "error",
          );

          return;
        }

        const data = response.data.data;

        // ─────────────────────────────────────────────
        // FALLBACK HOTEL DATA
        // ─────────────────────────────────────────────

        const hotelFromForm = canUpdateHotel
          ? {
              hotelName: formData.hotelName,

              hotelEmail: formData.hotelEmail,

              hotelMobile: formData.hotelMobile,

              gstNumber: formData.gstNumber.trim().toUpperCase(),

              gstVerificationStatus: formData.gstNumber.trim()
                ? formData.gstVerificationStatus
                : "NOT_PROVIDED",

              gstLegalName: formData.gstLegalName,

              gstTradeName: formData.gstTradeName,

              gstStateCode: formData.gstStateCode,

              gstVerifiedAt: formData.gstVerifiedAt,

              address: formData.address,

              city: formData.city,

              state: formData.state,

              stateCode: formData.stateCode,

              country: formData.country,

              hotelLogo: formData.hotelLogoFile
                ? undefined
                : formData.hotelLogo,
            }
          : {};

        // ─────────────────────────────────────────────
        // MERGE SERVER + FORM DATA
        // ─────────────────────────────────────────────

        const mergedData = {
          ...data,

          user: {
            ...(data?.user || {}),

            name: data?.user?.name ?? formData.name,

            email: data?.user?.email ?? formData.email,

            mobile: data?.user?.mobile ?? formData.mobile,
          },

          hotel: {
            ...(data?.hotel || {}),
            ...hotelFromForm,

            gstNumber: data?.hotel?.gstNumber ?? hotelFromForm.gstNumber ?? "",

            gstVerificationStatus:
              data?.hotel?.gstVerificationStatus ??
              hotelFromForm.gstVerificationStatus ??
              "NOT_PROVIDED",

            gstLegalName:
              data?.hotel?.gstLegalName ?? hotelFromForm.gstLegalName ?? "",

            gstTradeName:
              data?.hotel?.gstTradeName ?? hotelFromForm.gstTradeName ?? "",

            gstStateCode:
              data?.hotel?.gstStateCode ?? hotelFromForm.gstStateCode ?? "",

            gstVerifiedAt:
              data?.hotel?.gstVerifiedAt ?? hotelFromForm.gstVerifiedAt ?? null,

            hotelLogo:
              data?.hotel?.hotelLogo ||
              hotelFromForm.hotelLogo ||
              formData.hotelLogo,
          },
        };

        // ─────────────────────────────────────────────
        // SYNC PROFILE STATE
        // ─────────────────────────────────────────────

        setProfile(mergedData);

        // ─────────────────────────────────────────────
        // SYNC LOCAL STORAGE
        // ─────────────────────────────────────────────

        syncLocalStorageFromProfile(mergedData);

        // ─────────────────────────────────────────────
        // SYNC FORM STATE
        // ─────────────────────────────────────────────

        if (mergedData?.hotel) {
          const hotel = mergedData.hotel;

          const savedGstStatus = hotel.gstVerificationStatus || "NOT_PROVIDED";

          const savedGstin = hotel.gstNumber || "";

          const savedVerified = savedGstStatus === "VERIFIED" && !!savedGstin;

          setFormData((prev) => ({
            ...prev,

            hotelName: hotel.hotelName ?? prev.hotelName,

            hotelEmail: hotel.hotelEmail ?? prev.hotelEmail,

            hotelMobile: hotel.hotelMobile ?? prev.hotelMobile,

            gstNumber: savedGstin,

            gstVerificationStatus: savedGstStatus,

            gstLegalName: hotel.gstLegalName ?? prev.gstLegalName,

            gstTradeName: hotel.gstTradeName ?? prev.gstTradeName,

            gstStateCode: hotel.gstStateCode ?? prev.gstStateCode,

            gstVerifiedAt: hotel.gstVerifiedAt ?? prev.gstVerifiedAt,

            address: hotel.address ?? prev.address,

            city: hotel.city ?? prev.city,

            state: hotel.state ?? prev.state,

            stateCode: hotel.stateCode ?? prev.stateCode,

            country: hotel.country ?? prev.country,

            hotelLogo: hotel.hotelLogo ?? prev.hotelLogo,

            hotelLogoFile: null,
          }));

          // ─────────────────────────────────────────────
          // GST UI STATE
          // ─────────────────────────────────────────────

          setGstVerified(savedVerified);

          if (savedVerified) {
            setGstVerificationMessage(
              hotel.gstLegalName
                ? `Verified: ${hotel.gstLegalName}`
                : "GSTIN verified and saved successfully",
            );
          } else {
            setGstVerificationMessage("");
          }

          // ─────────────────────────────────────────────
          // LOGO
          // ─────────────────────────────────────────────

          if (hotel.hotelLogo) {
            setPreviewUrl(hotel.hotelLogo);
          }
        }

        showToast("Profile updated successfully!", "success");
        forceReloginAfterProfileSync();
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
        setSaving(false);
      }
    });
  };

  // ─── Change Password ─────────────────────────────────────────────────────

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    return runAction("handlePasswordSubmit", async () => {
      e.preventDefault();

      const errors: Record<string, string> = {};

      if (!passwordData.currentPassword) {
        errors.currentPassword = "Current password is required";
      }

      if (!passwordData.newPassword) {
        errors.newPassword = "New password is required";
      } else if (passwordData.newPassword.length < 6) {
        errors.newPassword = "Password must be at least 8 characters";
      } else if (passwordData.currentPassword === passwordData.newPassword) {
        errors.newPassword =
          "New password must be different from current password";
      }

      if (!passwordData.confirmPassword) {
        errors.confirmPassword = "Confirm password is required";
      } else if (passwordData.newPassword !== passwordData.confirmPassword) {
        errors.confirmPassword = "Passwords do not match";
      }

      if (Object.keys(errors).length > 0) {
        setFormErrors(errors);
        triggerPasswordShake();
        return;
      }

      setIsSubmitting(true);
      try {
        const branchId = localStorage.getItem("branch-id");
        const hotelId = localStorage.getItem("hotel-id");

        const payload: Record<string, unknown> = {
          currentPassword: passwordData.currentPassword,
          newPassword: passwordData.newPassword,
        };

        if (branchId) payload.branch_id = branchId;
        if (hotelId) payload.hotel_id = hotelId;

        const response = await server_post_json(profile_password, payload);

        if (response?.data?.success) {
          showToast("Password changed successfully!", "success");
          setPasswordData({
            currentPassword: "",
            newPassword: "",
            confirmPassword: "",
          });
          setFormErrors({});
        } else {
          showToast(
            response?.data?.message || "Failed to change password",
            "error",
          );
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

  // ─── Timings handlers ─────────────────────────────────────────────────────

  const handleTimingPickerChange = (
    field: "checkInTime" | "checkOutTime",
    part: "hour" | "minute" | "period",
    value: string,
  ) => {
    setTimingSettings((prev) => {
      const current = splitTime24ToPicker(prev[field]);
      const next = {
        hour: part === "hour" ? value : current.hour,
        minute: part === "minute" ? value : current.minute,
        period: (part === "period" ? value : current.period) as "AM" | "PM",
      };
      return {
        ...prev,
        [field]: combinePickerTo24h(next.hour, next.minute, next.period),
      };
    });
  };

  const handleResetTimings = () => {
    setTimingSettings({ ...DEFAULT_TIMINGS });
    showToast("Timings reset to defaults (not saved yet)", "info");
  };

  const handleSaveTimings = async (e: React.FormEvent) => {
    e.preventDefault();
    return runAction("handleSaveTimings", async () => {
      e.preventDefault();

      if (!canUpdateHotel) {
        showToast("You do not have permission to update timings", "error");
        return;
      }

      const checkIn12 = formatTimeTo12h(timingSettings.checkInTime);
      const checkOut12 = formatTimeTo12h(timingSettings.checkOutTime);

      if (!checkIn12 || !checkOut12) {
        showToast("Please select valid check-in and check-out times", "error");
        return;
      }

      setIsTimingSaving(true);
      try {
        const branchId = localStorage.getItem("branch-id");
        const hotelId = localStorage.getItem("hotel-id");

        const payload: Record<string, unknown> = {
          checkInTime: checkIn12,
          checkOutTime: checkOut12,
        };
        if (branchId) payload.branch_id = branchId;
        if (hotelId) payload.hotel_id = hotelId;

        const response = await server_post_json(
          profile_timings_update,
          payload,
        );

        if (!response?.data?.success) {
          showToast(
            response?.data?.message || "Failed to update timings",
            "error",
          );
          return;
        }

        const savedCheckIn = response?.data?.data?.checkInTime || checkIn12;
        const savedCheckOut = response?.data?.data?.checkOutTime || checkOut12;

        setTimingSettings({
          checkInTime:
            parseTimeTo24h(savedCheckIn) || DEFAULT_TIMINGS.checkInTime,
          checkOutTime:
            parseTimeTo24h(savedCheckOut) || DEFAULT_TIMINGS.checkOutTime,
        });

        // Sync profile + localStorage
        setProfile((prev) => {
          if (!prev) return prev;
          const next = {
            ...prev,
            hotel: prev.hotel
              ? {
                  ...prev.hotel,
                  checkInTime: savedCheckIn,
                  checkOutTime: savedCheckOut,
                }
              : prev.hotel,
          };
          syncLocalStorageFromProfile(next);
          return next;
        });

        showToast("Check-in / cutoff timings saved successfully!", "success");
        forceReloginAfterProfileSync();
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
        setIsTimingSaving(false);
      }
    });
  };

  // ─── UI Helpers ───────────────────────────────────────────────────────────

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case "HOTEL_HEAD":
        return "bg-purple-500/10 text-purple-600 border-purple-200";
      case "HOTEL_ADMIN":
        return "bg-blue-500/10 text-blue-600 border-blue-200";
      case "STAFF":
        return "bg-gray-500/10 text-gray-600 border-gray-200";
      default:
        return "bg-gray-500/10 text-gray-600 border-gray-200";
    }
  };

  const getRoleLabel = (role: string) => {
    switch (role) {
      case "HOTEL_HEAD":
        return "Hotel Head";
      case "HOTEL_ADMIN":
        return "Hotel Admin";
      case "STAFF":
        return "Staff";
      default:
        return role;
    }
  };

  const getRoleIcon = (role: string) => {
    switch (role) {
      case "HOTEL_HEAD":
        return <Shield className="w-4 h-4" />;
      case "HOTEL_ADMIN":
        return <UserCog className="w-4 h-4" />;
      case "STAFF":
        return <Briefcase className="w-4 h-4" />;
      default:
        return <User className="w-4 h-4" />;
    }
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "Never";
    return new Date(dateString).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // ─── Loading ──────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="mx-auto">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-48 mb-6"></div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-1">
              <div className="h-96 bg-gray-200 rounded-2xl"></div>
            </div>
            <div className="lg:col-span-2">
              <div className="h-[500px] bg-gray-200 rounded-2xl"></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ─── No Permission ────────────────────────────────────────────────────────

  if (!canViewProfile) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <Lock className="h-16 w-16 text-muted-foreground/30" />
        <h2 className="mt-4 text-2xl font-semibold text-foreground">
          Access Denied
        </h2>
        <p className="text-sm text-muted-foreground">
          You don't have permission to view profile
        </p>
      </div>
    );
  }

  // Picker display values
  const checkInPicker = splitTime24ToPicker(timingSettings.checkInTime);
  const checkOutPicker = splitTime24ToPicker(timingSettings.checkOutTime);

  // ─── Render ──────────────────────────────────────────────────────────────

  return (
    <div className="mx-auto">
      <ApiErrorAlert error={actionError} />

      {/* Toast Notification */}
      {toast.show && (
        <div
          className={`fixed top-4 right-4 z-50 p-4 rounded-lg shadow-lg flex items-center gap-3 min-w-[300px] ${
            toast.type === "success"
              ? "bg-green-50 border border-green-200"
              : toast.type === "error"
                ? "bg-red-50 border border-red-200"
                : toast.type === "warning"
                  ? "bg-yellow-50 border border-yellow-200"
                  : "bg-blue-50 border border-blue-200"
          }`}
        >
          <div
            className={`p-1 rounded-full ${
              toast.type === "success"
                ? "bg-green-100"
                : toast.type === "error"
                  ? "bg-red-100"
                  : toast.type === "warning"
                    ? "bg-yellow-100"
                    : "bg-blue-100"
            }`}
          >
            {toast.type === "success" ? (
              <Check className="w-5 h-5 text-green-600" />
            ) : toast.type === "error" ? (
              <AlertCircle className="w-5 h-5 text-red-600" />
            ) : toast.type === "warning" ? (
              <AlertTriangle className="w-5 h-5 text-yellow-600" />
            ) : (
              <AlertCircle className="w-5 h-5 text-blue-600" />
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
            <User className="w-6 h-6 text-primary" />
            Profile
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage your personal and hotel information
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* ─── SIDEBAR ────────────────────────────────────────────────────── */}
        <div className="lg:col-span-1">
          <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
            {/* Profile Avatar */}
            <div className="p-6 text-center border-b border-border">
              <div className="relative inline-block">
                <div className="h-24 w-24 rounded-full bg-primary/10 flex items-center justify-center mx-auto overflow-hidden">
                  {profile?.hotel?.hotelLogo ? (
                    <img
                      src={profile.hotel.hotelLogo}
                      alt="Profile"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-12 h-12 text-primary" />
                  )}
                </div>
                <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-green-500 border-2 border-white"></div>
              </div>
              <h2 className="mt-3 text-xl font-bold text-foreground">
                {profile?.user?.name}
              </h2>
              <p className="text-sm text-muted-foreground">
                {profile?.user?.email}
              </p>
              <span
                className={`mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${getRoleBadgeColor(profile?.user?.role || "")}`}
              >
                {getRoleIcon(profile?.user?.role || "")}
                {getRoleLabel(profile?.user?.role || "")}
              </span>
            </div>

            {/* Quick Info */}
            <div className="p-4 space-y-3 border-b border-border">
              <div className="flex items-center gap-3 text-sm">
                <Phone className="w-4 h-4 text-muted-foreground" />
                <span>{profile?.user?.mobile || "No mobile"}</span>
              </div>
              {profile?.branch && (
                <div className="flex items-center gap-3 text-sm">
                  <Home className="w-4 h-4 text-muted-foreground" />
                  <span>{profile.branch.branchName}</span>
                </div>
              )}
              <div className="flex items-center gap-3 text-sm">
                <Calendar className="w-4 h-4 text-muted-foreground" />
                <span>
                  Joined: {formatDate(profile?.user?.createdAt || null)}
                </span>
              </div>
              <div className="flex items-center gap-3 text-sm">
                <Clock className="w-4 h-4 text-muted-foreground" />
                <span>
                  Last Login: {formatDate(profile?.user?.lastLogin || null)}
                </span>
              </div>
            </div>

            {/* Tabs */}
            <div className="border-t border-border p-2 space-y-1">
              <button
                onClick={() => setActiveTab("profile")}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all ${
                  activeTab === "profile"
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted"
                }`}
              >
                <User className="w-4 h-4" />
                Profile
                <ChevronRight className="w-4 h-4 ml-auto" />
              </button>
              <button
                onClick={() => setActiveTab("password")}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all ${
                  activeTab === "password"
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted"
                }`}
              >
                <Lock className="w-4 h-4" />
                Password
                <ChevronRight className="w-4 h-4 ml-auto" />
              </button>
              {canUpdateHotel && (
                <button
                  onClick={() => setActiveTab("timing")}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all ${
                    activeTab === "timing"
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-muted"
                  }`}
                >
                  <Clock className="w-4 h-4" />
                  Check-in / Cutoff
                  <ChevronRight className="w-4 h-4 ml-auto" />
                </button>
              )}
              {canViewBranches &&
                profile?.branches &&
                profile.branches.length > 0 && (
                  <button
                    onClick={() => setActiveTab("branches")}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all ${
                      activeTab === "branches"
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    <Building className="w-4 h-4" />
                    Branches
                    <ChevronRight className="w-4 h-4 ml-auto" />
                  </button>
                )}
            </div>

            {/* Status */}
            <div className="border-t border-border p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Status</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                    profile?.user?.isActive
                      ? "bg-green-500/10 text-green-600"
                      : "bg-red-500/10 text-red-600"
                  }`}
                >
                  {profile?.user?.isActive ? "Active" : "Inactive"}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* ─── MAIN CONTENT ────────────────────────────────────────────────── */}
        <div className="lg:col-span-2">
          <div className="bg-card rounded-2xl border border-border shadow-sm p-6">
            {/* ─── PROFILE TAB ────────────────────────────────────────────── */}
            {activeTab === "profile" && (
              <div>
                <h3 className="text-lg font-semibold text-foreground mb-4">
                  Profile Details
                </h3>
                <form onSubmit={handleProfileSubmit} className="space-y-6">
                  <ApiErrorAlert error={actionError} />

                  {/* Personal Information */}
                  <div className="border-b border-border pb-4">
                    <h4 className="text-sm font-medium text-muted-foreground mb-3">
                      Personal Information
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Full Name *
                        </label>
                        <input
                          type="text"
                          name="name"
                          value={formData.name}
                          onChange={handleInputChange}
                          className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary ${
                            formErrors.name ? "border-red-500" : "border-border"
                          }`}
                          placeholder="Enter your name"
                          disabled={!canUpdateProfile}
                        />
                        {formErrors.name && (
                          <p className="text-xs text-red-500 mt-1">
                            {formErrors.name}
                          </p>
                        )}
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Mobile *
                        </label>
                        <input
                          type="tel"
                          name="mobile"
                          value={formData.mobile}
                          onChange={handleInputChange}
                          className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary ${
                            formErrors.mobile
                              ? "border-red-500"
                              : "border-border"
                          }`}
                          placeholder="Enter mobile number"
                          disabled={!canUpdateProfile}
                        />
                        {formErrors.mobile && (
                          <p className="text-xs text-red-500 mt-1">
                            {formErrors.mobile}
                          </p>
                        )}
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Email
                        </label>
                        <div className="relative">
                          <input
                            type="email"
                            name="email"
                            value={formData.email}
                            onChange={handleInputChange}
                            className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary ${
                              formErrors.email
                                ? "border-red-500"
                                : "border-border"
                            } ${isStaff ? "opacity-70 bg-gray-50 cursor-not-allowed" : ""}`}
                            placeholder="Enter email"
                            disabled={isStaff || !canUpdateProfile}
                            readOnly={isStaff}
                          />
                          {isStaff && (
                            <div className="absolute inset-0 flex items-center justify-end pr-3 pointer-events-none">
                              <span className="text-xs text-muted-foreground bg-gray-100 px-2 py-0.5 rounded">
                                Read Only
                              </span>
                            </div>
                          )}
                        </div>
                        {formErrors.email && (
                          <p className="text-xs text-red-500 mt-1">
                            {formErrors.email}
                          </p>
                        )}
                        {isStaff && (
                          <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                            <Lock className="w-3 h-3" />
                            Staff members cannot change email
                          </p>
                        )}
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Role
                        </label>
                        <div className="px-3 py-2 border border-border rounded-lg bg-gray-50 text-gray-700 flex items-center gap-2">
                          {getRoleIcon(profile?.user?.role || "")}
                          {getRoleLabel(profile?.user?.role || "")}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Hotel Information - Only Hotel Head / Admin */}
                  {canUpdateHotel && (
                    <div className="border-b border-border pb-4">
                      <h4 className="text-sm font-medium text-muted-foreground mb-3">
                        Hotel Information
                      </h4>

                      <div className="mb-4">
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Hotel Logo
                        </label>
                        <div className="flex items-center gap-4">
                          <div className="relative">
                            <input
                              type="file"
                              accept="image/*"
                              onChange={handleFileChange}
                              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                            />
                            <div className="w-24 h-24 rounded-lg border-2 border-dashed border-border flex items-center justify-center hover:border-primary transition-colors overflow-hidden bg-gray-50">
                              {previewUrl ? (
                                <img
                                  src={previewUrl}
                                  alt="Hotel Logo"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Upload className="w-8 h-8 text-muted-foreground" />
                              )}
                            </div>
                          </div>
                          <div>
                            <p className="text-sm text-muted-foreground">
                              Click to upload new logo
                            </p>
                            <p className="text-xs text-muted-foreground">
                              PNG, JPG (Max 2MB)
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Hotel Name
                          </label>
                          <input
                            type="text"
                            name="hotelName"
                            value={formData.hotelName}
                            onChange={handleInputChange}
                            className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                            placeholder="Enter hotel name"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Hotel Email
                          </label>
                          <input
                            type="email"
                            name="hotelEmail"
                            value={formData.hotelEmail}
                            onChange={handleInputChange}
                            className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                            placeholder="Enter hotel email"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Hotel Mobile
                          </label>
                          <input
                            type="tel"
                            name="hotelMobile"
                            value={formData.hotelMobile}
                            onChange={handleInputChange}
                            className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                            placeholder="Enter hotel mobile"
                          />
                        </div>
                        <div className="md:col-span-2">
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            GST Number
                          </label>

                          <div className="flex gap-2">
                            <input
                              type="text"
                              name="gstNumber"
                              value={formData.gstNumber}
                              onChange={(e) => {
                                const value = e.target.value
                                  .toUpperCase()
                                  .replace(/\s/g, "")
                                  .slice(0, 15);

                                const savedGstin =
                                  profile?.hotel?.gstNumber
                                    ?.trim()
                                    .toUpperCase() || "";

                                const isSameAsSaved =
                                  !!savedGstin &&
                                  value === savedGstin &&
                                  profile?.hotel?.gstVerificationStatus ===
                                    "VERIFIED";

                                if (isSameAsSaved) {
                                  // User same already-verified GSTIN par wapas aa gaya.
                                  // Saved verification data restore karo.
                                  setFormData((prev) => ({
                                    ...prev,

                                    gstNumber: value,

                                    gstVerificationStatus: "VERIFIED",

                                    gstLegalName:
                                      profile?.hotel?.gstLegalName || "",

                                    gstTradeName:
                                      profile?.hotel?.gstTradeName || "",

                                    gstStateCode:
                                      profile?.hotel?.gstStateCode ||
                                      value.substring(0, 2) ||
                                      "",

                                    gstVerifiedAt:
                                      profile?.hotel?.gstVerifiedAt || null,
                                  }));

                                  setGstVerified(true);

                                  setGstVerificationMessage(
                                    profile?.hotel?.gstLegalName
                                      ? `Verified: ${profile.hotel.gstLegalName}`
                                      : "GSTIN verified",
                                  );
                                } else {
                                  // GST changed -> old verified data must not survive.
                                  setFormData((prev) => ({
                                    ...prev,

                                    gstNumber: value,

                                    gstVerificationStatus: "NOT_PROVIDED",

                                    gstLegalName: "",
                                    gstTradeName: "",
                                    gstStateCode: "",
                                    gstVerifiedAt: null,
                                  }));

                                  setGstVerified(false);
                                  setGstVerificationMessage("");
                                }

                                if (formErrors.gstNumber) {
                                  setFormErrors((prev) => ({
                                    ...prev,
                                    gstNumber: "",
                                  }));
                                }
                              }}
                              className={`flex-1 px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary ${
                                formErrors.gstNumber
                                  ? "border-red-500"
                                  : gstVerified
                                    ? "border-green-500 bg-green-50"
                                    : "border-border"
                              }`}
                              placeholder="Enter 15-character GSTIN"
                              maxLength={15}
                            />

                            <button
                              type="button"
                              onClick={handleVerifyGST}
                              disabled={
                                gstVerifying || !formData.gstNumber.trim()
                              }
                              className="px-4 py-2 rounded-lg bg-primary text-primary-foreground font-medium flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap min-w-[110px]"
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

                          {formErrors.gstNumber && (
                            <p className="mt-1 text-xs text-red-500 flex items-center gap-1">
                              <AlertCircle className="w-3 h-3" />
                              {formErrors.gstNumber}
                            </p>
                          )}

                          {gstVerificationMessage && (
                            <p
                              className={`text-xs mt-1 flex items-center gap-1 ${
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
                          )}

                          {!gstVerified && (
                            <p className="text-xs text-muted-foreground mt-1">
                              Enter 15-character GSTIN and verify before saving.
                            </p>
                          )}

                          {/* ─────────────────────────────────────────────
      VERIFIED GST DETAILS
  ───────────────────────────────────────────── */}

                          {gstVerified && (
                            <div className="mt-4 overflow-hidden rounded-xl border border-green-200 bg-green-50/40">
                              <div className="flex items-center justify-between gap-3 border-b border-green-200 bg-green-50 px-4 py-3">
                                <div className="flex items-center gap-2">
                                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-green-100">
                                    <Check className="h-4 w-4 text-green-700" />
                                  </div>

                                  <div>
                                    <p className="text-sm font-semibold text-green-900">
                                      GSTIN Verified
                                    </p>

                                    <p className="text-xs text-green-700">
                                      Verified GST registration details
                                    </p>
                                  </div>
                                </div>

                                <span className="rounded-full border border-green-200 bg-white px-2.5 py-1 text-xs font-medium text-green-700">
                                  VERIFIED
                                </span>
                              </div>

                              <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2">
                                {/* GSTIN */}
                                <div>
                                  <p className="mb-1 text-xs font-medium text-muted-foreground">
                                    GSTIN
                                  </p>

                                  <div className="rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium text-foreground">
                                    {formData.gstNumber || "—"}
                                  </div>
                                </div>

                                {/* GST STATE CODE */}
                                <div>
                                  <p className="mb-1 text-xs font-medium text-muted-foreground">
                                    GST State Code
                                  </p>

                                  <div className="rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium text-foreground">
                                    {formData.gstStateCode || "—"}
                                  </div>
                                </div>

                                {/* LEGAL NAME */}
                                <div className="md:col-span-2">
                                  <p className="mb-1 text-xs font-medium text-muted-foreground">
                                    Legal Name
                                  </p>

                                  <div className="min-h-[40px] rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium text-foreground">
                                    {formData.gstLegalName ||
                                      "Not provided by GST service"}
                                  </div>
                                </div>

                                {/* TRADE NAME */}
                                <div className="md:col-span-2">
                                  <p className="mb-1 text-xs font-medium text-muted-foreground">
                                    Trade Name
                                  </p>

                                  <div className="min-h-[40px] rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium text-foreground">
                                    {formData.gstTradeName ||
                                      "Not provided by GST service"}
                                  </div>
                                </div>

                                {/* STATUS */}
                                <div>
                                  <p className="mb-1 text-xs font-medium text-muted-foreground">
                                    Verification Status
                                  </p>

                                  <div className="flex min-h-[40px] items-center gap-2 rounded-lg border border-green-200 bg-white px-3 py-2 text-sm font-medium text-green-700">
                                    <Check className="h-4 w-4" />
                                    {formData.gstVerificationStatus}
                                  </div>
                                </div>

                                {/* VERIFIED DATE */}
                                <div>
                                  <p className="mb-1 text-xs font-medium text-muted-foreground">
                                    Verified At
                                  </p>

                                  <div className="min-h-[40px] rounded-lg border border-border bg-white px-3 py-2 text-sm text-foreground">
                                    {formData.gstVerifiedAt
                                      ? new Date(
                                          formData.gstVerifiedAt,
                                        ).toLocaleString("en-IN", {
                                          day: "2-digit",
                                          month: "short",
                                          year: "numeric",
                                          hour: "2-digit",
                                          minute: "2-digit",
                                        })
                                      : "—"}
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                        <div className="md:col-span-2">
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Address
                          </label>
                          <input
                            type="text"
                            name="address"
                            value={formData.address}
                            onChange={handleInputChange}
                            className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                            placeholder="Enter address"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            City
                          </label>
                          <input
                            type="text"
                            name="city"
                            value={formData.city}
                            onChange={handleInputChange}
                            className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                            placeholder="Enter city"
                          />
                        </div>

                        {/* Country Dropdown */}
                        <div className="relative" ref={countryDropdownRef}>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Country
                          </label>
                          <div
                            onClick={() =>
                              setShowCountryDropdown((prev) => !prev)
                            }
                            className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-border bg-white px-3 py-2 text-sm"
                          >
                            <span
                              className={
                                formData.country
                                  ? "text-foreground"
                                  : "text-muted-foreground"
                              }
                            >
                              {formData.country || "Select Country"}
                            </span>
                            <ChevronDown
                              className={`h-4 w-4 text-muted-foreground transition-transform ${showCountryDropdown ? "rotate-180" : ""}`}
                            />
                          </div>

                          {showCountryDropdown && (
                            <div className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-lg border border-border bg-white shadow-xl">
                              <div className="border-b border-border p-2">
                                <input
                                  type="text"
                                  value={countryInput}
                                  onChange={(e) =>
                                    setCountryInput(e.target.value)
                                  }
                                  onClick={(e) => e.stopPropagation()}
                                  className="w-full rounded-md border border-border px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-primary"
                                  placeholder="Search country..."
                                  autoFocus
                                />
                              </div>
                              <div className="max-h-48 overflow-y-auto">
                                {filteredCountries.length === 0 ? (
                                  <p className="py-4 text-center text-sm text-muted-foreground">
                                    No countries found
                                  </p>
                                ) : (
                                  filteredCountries.map((c) => (
                                    <button
                                      key={c.isoCode}
                                      type="button"
                                      onClick={() =>
                                        handleCountrySelect(c.name)
                                      }
                                      className={`w-full border-b border-border px-4 py-2.5 text-left text-sm last:border-0 transition-colors hover:bg-primary/5 ${
                                        formData.country === c.name
                                          ? "bg-primary/10 font-medium text-primary"
                                          : "text-foreground"
                                      }`}
                                    >
                                      {c.name}
                                    </button>
                                  ))
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* State Dropdown */}
                        <div className="relative" ref={stateDropdownRef}>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            State
                          </label>
                          <div
                            onClick={() => {
                              if (formData.country) {
                                setShowStateDropdown((prev) => !prev);
                              }
                            }}
                            className={`flex w-full cursor-pointer items-center justify-between rounded-lg border border-border bg-white px-3 py-2 text-sm ${
                              !formData.country
                                ? "opacity-60 cursor-not-allowed"
                                : ""
                            }`}
                          >
                            <span
                              className={
                                formData.state
                                  ? "text-foreground"
                                  : "text-muted-foreground"
                              }
                            >
                              {formData.state ||
                                (formData.country
                                  ? "Select State"
                                  : "Select country first")}
                            </span>
                            <ChevronDown
                              className={`h-4 w-4 text-muted-foreground transition-transform ${showStateDropdown ? "rotate-180" : ""}`}
                            />
                          </div>

                          {showStateDropdown && formData.country && (
                            <div className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-lg border border-border bg-white shadow-xl">
                              <div className="border-b border-border p-2">
                                <input
                                  type="text"
                                  value={stateInput}
                                  onChange={(e) =>
                                    setStateInput(e.target.value)
                                  }
                                  onClick={(e) => e.stopPropagation()}
                                  className="w-full rounded-md border border-border px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-primary"
                                  placeholder="Search state..."
                                  autoFocus
                                />
                              </div>
                              <div className="max-h-48 overflow-y-auto">
                                {filteredStates.length === 0 ? (
                                  <p className="py-4 text-center text-sm text-muted-foreground">
                                    No states found
                                  </p>
                                ) : (
                                  filteredStates.map((s) => (
                                    <button
                                      key={s.isoCode}
                                      type="button"
                                      onClick={() => handleStateSelect(s.name)}
                                      className={`w-full border-b border-border px-4 py-2.5 text-left text-sm last:border-0 transition-colors hover:bg-primary/5 ${
                                        formData.state === s.name
                                          ? "bg-primary/10 font-medium text-primary"
                                          : "text-foreground"
                                      }`}
                                    >
                                      {s.name}
                                    </button>
                                  ))
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* State Code (auto-filled, read-only) */}
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            State Code
                          </label>
                          <input
                            type="text"
                            value={formData.stateCode}
                            readOnly
                            className="w-full cursor-not-allowed rounded-lg border border-border bg-gray-50 px-3 py-2 text-sm text-foreground"
                            placeholder="Auto from state"
                          />
                          <p className="mt-1 text-xs text-muted-foreground">
                            Automatically set when you select a state
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {canUpdateProfile && (
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={
                          isSubmitting ||
                          saving ||
                          isActionPending("handleProfileSubmit")
                        }
                        className="px-6 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg transition-all font-medium flex items-center gap-2 disabled:opacity-70"
                      >
                        {saving ? (
                          <>
                            <RefreshCw className="w-4 h-4 animate-spin" />
                            Saving...
                          </>
                        ) : (
                          <>
                            <Save className="w-4 h-4" />
                            Save Profile
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </form>
              </div>
            )}

            {/* ─── PASSWORD TAB ────────────────────────────────────────────── */}
            {activeTab === "password" && (
              <div>
                <style>{`@keyframes password-shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-6px)}40%,80%{transform:translateX(6px)}}.password-shake{animation:password-shake .45s ease-in-out}`}</style>
                <div className="mb-5">
                  <h3 className="text-lg font-semibold text-foreground">
                    Change Password
                  </h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    Keep your account secure with a strong password.
                  </p>
                </div>

                {passwordResetMode === "change" && (
                  <form
                    onSubmit={handlePasswordSubmit}
                    className={`space-y-4 max-w-[auto] ${passwordShake ? "password-shake" : ""}`}
                  >
                    <ApiErrorAlert error={actionError} />

                    {(
                      [
                        {
                          key: "currentPassword",
                          label: "Current Password",
                          placeholder: "Enter current password",
                          visible: showPassword.current,
                          toggle: () =>
                            setShowPassword((p) => ({
                              ...p,
                              current: !p.current,
                            })),
                        },
                        {
                          key: "newPassword",
                          label: "New Password",
                          placeholder: "Enter new password (min 6 characters)",
                          visible: showPassword.new,
                          toggle: () =>
                            setShowPassword((p) => ({ ...p, new: !p.new })),
                        },
                        {
                          key: "confirmPassword",
                          label: "Confirm New Password",
                          placeholder: "Confirm new password",
                          visible: showPassword.confirm,
                          toggle: () =>
                            setShowPassword((p) => ({
                              ...p,
                              confirm: !p.confirm,
                            })),
                        },
                      ] as const
                    ).map((field) => (
                      <div key={field.key}>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          {field.label} *
                        </label>
                        <div className="relative">
                          <input
                            type={field.visible ? "text" : "password"}
                            name={field.key}
                            value={passwordData[field.key]}
                            onChange={handlePasswordChange}
                            autoComplete="off"
                            className={`w-full px-3 py-2.5 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary pr-10 ${formErrors[field.key] ? "border-red-500 bg-red-50/30" : "border-border"}`}
                            placeholder={field.placeholder}
                          />
                          <button
                            type="button"
                            onClick={field.toggle}
                            aria-label={
                              field.visible ? "Hide password" : "Show password"
                            }
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                          >
                            {field.visible ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                        {formErrors[field.key] && (
                          <span className="text-xs text-red-500 mt-1 block">
                            {formErrors[field.key]}
                          </span>
                        )}
                      </div>
                    ))}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setResetEmail(profile?.user?.email || "");
                          setPasswordResetMode("email");
                          setFormErrors({});
                        }}
                        className="text-sm font-medium text-primary hover:underline text-left"
                      >
                        Forgot current password? Reset with email OTP
                      </button>
                      <button
                        type="submit"
                        disabled={
                          isSubmitting ||
                          isActionPending("handlePasswordSubmit")
                        }
                        className="px-6 py-2.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg transition-all font-medium flex items-center justify-center gap-2 disabled:opacity-70"
                      >
                        {isSubmitting ? (
                          <>
                            <RefreshCw className="w-4 h-4 animate-spin" />
                            Changing...
                          </>
                        ) : (
                          <>
                            <Lock className="w-4 h-4" />
                            Change Password
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                )}

                {passwordResetMode === "email" && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void sendProfileResetOtp();
                    }}
                    className={`space-y-4 max-w-md ${passwordShake ? "password-shake" : ""}`}
                  >
                    <ApiErrorAlert error={actionError} />

                    <div className="rounded-xl border border-border bg-muted/40 p-4">
                      <p className="text-sm text-muted-foreground">
                        We’ll send a 6-digit verification code to your
                        registered email address.
                      </p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">
                        Email address
                      </label>
                      <input
                        type="email"
                        value={resetEmail}
                        onChange={(e) => {
                          setResetEmail(e.target.value);
                          setFormErrors((p) => ({ ...p, resetEmail: "" }));
                        }}
                        className={`w-full px-3 py-2.5 border rounded-lg outline-none focus:ring-2 focus:ring-primary ${formErrors.resetEmail ? "border-red-500" : "border-border"}`}
                        placeholder="Enter registered email"
                      />
                      {formErrors.resetEmail && (
                        <p className="text-xs text-red-500 mt-1">
                          {formErrors.resetEmail}
                        </p>
                      )}
                    </div>
                    <div className="flex justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          profileResetToken.current = "";
                          setPasswordResetMode("change");
                          setFormErrors({});
                        }}
                        className="px-4 py-2 rounded-lg border border-border text-sm"
                      >
                        Back
                      </button>
                      <button
                        type="submit"
                        disabled={
                          isSubmitting || isActionPending("sendProfileResetOtp")
                        }
                        className="px-5 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-60"
                      >
                        {isSubmitting ? "Sending..." : "Send OTP"}
                      </button>
                    </div>
                  </form>
                )}

                {passwordResetMode === "otp" && (
                  <div
                    className={`space-y-5 max-w-md ${passwordShake ? "password-shake" : ""}`}
                  >
                    <div>
                      <h4 className="font-medium text-foreground">
                        Verify your email
                      </h4>
                      <p className="text-sm text-muted-foreground mt-1">
                        Enter the 6-digit code sent to{" "}
                        <span className="font-medium text-foreground">
                          {resetEmail}
                        </span>
                        .
                      </p>
                    </div>
                    <div
                      className="flex gap-2 sm:gap-3"
                      onPaste={handleResetOtpPaste}
                    >
                      {resetOtp.map((digit, index) => (
                        <input
                          key={index}
                          ref={(el) => {
                            resetOtpRefs.current[index] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          autoComplete={index === 0 ? "one-time-code" : "off"}
                          maxLength={1}
                          value={digit}
                          onChange={(e) =>
                            handleResetOtpChange(index, e.target.value)
                          }
                          onKeyDown={(e) => {
                            if (
                              e.key === "Backspace" &&
                              !resetOtp[index] &&
                              index > 0
                            )
                              resetOtpRefs.current[index - 1]?.focus();
                          }}
                          className={`h-12 min-w-0 flex-1 rounded-lg border text-center text-lg font-semibold outline-none focus:ring-2 focus:ring-primary ${formErrors.resetOtp ? "border-red-500" : "border-border"}`}
                          aria-label={`OTP digit ${index + 1}`}
                        />
                      ))}
                    </div>
                    {formErrors.resetOtp && (
                      <p className="text-xs text-red-500">
                        {formErrors.resetOtp}
                      </p>
                    )}
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">
                        {resetTimer > 0
                          ? `Resend OTP in 00:${String(resetTimer).padStart(2, "0")}`
                          : "Didn't receive the code?"}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleResendProfileOtp()}
                        disabled={
                          resetTimer > 0 ||
                          resendingResetOtp ||
                          isSubmitting ||
                          isActionPending("handleResendProfileOtp")
                        }
                        className="font-medium text-primary disabled:text-muted-foreground disabled:cursor-not-allowed"
                      >
                        {resendingResetOtp ? "Resending..." : "Resend OTP"}
                      </button>
                    </div>
                    <div className="flex justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setPasswordResetMode("email");
                          setFormErrors({});
                        }}
                        className="px-4 py-2 rounded-lg border border-border text-sm"
                      >
                        Back
                      </button>
                      <button
                        type="button"
                        disabled={
                          resetOtp.join("").length !== 6 || isSubmitting
                        }
                        onClick={() => {
                          setPasswordResetMode("reset");
                          setFormErrors({});
                        }}
                        className="px-5 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-60"
                      >
                        Continue
                      </button>
                    </div>
                  </div>
                )}

                {passwordResetMode === "reset" && (
                  <form
                    onSubmit={submitProfileResetPassword}
                    className={`space-y-4 max-w-md ${passwordShake ? "password-shake" : ""}`}
                  >
                    <ApiErrorAlert error={actionError} />

                    {(
                      [
                        {
                          key: "newPassword",
                          label: "New Password",
                          visible: resetShowPassword.new,
                          toggle: () =>
                            setResetShowPassword((p) => ({
                              ...p,
                              new: !p.new,
                            })),
                        },
                        {
                          key: "confirmPassword",
                          label: "Confirm New Password",
                          visible: resetShowPassword.confirm,
                          toggle: () =>
                            setResetShowPassword((p) => ({
                              ...p,
                              confirm: !p.confirm,
                            })),
                        },
                      ] as const
                    ).map((field) => (
                      <div key={field.key}>
                        <label className="block text-sm font-medium mb-1">
                          {field.label} *
                        </label>
                        <div className="relative">
                          <input
                            type={field.visible ? "text" : "password"}
                            value={resetPasswordData[field.key]}
                            onChange={(e) => {
                              setResetPasswordData((p) => ({
                                ...p,
                                [field.key]: e.target.value,
                              }));
                              setFormErrors((p) => ({
                                ...p,
                                [field.key === "newPassword"
                                  ? "resetNewPassword"
                                  : "resetConfirmPassword"]: "",
                              }));
                            }}
                            className={`w-full px-3 py-2.5 pr-10 border rounded-lg outline-none focus:ring-2 focus:ring-primary ${formErrors[field.key === "newPassword" ? "resetNewPassword" : "resetConfirmPassword"] ? "border-red-500" : "border-border"}`}
                            placeholder={
                              field.key === "newPassword"
                                ? "At least 6 characters"
                                : "Confirm new password"
                            }
                          />
                          <button
                            type="button"
                            onClick={field.toggle}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                          >
                            {field.visible ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                        {formErrors[
                          field.key === "newPassword"
                            ? "resetNewPassword"
                            : "resetConfirmPassword"
                        ] && (
                          <p className="text-xs text-red-500 mt-1">
                            {
                              formErrors[
                                field.key === "newPassword"
                                  ? "resetNewPassword"
                                  : "resetConfirmPassword"
                              ]
                            }
                          </p>
                        )}
                      </div>
                    ))}
                    <div className="flex justify-between gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setPasswordResetMode("otp")}
                        className="px-4 py-2 rounded-lg border border-border text-sm"
                      >
                        Back
                      </button>
                      <button
                        type="submit"
                        disabled={
                          isSubmitting ||
                          isActionPending("submitProfileResetPassword")
                        }
                        className="px-5 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-60"
                      >
                        {isSubmitting ? "Updating..." : "Reset Password"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* ─── TIMING TAB ──────────────────────────────────────────────── */}
            {activeTab === "timing" && canUpdateHotel && (
              <div>
                <div className="mb-5">
                  <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
                    <Clock className="w-5 h-5 text-primary" />
                    Check-in / Cutoff Timings
                  </h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    Configure daily check-in time and check-out / billing cutoff
                    time used for booking billing calculations.
                  </p>
                </div>

                <form
                  onSubmit={handleSaveTimings}
                  className="space-y-6 max-w-xl"
                >
                  <ApiErrorAlert error={actionError} />

                  {/* Daily Check-in Time */}
                  <div className="rounded-xl border border-border bg-muted/20 p-4">
                    <label className="block text-sm font-medium text-foreground mb-2">
                      Daily Check-in Time
                    </label>
                    <p className="text-xs text-muted-foreground mb-3">
                      Guests can typically check in from this time. Default:
                      12:00 PM
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={checkInPicker.hour}
                        onChange={(e) =>
                          handleTimingPickerChange(
                            "checkInTime",
                            "hour",
                            e.target.value,
                          )
                        }
                        className="w-20 px-2 py-2.5 border border-border rounded-lg bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                        aria-label="Check-in hour"
                      >
                        {HOUR_OPTIONS.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                      <span className="text-muted-foreground font-medium">
                        :
                      </span>
                      <select
                        value={checkInPicker.minute}
                        onChange={(e) =>
                          handleTimingPickerChange(
                            "checkInTime",
                            "minute",
                            e.target.value,
                          )
                        }
                        className="w-20 px-2 py-2.5 border border-border rounded-lg bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                        aria-label="Check-in minute"
                      >
                        {MINUTE_OPTIONS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                      <select
                        value={checkInPicker.period}
                        onChange={(e) =>
                          handleTimingPickerChange(
                            "checkInTime",
                            "period",
                            e.target.value,
                          )
                        }
                        className="w-20 px-2 py-2.5 border border-border rounded-lg bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                        aria-label="Check-in period"
                      >
                        <option value="AM">AM</option>
                        <option value="PM">PM</option>
                      </select>
                      <span className="ml-2 text-sm text-muted-foreground">
                        → {formatTimeTo12h(timingSettings.checkInTime)}
                      </span>
                    </div>
                  </div>

                  {/* Check-out / Billing Cutoff */}
                  <div className="rounded-xl border border-border bg-muted/20 p-4">
                    <label className="block text-sm font-medium text-foreground mb-2">
                      Check-out / Billing Cutoff Time
                    </label>
                    <p className="text-xs text-muted-foreground mb-3">
                      Used as the billing cutoff for room charges. Default:
                      10:00 AM
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={checkOutPicker.hour}
                        onChange={(e) =>
                          handleTimingPickerChange(
                            "checkOutTime",
                            "hour",
                            e.target.value,
                          )
                        }
                        className="w-20 px-2 py-2.5 border border-border rounded-lg bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                        aria-label="Check-out hour"
                      >
                        {HOUR_OPTIONS.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                      <span className="text-muted-foreground font-medium">
                        :
                      </span>
                      <select
                        value={checkOutPicker.minute}
                        onChange={(e) =>
                          handleTimingPickerChange(
                            "checkOutTime",
                            "minute",
                            e.target.value,
                          )
                        }
                        className="w-20 px-2 py-2.5 border border-border rounded-lg bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                        aria-label="Check-out minute"
                      >
                        {MINUTE_OPTIONS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                      <select
                        value={checkOutPicker.period}
                        onChange={(e) =>
                          handleTimingPickerChange(
                            "checkOutTime",
                            "period",
                            e.target.value,
                          )
                        }
                        className="w-20 px-2 py-2.5 border border-border rounded-lg bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                        aria-label="Check-out period"
                      >
                        <option value="AM">AM</option>
                        <option value="PM">PM</option>
                      </select>
                      <span className="ml-2 text-sm text-muted-foreground">
                        → {formatTimeTo12h(timingSettings.checkOutTime)}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-lg border border-blue-200 bg-blue-50/50 px-4 py-3 text-sm text-blue-800">
                    <p className="font-medium mb-1">How these are used</p>
                    <ul className="list-disc list-inside text-xs space-y-0.5 text-blue-700">
                      <li>
                        Check-in time is the standard arrival time for guests.
                      </li>
                      <li>
                        Check-out / cutoff drives billing day calculations
                        (snapshot per booking).
                      </li>
                      <li>
                        Changing timings here does not alter past bookings.
                      </li>
                    </ul>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={handleResetTimings}
                      disabled={isTimingSaving}
                      className="px-4 py-2.5 rounded-lg border border-border text-sm font-medium text-muted-foreground hover:bg-muted transition-colors disabled:opacity-60"
                    >
                      Reset to defaults
                    </button>
                    <button
                      type="submit"
                      disabled={
                        isTimingSaving || isActionPending("handleSaveTimings")
                      }
                      className="px-6 py-2.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg transition-all font-medium flex items-center justify-center gap-2 disabled:opacity-70"
                    >
                      {isTimingSaving ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          Saving...
                        </>
                      ) : (
                        <>
                          <Save className="w-4 h-4" />
                          Save Timings
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* ─── BRANCHES TAB ────────────────────────────────────────────── */}
            {activeTab === "branches" &&
              canViewBranches &&
              profile?.branches && (
                <div>
                  <h3 className="text-lg font-semibold text-foreground mb-4">
                    Branches
                  </h3>
                  <div className="space-y-3">
                    {profile.branches.map((branch) => (
                      <div
                        key={branch.branch_id}
                        className={`flex items-center justify-between p-4 rounded-xl border ${
                          branch.isActive
                            ? "border-border"
                            : "border-red-200 bg-red-50/30"
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <Building className="w-4 h-4 text-primary" />
                            <span className="font-medium text-foreground">
                              {branch.branchName}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              ({branch.branchCode})
                            </span>
                          </div>
                          {(branch.address || branch.city || branch.state) && (
                            <p className="text-sm text-muted-foreground mt-1">
                              {[branch.address, branch.city, branch.state]
                                .filter(Boolean)
                                .join(", ")}
                            </p>
                          )}
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                            branch.isActive
                              ? "bg-green-500/10 text-green-600"
                              : "bg-red-500/10 text-red-600"
                          }`}
                        >
                          {branch.isActive ? "Active" : "Inactive"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
          </div>
        </div>
      </div>

      {/* Profile sync → please login again */}
      <AlertDialog
        open={showReloginDialog}
        onOpenChange={() => {
          /* No additional action is required. */
        }}
      >
        <AlertDialogContent className="sm:max-w-md">
          <ApiErrorAlert error={actionError} />

          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-lg">
              <Check className="h-5 w-5 text-green-600" />
              Profile updated successfully!
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-muted-foreground space-y-2 pt-1">
              <p>Your profile changes have been synced with the server.</p>
              <p className="font-medium text-foreground">
                Please log in again so everything stays in sync.
              </p>
              <p className="text-xs text-muted-foreground">
                You’ll be signed out automatically in a moment…
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
