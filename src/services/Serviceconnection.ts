import { isCancelledError } from "@tanstack/react-query";
import {
  clearReadCache,
  getCachedRead,
  getReadCacheScope,
  readCacheGeneration,
  readCacheKey,
  READ_CACHE_TTL,
  storeCachedRead,
} from "@/lib/read-cache";
import { asArray, assertReadDataShape } from "@/lib/data";
import { getImageValidationError, getNonFiniteField } from "@/lib/validation";
import { normalizeApiError } from "@/lib/api-error";
import { queryClient } from "@/lib/query-client";
import axios, {
  CanceledError,
  type AxiosError,
  type AxiosRequestConfig,
  type AxiosResponse,
} from "axios";

/* ================= BASE URL ================= */
const APL_LINK = `${String(import.meta.env.VITE_API_URL || "/").replace(/\/+$/, "")}/`;
const BASE = `${APL_LINK}api/admin_link/`;

/* ================= SERVER STATUS ================= */
let isServerDown = false;
let serverDownListeners: ((isDown: boolean) => void)[] = [];

const setServerDownStatus = (status: boolean) => {
  if (isServerDown === status) return;
  isServerDown = status;
  serverDownListeners.forEach((listener) => listener(isServerDown));
  window.dispatchEvent(
    new CustomEvent("SERVER_STATUS_CHANGE", {
      detail: { isServerDown: status },
    }),
  );
};

const subscribeToServerStatus = (callback: (isDown: boolean) => void) => {
  serverDownListeners.push(callback);
  return () => {
    serverDownListeners = serverDownListeners.filter((cb) => cb !== callback);
  };
};

const getServerStatus = (): boolean => {
  return isServerDown;
};

/* ================= ENDPOINTS ================= */
const endpoints = {
  booking_preview: `${BASE}booking_preview`,
  housekeeping_list: `${BASE}housekeeping_list`,
  housekeeping_create_update: `${BASE}housekeeping_create_update`,
  inventory_list: `${BASE}inventory_list`,
  inventory_create_update: `${BASE}inventory_create_update`,
  inventory_delete: `${BASE}inventory_delete`,
  inventory_movement: `${BASE}inventory_movement`,
  inventory_logs: `${BASE}inventory_logs`,
  laundry_list: `${BASE}laundry_list`,
  laundry_create_update: `${BASE}laundry_create_update`,
  attendance_list: `${BASE}attendance_list`,
  attendance_save: `${BASE}attendance_save`,
  salary_set: `${BASE}salary_set`,
  salary_payment: `${BASE}salary_payment`,
  salary_list: `${BASE}salary_list`,
  police_report: `${BASE}police_report`,
  booking_travel_update: `${BASE}booking_travel_update`,

  // Auth
  login: `${BASE}login`,
  verify_forgot_otp: `${BASE}verify_forgot_otp`,
  reset_password: `${BASE}reset_password`,
  resend_otp: `${BASE}resend_otp`,
  forgot_password: `${BASE}forgot_password`,

  // Dashboard
  dashboard_summary: `${BASE}dashboard_summary`,
  kitchen_dashboard_summary: `${BASE}kitchen_dashboard_summary`,

  // Calendar
  calendar_summary: `${BASE}calendar_summary`,
  calendar_day_detail: `${BASE}calendar_day_detail`,

  // Rooms
  room_list: `${BASE}room_list`,
  create_update_room: `${BASE}create_update_room`,
  delete_room: `${BASE}delete_room`,
  get_room_types: `${BASE}room_types`,
  create_room_type: `${BASE}create_room_type`,
  delete_room_type: `${BASE}delete_room_type`,
  get_amenities: `${BASE}amenities`,
  create_amenity: `${BASE}create_amenity`,
  delete_amenity: `${BASE}delete_amenity`,
  verify_gstin: `${BASE}verify_gstin`,

  // Customers
  customer_delete: `${BASE}customer_delete`,
  customer_list: `${BASE}customer_list`,
  create_update_customer: `${BASE}customer_create_update`,
  scan_id: `${BASE}scan_id`,

  // Bookings
  booking_create_update: `${BASE}booking_create_update`,
  booking_list: `${BASE}booking_list`,
  booking_check_in: `${BASE}booking_check_in`,
  booking_check_out: `${BASE}booking_check_out`,
  cancel_booking: `${BASE}cancel_booking`,
  create_update: `${BASE}create_update`,
  get_coprate_detail: `${BASE}get_coprate_detail`,
  delete_coprate: `${BASE}delete_coprate`,

  // Bills
  bill_create_update: `${BASE}bill_create_update`,
  bill_get_list: `${BASE}bill_get_list`,

  // Branches
  switch_branch: `${BASE}switch_branch`,
  branch_list: `${BASE}branch_list`,
  branch_create_update: `${BASE}branch_create_update`,
  toggle_branch_status: `${BASE}toggle_branch_status`,
  delete_branch: `${BASE}delete_branch`,

  // Staff
  staff_list: `${BASE}staff_list`,
  staff_create_update: `${BASE}staff_create_update`,
  toggle_staff_status: `${BASE}toggle_staff_status`,

  // Profile
  profile_get: `${BASE}profile_get`,
  notification_list: `${BASE}notification_list`,
  notification_read_all: `${BASE}notification_read_all`,
  notification_clear: `${BASE}notification_clear`,
  notification_clear_all: `${BASE}notification_clear_all`,
  notification_read: `${BASE}notification_read`,
  profile_update: `${BASE}profile_update`,
  profile_password: `${BASE}change_password`,
  profile_timings_update: `${BASE}profile_timings_update`,

  // Menu
  create_update_menu_category: `${BASE}create_update_menu_category`,
  get_menu_category_list: `${BASE}get_menu_category_list`,
  delete_menu_category: `${BASE}delete_menu_category`,
  create_update_menu_item: `${BASE}create_update_menu_item`,
  get_menu_item_list: `${BASE}get_menu_item_list`,
  delete_menu_item: `${BASE}delete_menu_item`,

  // Kitchen
  create_kitchen_order: `${BASE}create_kitchen_order`,
  get_kitchen_order_list: `${BASE}get_kitchen_order_list`,
  get_kitchen_order_details: `${BASE}get_kitchen_order_details`,
  update_kitchen_order_status: `${BASE}update_kitchen_order_status`,

  // Expenses
  create_update_expense: `${BASE}create_update_expense`,
  get_expense_list: `${BASE}get_expense_list`,
  delete_expense: `${BASE}delete_expense`,

  // Reports
  booking_report: `${BASE}booking_report`,
  revenue_report: `${BASE}revenue_report`,
  customer_report: `${BASE}customer_report`,
  expense_report: `${BASE}expense_report`,
  module_report: `${BASE}module_report`,
  occupancy_report: `${BASE}occupancy_report`,
  dashboard_report: `${BASE}dashboard_report`,

  // Addons
  create_update_addon: `${BASE}create_update_addon`,
  get_addon_list: `${BASE}get_addon_list`,
  delete_addon: `${BASE}delete_addon`,

  // Contacts & OTA
  ota_integration_list: `${BASE}ota_integration_list`,
  ota_integration_create_update: `${BASE}ota_integration_create_update`,

  // Online Booking
  public_booking_link: `${BASE}public_booking_link`,
  public_booking_status: `${BASE}public_booking_status`,
  public_booking_info: (token: string) =>
    `${BASE}public/${encodeURIComponent(token)}`,
  public_available_rooms: (token: string) =>
    `${BASE}public/${encodeURIComponent(token)}/available_rooms`,
  public_create_booking: (token: string) =>
    `${BASE}public/${encodeURIComponent(token)}/book`,

  // Misc
  upload_image: `${BASE}upload_image`,
} as const;

/* ================= TOKEN & STORAGE HELPERS ================= */
const getFreshToken = (): string | null => {
  return localStorage.getItem("hotel-auth");
};

const clearAllAuthData = () => {
  const keysToRemove = [
    "hotel-auth",
    "hotel-user",
    "hotel-role",
    "hotel-id",
    "hotel-name",
    "hotel-email",
    "branch-id",
    "branch-name",
    "branch-code",
    "user-id",
    "user-avatar",
    "user-permissions",
    "hotel-logo",
    "hotel-data",
    "hotel-location",
    "hotel-state",
    "hotel-city",
    "hotel-country",
    "hotel-state-code",
    "hotel-gst",
    "hotel-gst-status",
    "hotel-checkin-time",
    "hotel-checkout-time",
    "hotel-check-in-time",
    "hotel-check-out-time",
    "hotel-timing-settings",
  ];

  keysToRemove.forEach((key) => localStorage.removeItem(key));

  const privatePrefixes = [
    "hotel-dashboard:",
    "rooms-cache-",
    "bookings-page-cache-",
    "kitchen-",
    "report_v2_",
    "online-booking-link-",
  ];
  for (const key of Object.keys(sessionStorage)) {
    if (
      privatePrefixes.some((prefix) => key.startsWith(prefix)) ||
      key.startsWith("pendingBooking")
    )
      sessionStorage.removeItem(key);
  }
  clearReadCache();
  queryClient.clear();
  window.dispatchEvent(new Event("TOKEN_EXPIRED"));
  window.dispatchEvent(new Event("localStorageUpdate"));
};

/* ================= FORCE LOGOUT CHECK ================= */
const checkForceLogoutStatus = (): boolean => {
  const token = localStorage.getItem("hotel-auth");
  const user = localStorage.getItem("hotel-user");

  if (token && !user) {
    clearAllAuthData();
    return true;
  }

  try {
    const userData = JSON.parse(user || "{}");

    if (token && !userData.user_id && !userData._id) {
      clearAllAuthData();
      return true;
    }

    if (token) {
      const tokenParts = token.split(".");
      if (tokenParts.length === 3) {
        const payload = JSON.parse(
          atob(tokenParts[1].replace(/-/g, "+").replace(/_/g, "/")),
        );
        const exp = payload.exp * 1000;
        if (Date.now() >= exp) {
          clearAllAuthData();
          return true;
        }
      }
    }

    return false;
  } catch {
    if (token) clearAllAuthData();
    return Boolean(token);
  }
};

/* ================= TOKEN VALIDATION ================= */
const isTokenExpiredOrInvalid = (error: AxiosError): boolean => {
  if (error.response?.status === 401) return true;

  if (error.response?.status === 403) {
    const errorData = error.response?.data as
      | { code?: string; message?: unknown }
      | undefined;
    const message =
      typeof errorData?.message === "string"
        ? errorData.message.toLowerCase()
        : "";

    if (message.includes("token") || errorData?.code === "TOKEN_EXPIRED") {
      return true;
    }

    return false;
  }

  return false;
};

/* ================= SERVER AVAILABILITY ================= */
const isServerUnavailable = (error: AxiosError): boolean => {
  const status = error.response?.status;

  if (status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }

  if (
    !error.response &&
    (error.code === "ERR_NETWORK" ||
      error.code === "ECONNABORTED" ||
      error.message?.toLowerCase().includes("network error") ||
      error.message?.toLowerCase().includes("timeout"))
  ) {
    return true;
  }

  return false;
};

/* ================= ROLE HELPERS ================= */
const getCurrentUserRole = (): string | null => {
  return localStorage.getItem("hotel-role") || null;
};

const isSuperAdmin = (): boolean => getCurrentUserRole() === "SUPER_ADMIN";
const isHotelHead = (): boolean => getCurrentUserRole() === "HOTEL_HEAD";
const isHotelAdmin = (): boolean => getCurrentUserRole() === "HOTEL_ADMIN";

/* ================= BRANCH / HOTEL INJECTION ================= */
const needsBranchId = (url: string): boolean => {
  const excludeApis = [
    "login",
    "branch_list",
    "branch_create_update",
    "toggle_branch_status",
    "switch_branch",
    "public/",
  ];

  return !excludeApis.some((api) => url.includes(api));
};

const injectBranchId = (
  data: Record<string, unknown> = {},
): Record<string, unknown> => {
  const finalData = { ...data };

  if (isSuperAdmin()) return finalData;

  const branchId = localStorage.getItem("branch-id");
  const hotelId = localStorage.getItem("hotel-id");
  if ((isHotelAdmin() || isHotelHead()) && branchId) {
    if (!finalData.branch_id && !finalData.branchId) {
      finalData.branch_id = branchId;
    }
  }

  if (hotelId && !finalData.hotel_id && !finalData.hotelId) {
    finalData.hotel_id = hotelId;
  }

  return finalData;
};

/* ================= AXIOS CLIENT ================= */
const apiClient = axios.create({
  timeout: 30000,
  headers: { Accept: "application/json" },
});

apiClient.interceptors.response.use(
  (response) => {
    setServerDownStatus(false);

    if (
      !response.data ||
      typeof response.data !== "object" ||
      Array.isArray(response.data) ||
      typeof response.data.success !== "boolean"
    ) {
      throw new Error(
        "The server returned an unexpected response. Please try again.",
      );
    }

    // Sirf tab error jab explicitly success === false ho
    if (response.data.success === false) {
      const error = new Error(response.data.message || "Request failed");
      throw Object.assign(error, { response, code: response.data.code });
    }

    return response;
  },
  (error: AxiosError) => {
    const normalized = normalizeApiError(error);
    if (normalized.kind !== "cancelled" && isServerUnavailable(error))
      setServerDownStatus(true);
    if (isTokenExpiredOrInvalid(error)) clearAllAuthData();
    const body = error.response?.data as
      | { code?: string; message?: string }
      | undefined;
    if (error.response?.status === 403 && body?.code === "PERMISSION_CHANGED") {
      clearAllAuthData();
      window.dispatchEvent(
        new CustomEvent("PERMISSION_CHANGED", {
          detail: { message: normalized.message },
        }),
      );
    }
    error.message = normalized.message;
    return Promise.reject(error);
  },
);

const authorization = () => {
  const token = getFreshToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
};

/* ================= READ PATHS ================= */
const readPaths = new Set([
  "housekeeping_list",
  "inventory_list",
  "inventory_logs",
  "laundry_list",
  "attendance_list",
  "salary_list",
  "police_report",

  "dashboard_summary",
  "kitchen_dashboard_summary",
  "calendar_summary",
  "calendar_day_detail",
  "room_list",
  "room_types",
  "amenities",
  "customer_list",
  "booking_list",
  "booking_preview",
  "get_coprate_detail",
  "bill_get_list",
  "branch_list",
  "staff_list",
  "profile_get",
  "notification_list",
  "get_menu_category_list",
  "get_menu_item_list",
  "get_kitchen_order_list",
  "get_kitchen_order_details",
  "get_expense_list",
  "get_addon_list",
  "booking_report",
  "revenue_report",
  "customer_report",
  "expense_report",
  "module_report",
  "occupancy_report",
  "dashboard_report",
  "ota_integration_list",
  "public_booking_link",
]);

export type ReadRequestOptions = AxiosRequestConfig & {
  cache?: "default" | "reload" | "no-store";
};

/* ================= CACHE INVALIDATION ================= */
let requestSessionToken: string | null = null;

const invalidateReadResponses = (notify = true) => {
  clearReadCache(notify);
  if (notify) {
    try {
      localStorage.setItem(
        "hotel-api-cache-change",
        `${Date.now()}:${Math.random()}`,
      );
    } catch {
      /* optional cross-tab signal */
    }
  }
  queryClient.removeQueries({ queryKey: ["api-read"] });
};

if (typeof window !== "undefined")
  window.addEventListener("storage", (event: StorageEvent) => {
    if (event.key === "hotel-api-cache-change") {
      clearReadCache(true);
      queryClient.removeQueries({ queryKey: ["api-read"] });
    }
  });

/* ================= WAIT FOR READ ================= */
const waitForRead = <T>(
  promise: Promise<T>,
  signal?: AxiosRequestConfig["signal"],
): Promise<T> => {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(new CanceledError());
  return new Promise((resolve, reject) => {
    const abort = () => {
      cleanup();
      reject(new CanceledError());
    };
    const cleanup = () => signal.removeEventListener?.("abort", abort);
    signal.addEventListener?.("abort", abort, { once: true });
    promise.then(
      (value) => {
        cleanup();
        resolve(value);
      },
      (error) => {
        cleanup();
        reject(error);
      },
    );
  });
};

/* ================= READ REQUEST (FIXED) ================= */

const readRequest = async (
  url: string,
  data: Record<string, unknown>,
  options: ReadRequestOptions,
): Promise<AxiosResponse> => {
  const token = getFreshToken();

  // Token change hone pe purani in-flight queries clear karo
  if (requestSessionToken !== token) {
    if (requestSessionToken !== null) invalidateReadResponses(false);
    requestSessionToken = token;
    queryClient.removeQueries({ queryKey: ["api-read"] });
  }

  const pathname = url.split("?")[0].replace(/\/+$/, "");
  const isRead = readPaths.has(pathname.split("/").pop() || "");
  const { cache = "default", ...axiosOptions } = options;

  const execute = async (signal?: AbortSignal) => {
    const response = await apiClient.post(url, data, {
      ...axiosOptions,
      signal: signal || options.signal,
      headers: {
        ...options.headers,
        "Content-Type": "application/json",
        ...authorization(),
      },
    });
    if (isRead) assertReadDataShape(response.data.data);
    return response;
  };

  // Non-read (write) requests — no caching
  if (!isRead) {
    const response = await execute();
    const isLiveRead =
      /\/public\/[^/]+(?:\/available_rooms)?$/.test(pathname) ||
      pathname.endsWith("/verify_gstin");
    if (!isLiveRead) invalidateReadResponses();
    return response;
  }

  // Caller ne pehle hi cancel kar diya
  if (options.signal?.aborted) throw new CanceledError();

  // Scope resolve karo (single await)
  const scope = await getReadCacheScope();

  // Scope ya token resolve ke baad badal gaya to cancel
  if (options.signal?.aborted || token !== getFreshToken()) {
    throw new CanceledError();
  }

  const key = readCacheKey(url, data);

  // Default cache hit — return cached
  if (cache === "default") {
    const cached = getCachedRead(scope, key);
    if (cached) return cached;
  }

  if (cache === "no-store") return execute();

  // Query key generation ke bina — sirf scope + url + data
  // (generation change hone pe queryKey change nahi hona chahiye, warna
  //  parallel requests alag-alag cache entries banayengi)
  const queryKey = ["api-read", scope, url, data];

  if (cache === "reload")
    await queryClient.invalidateQueries({
      queryKey,
      exact: true,
      refetchType: "none",
    });

  const promise = queryClient.fetchQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const response = await execute(signal);

      // Sirf token change pe cancel (auth expired)
      if (token !== getFreshToken()) {
        throw new CanceledError();
      }

      // Scope change (branch switch) — cancel
      const currentScope = await getReadCacheScope();
      if (scope !== currentScope) {
        throw new CanceledError();
      }

      storeCachedRead(scope, key, response);
      return response;
    },
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

  const response = await waitForRead(promise, options.signal).catch((error) => {
    if (isCancelledError(error)) throw new CanceledError();
    throw error;
  });

  return { ...response, data: structuredClone(response.data) };
};

/* ================= FORM DATA POST ================= */
const server_post_data = async (
  url_for: string,
  form_data: FormData = new FormData(),
  options: AxiosRequestConfig = {},
): Promise<AxiosResponse> => {
  for (const [field, value] of form_data.entries()) {
    if (value instanceof Blob) {
      const message = getImageValidationError(value);
      if (message)
        throw Object.assign(new Error(message), {
          response: {
            status: 400,
            data: {
              success: false,
              message,
              fieldErrors: { [field]: message },
            },
          },
        });
    }
  }
  const response = await apiClient.post(url_for, form_data, {
    ...options,
    headers: { ...options.headers, ...authorization() },
  });
  invalidateReadResponses();
  return response;
};

/* ================= JSON POST ================= */
const server_post_json = async (
  url_for: string,
  data: Record<string, unknown> = {},
  options: ReadRequestOptions = {},
): Promise<AxiosResponse> => {
  const invalidField = getNonFiniteField(data);
  if (invalidField !== null) {
    const message = "Enter a valid finite number.";
    throw Object.assign(new Error(message), {
      response: {
        status: 400,
        data: {
          success: false,
          message,
          fieldErrors: { [invalidField.split(".")[0]]: message },
        },
      },
    });
  }

  const auth_token = getFreshToken();
  const publicApis = [
    "signup",
    "login",
    "reset_password",
    "resend_otp",
    "verify_forgot_otp",
    "forgot_password",
    "public/",
  ];
  const isPublicApi = publicApis.some((api) => url_for.includes(api));

  if ((!auth_token || checkForceLogoutStatus()) && !isPublicApi) {
    clearAllAuthData();
    throw new Error("NO_TOKEN");
  }

  const finalData = needsBranchId(url_for) ? injectBranchId(data) : { ...data };
  const response = await readRequest(url_for, finalData, options);

  if (typeof response.data?.token === "string") {
    localStorage.setItem("hotel-auth", response.data.token);
    const userData = response.data?.data;
    if (userData && typeof userData === "object") {
      let currentUser: Record<string, unknown> = {};
      try {
        currentUser = JSON.parse(localStorage.getItem("hotel-user") || "{}");
      } catch {
        /* stale storage is recoverable */
      }
      const updatedUser = {
        ...currentUser,
        user_id: userData.user_id || userData._id || currentUser.user_id,
        _id: userData._id || userData.user_id || currentUser._id,
        name: userData.name || currentUser.name,
        email: userData.email || currentUser.email,
        mobile: userData.mobile || currentUser.mobile,
        role: userData.role || currentUser.role,
        permissions: asArray(userData.permissions || currentUser.permissions),
        hotelId: userData.hotelId || userData.hotel_id || currentUser.hotelId,
        branchId:
          userData.branchId || userData.branch_id || currentUser.branchId,
      };
      localStorage.setItem("hotel-user", JSON.stringify(updatedUser));
    }
    window.dispatchEvent(new Event("localStorageUpdate"));
    window.dispatchEvent(new Event("storage"));
  }
  return response;
};

/* ================= NAMED EXPORTS ================= */
export {
  APL_LINK,
  checkForceLogoutStatus,
  clearAllAuthData,
  getServerStatus,
  server_post_data,
  server_post_json,
  setServerDownStatus,
  subscribeToServerStatus,
};

// Endpoints (named exports)
export const login = endpoints.login;
export const dashboard_summary = endpoints.dashboard_summary;
export const calendar_summary = endpoints.calendar_summary;
export const calendar_day_detail = endpoints.calendar_day_detail;
export const room_list = endpoints.room_list;
export const create_update_room = endpoints.create_update_room;
export const delete_room = endpoints.delete_room;
export const verify_gstin = endpoints.verify_gstin;

export const customer_list = endpoints.customer_list;
export const scan_id = endpoints.scan_id;
export const create_update_customer = endpoints.create_update_customer;
export const booking_create_update = endpoints.booking_create_update;
export const booking_list = endpoints.booking_list;
export const booking_check_in = endpoints.booking_check_in;
export const booking_check_out = endpoints.booking_check_out;
export const create_update = endpoints.create_update;
export const get_coprate_detail = endpoints.get_coprate_detail;
export const delete_coprate = endpoints.delete_coprate;
export const cancel_booking = endpoints.cancel_booking;
export const bill_create_update = endpoints.bill_create_update;
export const bill_get_list = endpoints.bill_get_list;
export const switch_branch = endpoints.switch_branch;
export const branch_list = endpoints.branch_list;
export const branch_create_update = endpoints.branch_create_update;
export const toggle_branch_status = endpoints.toggle_branch_status;
export const delete_branch = endpoints.delete_branch;
export const staff_list = endpoints.staff_list;
export const staff_create_update = endpoints.staff_create_update;
export const toggle_staff_status = endpoints.toggle_staff_status;
export const profile_get = endpoints.profile_get;
export const notification_list = endpoints.notification_list;
export const notification_read = endpoints.notification_read;
export const profile_update = endpoints.profile_update;
export const profile_password = endpoints.profile_password;
export const create_update_menu_category =
  endpoints.create_update_menu_category;
export const get_menu_category_list = endpoints.get_menu_category_list;
export const delete_menu_category = endpoints.delete_menu_category;
export const create_update_menu_item = endpoints.create_update_menu_item;
export const get_menu_item_list = endpoints.get_menu_item_list;
export const delete_menu_item = endpoints.delete_menu_item;
export const create_kitchen_order = endpoints.create_kitchen_order;
export const get_kitchen_order_list = endpoints.get_kitchen_order_list;
export const get_kitchen_order_details = endpoints.get_kitchen_order_details;
export const update_kitchen_order_status =
  endpoints.update_kitchen_order_status;
export const kitchen_dashboard_summary = endpoints.kitchen_dashboard_summary;
export const create_update_expense = endpoints.create_update_expense;
export const get_expense_list = endpoints.get_expense_list;
export const delete_expense = endpoints.delete_expense;
export const booking_report = endpoints.booking_report;
export const revenue_report = endpoints.revenue_report;
export const customer_report = endpoints.customer_report;
export const expense_report = endpoints.expense_report;
export const occupancy_report = endpoints.occupancy_report;
export const dashboard_report = endpoints.dashboard_report;
export const create_update_addon = endpoints.create_update_addon;
export const get_addon_list = endpoints.get_addon_list;
export const delete_addon = endpoints.delete_addon;

export const get_room_types = endpoints.get_room_types;
export const get_amenities = endpoints.get_amenities;
export const create_room_type = endpoints.create_room_type;
export const create_amenity = endpoints.create_amenity;
export const delete_room_type = endpoints.delete_room_type;
export const delete_amenity = endpoints.delete_amenity;

export const ota_integration_list = endpoints.ota_integration_list;
export const ota_integration_create_update =
  endpoints.ota_integration_create_update;
export const upload_image = endpoints.upload_image;
export const public_booking_link = endpoints.public_booking_link;
export const public_booking_status = endpoints.public_booking_status;
export const public_booking_info = endpoints.public_booking_info;
export const public_available_rooms = endpoints.public_available_rooms;
export const public_create_booking = endpoints.public_create_booking;
export const profile_timings_update = endpoints.profile_timings_update;
export const forgot_password = endpoints.forgot_password;
export const verify_forgot_otp = endpoints.verify_forgot_otp;
export const reset_password = endpoints.reset_password;
export const resend_otp = endpoints.resend_otp;
export const housekeeping_list = endpoints.housekeeping_list;
export const housekeeping_create_update = endpoints.housekeeping_create_update;
export const inventory_list = endpoints.inventory_list;
export const inventory_create_update = endpoints.inventory_create_update;
export const inventory_movement = endpoints.inventory_movement;
export const inventory_logs = endpoints.inventory_logs;
export const laundry_list = endpoints.laundry_list;
export const laundry_create_update = endpoints.laundry_create_update;
export const attendance_list = endpoints.attendance_list;
export const attendance_save = endpoints.attendance_save;
export const salary_set = endpoints.salary_set;
export const salary_payment = endpoints.salary_payment;
export const salary_list = endpoints.salary_list;
export const police_report = endpoints.police_report;
export const booking_travel_update = endpoints.booking_travel_update;

export const inventory_delete = endpoints.inventory_delete;

export const module_report = endpoints.module_report;

export const booking_preview = endpoints.booking_preview;

export const customer_delete = endpoints.customer_delete;

export const notification_read_all = endpoints.notification_read_all;

export const notification_clear = endpoints.notification_clear;

export const notification_clear_all = endpoints.notification_clear_all;
