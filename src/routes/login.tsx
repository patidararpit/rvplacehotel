import { ApiErrorAlert } from "@/components/ApiErrorAlert";
import { FormField, PasswordField } from "@/components/auth/AuthFields";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useAuthSession } from "@/hooks/useAuthSession";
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
  login,
  resend_otp,
  reset_password,
  server_post_json,
  verify_forgot_otp,
} from "@/services/Serviceconnection";
import type { SessionUser } from "@/types/session";
import { createFileRoute, Navigate, useNavigate } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import Cookies from "js-cookie";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Mail,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
const logo = "/assets/rb_palace.webp";

export const Route = createFileRoute("/login")({
  component: AuthPage,
});

type ValidationRules = {
  [key: string]: (val: string) => string;
};

// ─── Default timing settings (hotel-local wall clock, HH:mm 24-hour) ─────────
const DEFAULT_CHECK_IN_TIME = "12:00";
const DEFAULT_CHECK_OUT_TIME = "10:00";

const resolveTiming = (
  backendValue: string | undefined | null,
  backendAlt: string | undefined | null,
  localStorageKey: string,
  fallback: string,
): string => {
  const backendTime = backendValue || backendAlt;
  if (backendTime) return backendTime;

  const localTime = localStorage.getItem(localStorageKey);
  if (localTime) return localTime;

  return fallback;
};

const rules: ValidationRules = {
  email: (v) =>
    !v.trim()
      ? "Email is required"
      : !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(v.trim())
        ? "Enter a valid email"
        : "",
  password: (v) =>
    !v ? "Password is required" : v.length < 4 ? "Minimum 4 characters" : "",
  newPassword: (v) =>
    !v
      ? "New password is required"
      : v.length < 8
        ? "Minimum 8 characters"
        : "",
};

// ─── localStorage save ────────────────────────────────────────────────────────
function saveAuthToLocalStorage(token: string, user: SessionUser) {
  localStorage.setItem("hotel-user", JSON.stringify(user || {}));
  localStorage.setItem("hotel-role", user?.role || "");
  localStorage.setItem("hotel-id", user?.hotel_id || user?.hotelId || "");
  localStorage.setItem("hotel-name", user?.hotelName || "");
  localStorage.setItem("hotel-email", user?.email || "");
  localStorage.setItem("user-id", user?.user_id || user?._id || "");
  localStorage.setItem("user-avatar", user?.avatar || "");
  localStorage.setItem("hotel-logo", user?.hotelLogo || "");
  localStorage.setItem("branch-id", user?.branch_id || user?.branchId || "");
  localStorage.setItem("branch-name", user?.branchName || "");
  localStorage.setItem("branch-code", user?.branchCode || "");
  localStorage.setItem(
    "user-permissions",
    JSON.stringify(asArray(user?.permissions)),
  );

  const gstNumber = user?.gstNumber || "";
  const gstVerificationStatus = user?.gstVerificationStatus || "NOT_PROVIDED";
  localStorage.setItem("hotel-gst", gstNumber);
  localStorage.setItem("hotel-gst-status", gstVerificationStatus);

  const hotelLocation = {
    state: user?.state || "",
    city: user?.city || "",
    country: user?.country || "India",
    stateCode: user?.stateCode || "",
  };
  localStorage.setItem("hotel-location", JSON.stringify(hotelLocation));
  localStorage.setItem("hotel-state", user?.state || "");
  localStorage.setItem("hotel-city", user?.city || "");
  localStorage.setItem("hotel-country", user?.country || "India");
  localStorage.setItem("hotel-state-code", user?.stateCode || "");

  let existingTiming: { checkInTime?: string; checkOutTime?: string } = {};
  try {
    const raw = localStorage.getItem("hotel-timing-settings");
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
        existingTiming = parsed as typeof existingTiming;
    }
  } catch {
    /* No additional action is required. */
  }

  const checkInTime =
    user?.checkInTime ||
    user?.check_in_time ||
    existingTiming.checkInTime ||
    localStorage.getItem("hotel-check-in-time") ||
    DEFAULT_CHECK_IN_TIME;

  const checkOutTime =
    user?.checkOutTime ||
    user?.check_out_time ||
    existingTiming.checkOutTime ||
    localStorage.getItem("hotel-check-out-time") ||
    DEFAULT_CHECK_OUT_TIME;

  localStorage.setItem("hotel-check-in-time", checkInTime);
  localStorage.setItem("hotel-check-out-time", checkOutTime);
  localStorage.setItem(
    "hotel-timing-settings",
    JSON.stringify({ checkInTime, checkOutTime }),
  );
  // Commit the token after its user and metadata are ready for the protected route.
  localStorage.setItem("hotel-auth", token);
}

// ─── FormField ────────────────────────────────────────────────────────────────

// ─── PasswordField ────────────────────────────────────────────────────────────

const getErrorMessage = getApiErrorMessage;

// ─── AuthPage ─────────────────────────────────────────────────────────────────
function AuthPage() {
  const scheduleTimeout = useSafeTimeout();

  const {
    actionError,
    clearActionError,
    reportActionError,
    runAction,
    isActionPending,
  } = useAsyncAction();

  const routerNavigate = useNavigate();
  const isLoggedIn = useAuthSession();
  const [showDefaultCredentials, setShowDefaultCredentials] = useState(true);
  // Flow State: 'LOGIN' | 'FORGOT_EMAIL' | 'VERIFY_OTP' | 'RESET_PASSWORD'
  const [authStep, setAuthStep] = useState<
    "LOGIN" | "FORGOT_EMAIL" | "VERIFY_OTP" | "RESET_PASSWORD"
  >("LOGIN");

  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<{ [k: string]: string }>({});

  // Form States
  const [form, setForm] = useState({
    email: showDefaultCredentials ? "mandaltarun016@gmail.com" : "",
    password: showDefaultCredentials ? "rb@22123" : "",
    rememberMe: false,
  });

  const [forgotEmail, setForgotEmail] = useState("");
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [resetToken, setResetToken] = useState("");
  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const [resendTimer, setResendTimer] = useState(60);
  const [resendingOtp, setResendingOtp] = useState(false);

  useEffect(() => {
    if (authStep !== "VERIFY_OTP" || resendTimer <= 0) return;
    const timer = scheduleTimeout(() => {
      setResendTimer((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [authStep, resendTimer, scheduleTimeout]);

  const [newPasswordData, setNewPasswordData] = useState({
    newPassword: "",
    confirmPassword: "",
  });

  // Load remembered credentials
  useEffect(() => {
    const rememberedEmail = Cookies.get("prostay_remember_email");
    Cookies.remove("prostay_remember_password");

    if (rememberedEmail) {
      setForm((prev) => ({
        ...prev,
        email: rememberedEmail,
        password: "",
        rememberMe: true,
      }));
    }
  }, []);

  if (isLoggedIn) return <Navigate to="/app" />;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    clearActionError();
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
    if (errors[name]) setErrors((er) => ({ ...er, [name]: "" }));
  };

  const validate = (fields: string[]) => {
    const newErrors: { [k: string]: string } = {};
    let hasError = false;
    fields.forEach((f) => {
      const rule = rules[f];
      if (rule) {
        const val = String(form[f as keyof typeof form] ?? "");
        const msg = rule(val);
        if (msg) {
          newErrors[f] = msg;
          hasError = true;
        }
      }
    });
    setErrors(newErrors);
    return !hasError;
  };

  // ─── LOGIN HANDLER ───
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    return runAction("handleLogin", async () => {
      e.preventDefault();

      if (!validate(["email", "password"])) {
        return;
      }

      setLoading(true);

      try {
        const res = await server_post_json(login, {
          email: form.email.trim().toLowerCase(),
          password: form.password,
        });

        const data = res?.data;

        if (!data?.success) {
          toast.error(data?.message || "Login failed");
          return;
        }

        const token = data?.data?.token;
        const userData = data?.data?.user;

        if (
          typeof token !== "string" ||
          !token.trim() ||
          !userData ||
          typeof userData !== "object" ||
          !(userData.user_id || userData._id)
        ) {
          throw new Error(
            "Invalid login response from server. Please try again.",
          );
        }

        const resolvedCheckInTime = resolveTiming(
          userData.checkInTime,
          userData.check_in_time,
          "hotel-checkin-time",
          DEFAULT_CHECK_IN_TIME,
        );

        const resolvedCheckOutTime = resolveTiming(
          userData.checkOutTime,
          userData.check_out_time,
          "hotel-checkout-time",
          DEFAULT_CHECK_OUT_TIME,
        );

        const authUser = {
          _id: userData.user_id || userData._id || "",
          name: userData.name || "",
          email: userData.email || "",
          mobile: userData.mobile || "",
          role: userData.role || "HOTEL_ADMIN",
          permissions: asArray(userData.permissions),
          isActive: userData.isActive !== undefined ? userData.isActive : true,
          avatar: userData.avatar || "",
          hotelId: userData.hotel_id || userData.hotelId || null,
          hotelName: userData.hotelName || "",
          hotelLogo: userData.hotelLogo || "",
          branchId: userData.branch_id || userData.branchId || null,
          branchName: userData.branchName || "",
          branchCode: userData.branchCode || "",
          gstNumber: userData.gstNumber || "",
          gstVerificationStatus:
            userData.gstVerificationStatus || "NOT_PROVIDED",
          state: userData.state || "",
          city: userData.city || "",
          country: userData.country || "India",
          stateCode: userData.stateCode || "",
          checkInTime: resolvedCheckInTime,
          checkOutTime: resolvedCheckOutTime,
        };

        saveAuthToLocalStorage(token, authUser);

        localStorage.setItem("hotel-checkin-time", resolvedCheckInTime);
        localStorage.setItem("hotel-checkout-time", resolvedCheckOutTime);
        localStorage.removeItem("hotel-check-in-time");
        localStorage.removeItem("hotel-check-out-time");
        localStorage.removeItem("hotel-timing-settings");

        if (form.rememberMe) {
          Cookies.set("prostay_remember_email", form.email, { expires: 30 });
          Cookies.remove("prostay_remember_password");
        } else {
          Cookies.remove("prostay_remember_email");
          Cookies.remove("prostay_remember_password");
        }

        toast.success(data?.message || "Login successful");
        sessionStorage.removeItem("lastActiveSidebarPath");
        await routerNavigate({ to: "/app", replace: true });
        window.dispatchEvent(new Event("localStorageUpdate"));
      } catch (err: unknown) {
        const normalized = normalizeApiError(err);
        if (normalized.kind === "cancelled") return;
        reportActionError(err);
        const fieldErrors = getApiFieldErrors(err, ["email", "password"]);
        if (normalized.status === 401 && !Object.keys(fieldErrors).length)
          fieldErrors.password = normalized.message;
        setErrors((previous) => ({ ...previous, ...fieldErrors }));

        logClientError("Dashboard operation failed", err);
        toast.error(
          getApiErrorMessage(
            err,
            "Unable to complete this request. Please try again.",
          ),
        );
      } finally {
        setLoading(false);
      }
    });
  };

  // ─── FORGOT PASSWORD: STEP 1 (SUBMIT EMAIL) ───
  const sendOtpRequest = async () => {
    return runAction("sendOtpRequest", async () => {
      const err = rules.email(forgotEmail);
      if (err) {
        setErrors({ forgotEmail: err });
        return;
      }
      setErrors({});
      setLoading(true);
      try {
        const res = await server_post_json(forgot_password, {
          email: forgotEmail.trim().toLowerCase(),
        });
        const data = res?.data;
        if (!data?.success) {
          toast.error(data?.message || "Unable to send OTP");
          return;
        }
        setOtp(["", "", "", "", "", ""]);
        setResetToken("");
        setResendTimer(60);
        clearActionError();
        setAuthStep("VERIFY_OTP");
        toast.success(
          data?.message || "If the email exists, an OTP has been sent.",
        );
      } catch (err: unknown) {
        if (normalizeApiError(err).kind === "cancelled") return;
        reportActionError(err);

        toast.error(
          getApiErrorMessage(
            err,
            "Unable to complete this request. Please try again.",
          ),
        );
      } finally {
        setLoading(false);
      }
    });
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendOtpRequest();
  };

  // ─── FORGOT PASSWORD: STEP 2 (VERIFY 6-DIGIT OTP) ───
  const handleOtpChange = (index: number, val: string) => {
    if (!/^\d*$/.test(val)) return;

    const newOtp = [...otp];
    newOtp[index] = val.slice(-1);
    setOtp(newOtp);
    if (errors.otp) setErrors((prev) => ({ ...prev, otp: "" }));

    if (val && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData
      .getData("text")
      .replace(/\\D/g, "")
      .slice(0, 6);
    if (!pasted) return;

    const digits = Array.from({ length: 6 }, (_, index) => pasted[index] || "");
    setOtp(digits);
    setErrors((prev) => ({ ...prev, otp: "" }));

    const nextIndex = Math.min(pasted.length, 5);
    otpInputRefs.current[nextIndex]?.focus();
  };

  const handleResendOtp = async () => {
    return runAction("handleResendOtp", async () => {
      if (resendTimer > 0 || resendingOtp || loading) return;

      setResendingOtp(true);
      setErrors((prev) => ({ ...prev, otp: "" }));

      try {
        const res = await server_post_json(resend_otp, {
          email: forgotEmail.trim().toLowerCase(),
        });
        const data = res?.data;

        if (!data?.success) {
          toast.error(data?.message || "Unable to resend OTP");
          return;
        }

        setOtp(["", "", "", "", "", ""]);
        setResetToken("");
        setResendTimer(60);
        otpInputRefs.current[0]?.focus();
        toast.success(data?.message || "A new OTP has been sent.");
      } catch (err: unknown) {
        if (normalizeApiError(err).kind === "cancelled") return;
        reportActionError(err);

        toast.error(
          getApiErrorMessage(
            err,
            "Unable to complete this request. Please try again.",
          ),
        );
      } finally {
        setResendingOtp(false);
      }
    });
  };

  const handleOtpKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    return runAction("handleVerifyOtp", async () => {
      e.preventDefault();
      const enteredOtp = otp.join("");
      if (enteredOtp.length !== 6) {
        setErrors({ otp: "Please enter the complete 6-digit OTP" });
        return;
      }
      setErrors({});
      setLoading(true);
      try {
        const res = await server_post_json(verify_forgot_otp, {
          email: forgotEmail.trim().toLowerCase(),
          otp: enteredOtp,
        });
        const data = res?.data;
        if (!data?.success) {
          setErrors({ otp: data?.message || "Invalid or expired OTP" });
          return;
        }
        const token =
          data?.data?.resetToken || data?.resetToken || data?.data?.token;
        if (!token) {
          toast.error("Reset token was not returned by the server");
          return;
        }
        setResetToken(token);
        clearActionError();
        setAuthStep("RESET_PASSWORD");
        toast.success(data?.message || "OTP verified successfully");
      } catch (err: unknown) {
        if (normalizeApiError(err).kind === "cancelled") return;
        reportActionError(err);

        setErrors({
          otp:
            getApiErrorMessage(err) ||
            getErrorMessage(err, "OTP verification failed"),
        });
      } finally {
        setLoading(false);
      }
    });
  };

  // ─── FORGOT PASSWORD: STEP 3 (UPDATE PASSWORD) ───
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    return runAction("handleResetPassword", async () => {
      e.preventDefault();
      const newPassErr = rules.newPassword(newPasswordData.newPassword);
      let confirmPassErr = "";
      if (!newPasswordData.confirmPassword)
        confirmPassErr = "Confirm password is required";
      else if (newPasswordData.newPassword !== newPasswordData.confirmPassword)
        confirmPassErr = "Passwords do not match";

      if (newPassErr || confirmPassErr) {
        setErrors({ newPassword: newPassErr, confirmPassword: confirmPassErr });
        return;
      }
      if (!resetToken) {
        toast.error("Please verify the OTP again");
        clearActionError();
        setAuthStep("VERIFY_OTP");
        return;
      }

      setLoading(true);
      setErrors({});
      try {
        const res = await server_post_json(reset_password, {
          resetToken,
          newPassword: newPasswordData.newPassword,
        });
        const data = res?.data;
        if (!data?.success) {
          toast.error(data?.message || "Unable to reset password");
          return;
        }
        toast.success(data?.message || "Password updated successfully");
        setForm((prev) => ({ ...prev, email: forgotEmail, password: "" }));
        setForgotEmail("");
        setOtp(["", "", "", "", "", ""]);
        setResetToken("");
        setNewPasswordData({ newPassword: "", confirmPassword: "" });
        setErrors({});
        clearActionError();
        setAuthStep("LOGIN");
      } catch (err: unknown) {
        if (normalizeApiError(err).kind === "cancelled") return;
        reportActionError(err);

        toast.error(
          getApiErrorMessage(
            err,
            "Unable to complete this request. Please try again.",
          ),
        );
      } finally {
        setLoading(false);
      }
    });
  };

  return (
    <div className="relative grid min-h-screen lg:grid-cols-2 bg-background overflow-hidden">
      {/* Left — Hero */}
      <div className="relative hidden h-screen lg:flex flex-col overflow-hidden bg-gradient-hero p-12 text-white">
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-3"
        >
          <img
            src={logo}
            alt="RB Group"
            className="h-11 w-11 rounded-xl object-cover"
          />
          <span className="text-2xl font-bold">RB GROUP OF HOTELS</span>
        </motion.div>

        <div className="flex flex-1 items-center">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <h2 className="text-4xl font-bold leading-tight xl:text-5xl">
              Luxury Hotel Management
            </h2>
            <p className="mt-4 max-w-md text-white/80">
              Complete platform to manage rooms, bookings, guests, check-ins,
              check-outs and daily operations at RB Palace.
            </p>
          </motion.div>
        </div>

        <p className="text-xs text-white/60">
          © {new Date().getFullYear()} RB Palace
        </p>
      </div>

      {/* Right — Interactive Auth States */}
      <div className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md">
          <AnimatePresence mode="wait">
            {/* ──────── STEP 1: LOGIN ──────── */}
            {authStep === "LOGIN" && (
              <motion.div
                key="step-login"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                transition={{ duration: 0.25 }}
              >
                <form onSubmit={handleLogin} className="space-y-5">
                  <ApiErrorAlert
                    error={errors.email || errors.password ? null : actionError}
                  />

                  <div className="space-y-1">
                    <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                      Welcome back
                    </h1>
                    <p className="text-slate-500 text-sm">
                      Sign in to manage RB Palace
                    </p>
                  </div>

                  <FormField
                    name="email"
                    label="Email address"
                    type="email"
                    placeholder="Enter the id"
                    value={form.email}
                    onChange={handleChange}
                    error={errors.email}
                    icon={Mail}
                  />

                  <PasswordField
                    name="password"
                    label="Password"
                    placeholder="Enter password"
                    value={form.password}
                    onChange={handleChange}
                    error={errors.password}
                  />

                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.rememberMe}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            rememberMe: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded border-slate-300"
                      />
                      <span className="text-sm text-slate-600 dark:text-slate-300">
                        Remember me
                      </span>
                    </label>

                    <button
                      type="button"
                      onClick={() => {
                        setForgotEmail(form.email || "");
                        setErrors({});
                        clearActionError();
                        setAuthStep("FORGOT_EMAIL");
                      }}
                      className="text-sm font-semibold text-primary hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>

                  <Button
                    disabled={loading || isActionPending("handleLogin")}
                    className="w-full h-11 rounded-xl font-semibold"
                    type="submit"
                  >
                    {loading ? (
                      <Loader2 className="animate-spin h-4 w-4" />
                    ) : (
                      <>
                        Sign In
                        <ArrowRight className="ml-2 h-4 w-4" />
                      </>
                    )}
                  </Button>
                </form>
              </motion.div>
            )}

            {/* ──────── STEP 2: FORGOT PASSWORD (EMAIL INPUT) ──────── */}
            {authStep === "FORGOT_EMAIL" && (
              <motion.div
                key="step-forgot-email"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.25 }}
              >
                <form onSubmit={handleSendOtp} className="space-y-5">
                  <ApiErrorAlert error={actionError} />

                  <button
                    type="button"
                    onClick={() => {
                      clearActionError();
                      setErrors({});
                      setAuthStep("LOGIN");
                    }}
                    className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-800 transition-colors mb-2"
                  >
                    <ArrowLeft className="h-4 w-4" /> Back to sign in
                  </button>

                  <div className="space-y-1">
                    <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                      Reset Password
                    </h1>
                    <p className="text-slate-500 text-sm">
                      Enter your account email to receive a verification code.
                    </p>
                  </div>

                  <FormField
                    name="forgotEmail"
                    label="Email address"
                    type="email"
                    placeholder="admin@hotel.com"
                    value={forgotEmail}
                    onChange={(e) => {
                      setForgotEmail(e.target.value);
                      if (errors.forgotEmail) setErrors({});
                    }}
                    error={errors.forgotEmail}
                    icon={Mail}
                  />

                  <Button
                    disabled={loading}
                    className="w-full h-11 rounded-xl font-semibold"
                    type="submit"
                  >
                    {loading ? (
                      <Loader2 className="animate-spin h-4 w-4" />
                    ) : (
                      <>
                        Send OTP
                        <ArrowRight className="ml-2 h-4 w-4" />
                      </>
                    )}
                  </Button>
                </form>
              </motion.div>
            )}

            {/* ──────── STEP 3: OTP VERIFICATION (6 DIGITS) ──────── */}
            {authStep === "VERIFY_OTP" && (
              <motion.div
                key="step-verify-otp"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.25 }}
              >
                <form onSubmit={handleVerifyOtp} className="space-y-5">
                  <ApiErrorAlert error={actionError} />

                  <button
                    type="button"
                    onClick={() => {
                      clearActionError();
                      setErrors({});
                      setAuthStep("FORGOT_EMAIL");
                    }}
                    className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-800 transition-colors mb-2"
                  >
                    <ArrowLeft className="h-4 w-4" /> Change email
                  </button>

                  <div className="space-y-1">
                    <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                      Enter 6-Digit OTP
                    </h1>
                    <p className="text-slate-500 text-sm">
                      We sent a verification code to{" "}
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {forgotEmail}
                      </span>
                    </p>
                  </div>

                  <motion.div
                    animate={
                      errors.otp ? { x: [0, -8, 8, -6, 6, -3, 3, 0] } : { x: 0 }
                    }
                    transition={{ duration: 0.4 }}
                    className="space-y-2"
                  >
                    <Label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Verification Code
                    </Label>
                    <div className="flex justify-between gap-2">
                      {otp.map((digit, idx) => (
                        <input
                          key={idx}
                          ref={(el) => {
                            otpInputRefs.current[idx] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          maxLength={1}
                          value={digit}
                          onChange={(e) => handleOtpChange(idx, e.target.value)}
                          onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                          onPaste={handleOtpPaste}
                          autoComplete={idx === 0 ? "one-time-code" : "off"}
                          className={[
                            "w-12 h-12 text-center text-lg font-bold rounded-xl border transition-all duration-200 focus:outline-none focus:ring-2",
                            errors.otp
                              ? "border-red-400 bg-red-50/50 focus:ring-red-300"
                              : "border-slate-200 focus:border-primary focus:ring-primary/20",
                          ].join(" ")}
                        />
                      ))}
                    </div>

                    {errors.otp && (
                      <span className="text-xs text-red-500 font-medium pl-1 block">
                        {errors.otp}
                      </span>
                    )}
                  </motion.div>

                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>OTP is valid for a limited time.</span>
                    {resendTimer > 0 ? (
                      <span className="font-semibold text-slate-500 opacity-50">
                        Resend OTP in 00:{String(resendTimer).padStart(2, "0")}
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={
                          loading ||
                          resendingOtp ||
                          isActionPending("handleResendOtp")
                        }
                        onClick={handleResendOtp}
                        className="font-semibold text-primary opacity-100 hover:underline disabled:opacity-50"
                      >
                        {resendingOtp ? (
                          <span className="inline-flex items-center gap-1">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Resending...
                          </span>
                        ) : (
                          "Resend OTP"
                        )}
                      </button>
                    )}
                  </div>

                  <Button
                    disabled={loading || isActionPending("handleVerifyOtp")}
                    className="w-full h-11 rounded-xl font-semibold"
                    type="submit"
                  >
                    Verify & Continue
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </form>
              </motion.div>
            )}

            {/* ──────── STEP 4: CREATE NEW PASSWORD ──────── */}
            {authStep === "RESET_PASSWORD" && (
              <motion.div
                key="step-reset-password"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.25 }}
              >
                <form onSubmit={handleResetPassword} className="space-y-5">
                  <ApiErrorAlert error={actionError} />

                  <div className="space-y-1">
                    <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                      Set New Password
                    </h1>
                    <p className="text-slate-500 text-sm">
                      Please enter and confirm your new password below.
                    </p>
                  </div>

                  <PasswordField
                    name="newPassword"
                    label="New Password"
                    placeholder="Enter new password"
                    value={newPasswordData.newPassword}
                    onChange={(e) => {
                      setNewPasswordData((prev) => ({
                        ...prev,
                        newPassword: e.target.value,
                      }));
                      if (errors.newPassword) {
                        setErrors((prev) => ({ ...prev, newPassword: "" }));
                      }
                    }}
                    error={errors.newPassword}
                  />

                  <PasswordField
                    name="confirmPassword"
                    label="Confirm New Password"
                    placeholder="Confirm new password"
                    value={newPasswordData.confirmPassword}
                    onChange={(e) => {
                      setNewPasswordData((prev) => ({
                        ...prev,
                        confirmPassword: e.target.value,
                      }));
                      if (errors.confirmPassword) {
                        setErrors((prev) => ({ ...prev, confirmPassword: "" }));
                      }
                    }}
                    error={errors.confirmPassword}
                  />

                  <Button
                    disabled={loading || isActionPending("handleResetPassword")}
                    className="w-full h-11 rounded-xl font-semibold"
                    type="submit"
                  >
                    {loading ? (
                      <Loader2 className="animate-spin h-4 w-4" />
                    ) : (
                      <>
                        <CheckCircle2 className="mr-2 h-4 w-4" />
                        Save New Password
                      </>
                    )}
                  </Button>
                </form>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
