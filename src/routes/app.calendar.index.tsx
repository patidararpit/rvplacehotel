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
import { asArray } from "@/lib/data";
// src/domains/hotel-admin/calendar/CalendarPage.tsx

import {
  calendar_day_detail,
  calendar_summary,
  server_post_json,
} from "@/services/Serviceconnection";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  AlertCircle,
  Bed,
  Calendar as CalendarIcon,
  CheckCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  DoorClosed,
  DoorOpen,
  Eye,
  Phone,
  RefreshCw,
  User,
  X,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export const Route = createFileRoute("/app/calendar/")({
  component: RouteComponent,
});

// ==================== TYPES ====================

interface Room {
  _id: string;
  roomNumber: string;
  roomType: string;
  floor: number;
  status: "AVAILABLE" | "OCCUPIED" | "MAINTENANCE" | "RESERVED";
}

interface Customer {
  _id: string;
  name: string;
  mobile: string;
  email?: string;
}

interface Booking {
  _id: string;
  bookingNumber: string;
  booking_id: string;
  bookingType?: "DAILY" | "HOURLY";

  customerName?: string;
  customerMobile?: string;

  customer?: Customer;

  room?: Room;
  roomId?: Room;

  customerId: Customer;

  checkInDate: string;
  checkOutDate: string;

  bookingStatus:
    | "BOOKED"
    | "CHECKED_IN"
    | "CHECKED_OUT"
    | "CANCELLED";

  paidAmount: number;
  pendingAmount: number;
  totalAmount: number;

  actualCheckIn?: string;
  actualCheckOut?: string;

  billingCutoffTime?: string;
  occupiedDates?: string[];

  calendarCheckInDate?: string | null;
  calendarCheckOutDate?: string | null;
}
// Per-day AVL/OCC summary coming from calendar_summary API ("days" array)
interface DaySummary {
  date: string;
  totalRooms: number;
  occupiedCount: number;
  availableCount: number;
  maintenanceCount?: number;
}

interface CalendarSummaryResponse {
  success?: boolean;
  message?: string;
  source?: string;
  data?: {
    count: number;
    bookings: Booking[];
    days: DaySummary[];
  };
}
// Room-level breakdown for a single clicked date, from calendar_day_detail API
interface RoomBasic {
  roomId: string;
  roomNumber: string;
  roomType: string;
  floor: number;
}

interface OccupiedRoomDetail extends RoomBasic {
  bookings?: Booking[];
  bookingId: string;
  bookingNumber: string;
  customerName: string;
  customerMobile: string;
  checkInDate: string;
  checkOutDate: string;
  bookingStatus: string;
}

interface DayDetailResponse {
  date: string;
  totalRooms: number;
  availableCount: number;
  occupiedCount: number;
  availableRooms: RoomBasic[];
  occupiedRooms: OccupiedRoomDetail[];
}

interface DayDetailApiResponse {
  data?: {
    success?: boolean;
    data?: DayDetailResponse;
  };
}

interface DayInfo {
  date: Date;
  isCurrentMonth: boolean;
  isToday: boolean;
  bookings: Booking[];
  status: "empty" | "occupied" | "maintenance" | "mixed";
  dayNumber: number;
  daySummary?: DaySummary; // AVL/OCC counts for this exact date
}

interface MonthData {
  month: string;
  year: number;
  days: DayInfo[];
  stats: {
    total: number;
    empty: number;
    occupied: number;
    maintenance: number;
    mixed: number;
  };
}

// Helper: format a JS Date into "YYYY-MM-DD" (local, matches backend day keys)
const toDateKey = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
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

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [bookingData, setBookingData] = useState<Booking[]>([]);
  const [daySummaryMap, setDaySummaryMap] = useState<
    Record<string, DaySummary>
  >({});
  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const [monthsToShow, setMonthsToShow] = useState<number>(3);

  // ---- Day detail modal state (available + occupied rooms for one date) ----
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [dayDetail, setDayDetail] = useState<DayDetailResponse | null>(null);
  const [dayDetailLoading, setDayDetailLoading] = useState<boolean>(false);
  const [isDayDetailModalOpen, setIsDayDetailModalOpen] =
    useState<boolean>(false);

  const [toast, setToast] = useState<{
    show: boolean;
    message: string;
    type: "success" | "error";
  }>({
    show: false,
    message: "",
    type: "success",
  });
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [showScrollButtons, setShowScrollButtons] = useState<boolean>(false);

  // ✅ Parse "HH:MM AM/PM" -> { hour, minute }

  // ✅ Get billing cycle date (midnight of cycle's start)

  // ✅ Get list of occupied dates for a booking (with cutoff)

  // ==================== FETCH: MONTH RANGE SUMMARY (bookings + AVL/OCC per day) ====================
  const fetchCalendarData = useCallback(
    async (isRefresh: boolean = false, background = false) => {
      const request = startRequest("fetchCalendarData");
      clearActionError();

      try {
        if (isRefresh && !background) {
          setRefreshing(true);
        } else if (!background) {
          setLoading(true);
        }

        // =========================================================
        // START DATE
        // =========================================================
        const startDate = new Date(currentDate);
        startDate.setDate(1);
        startDate.setHours(0, 0, 0, 0);

        // =========================================================
        // END DATE
        // =========================================================
        const endDate = new Date(currentDate);
        endDate.setMonth(endDate.getMonth() + monthsToShow);
        endDate.setDate(0);
        endDate.setHours(23, 59, 59, 999);

        // IMPORTANT:
        // Send YYYY-MM-DD so timezone does not shift the date.
        const payload = {
          startDate: toDateKey(startDate),
          endDate: toDateKey(endDate),
        };

        const response = await server_post_json(calendar_summary, payload, {
          signal: request.signal,
          cache: isRefresh ? "reload" : "default",
        });
        if (!request.isCurrent()) return;

        if (response?.data.success === true) {
          const calendarData = response?.data.data;
          // -------------------------------------------------------
          // BOOKINGS
          // -------------------------------------------------------
          setBookingData(
            Array.isArray(calendarData?.bookings) ? calendarData.bookings : [],
          );

          // -------------------------------------------------------
          // DAILY SUMMARY
          // -------------------------------------------------------
          const daysArray: DaySummary[] = Array.isArray(calendarData?.days)
            ? calendarData.days
            : [];

          const map: Record<string, DaySummary> = {};

          daysArray.forEach((day) => {
            if (!day?.date) return;

            // Always normalize date to YYYY-MM-DD
            const dateKey = String(day.date).slice(0, 10);

            map[dateKey] = {
              date: dateKey,

              totalRooms: Number(day.totalRooms) || 0,

              occupiedCount: Number(day.occupiedCount) || 0,

              availableCount: Number(day.availableCount) || 0,

              maintenanceCount: Number(day.maintenanceCount) || 0,
            };
          });
          setDaySummaryMap(map);
        } else {
          setBookingData([]);
          setDaySummaryMap({});

          showToast("Failed to fetch calendar data", "error");
        }
      } catch (error) {
        if (!request.isCurrent()) return;

        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);

        logClientError("Dashboard operation failed", error);

        setBookingData([]);
        setDaySummaryMap({});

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
      currentDate,
      monthsToShow,
      reportActionError,
      startRequest,
      showToast,
      clearActionError,
    ],
  );
  useReadCacheRefresh(() => {
    fetchCalendarData(false, true);
  });
  useEffect(() => {
    fetchCalendarData();
  }, [fetchCalendarData]);

  // ==================== FETCH: SINGLE DAY DETAIL (on click) ====================
  const fetchDayDetail = useCallback(
    async (date: Date) => {
      const request = startRequest("fetchDayDetail");
      clearActionError();

      try {
        setDayDetailLoading(true);
        setDayDetail(null);

        const payload = { date: toDateKey(date) };
        const response: DayDetailApiResponse = await server_post_json(
          calendar_day_detail,
          payload,
          { signal: request.signal },
        );
        if (!request.isCurrent()) return;

        if (response?.data?.success && response.data.data) {
          setDayDetail(response.data.data);
        } else {
          showToast("Failed to fetch day details", "error");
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
          setDayDetailLoading(false);
        }
      }
    },
    [reportActionError, startRequest, showToast, clearActionError],
  );
  const getDaysInMonth = useCallback(
    (date: Date): DayInfo[] => {
      const year =
        date.getFullYear();
  
      const month =
        date.getMonth();
  
      const firstDay =
        new Date(
          year,
          month,
          1,
        );
  
      const daysInMonth =
        new Date(
          year,
          month + 1,
          0,
        ).getDate();
  
      const startingDayOfWeek =
        firstDay.getDay();
  
      const days: DayInfo[] = [];
  
      const today =
        new Date();
  
      today.setHours(
        0,
        0,
        0,
        0,
      );
  
      // =========================================================
      // PREVIOUS MONTH DAYS
      // =========================================================
  
      const prevMonthLastDay =
        new Date(
          year,
          month,
          0,
        ).getDate();
  
      for (
        let i =
          startingDayOfWeek - 1;
        i >= 0;
        i--
      ) {
        const dateObj =
          new Date(
            year,
            month - 1,
            prevMonthLastDay - i,
          );
  
        days.push({
          date:
            dateObj,
  
          isCurrentMonth:
            false,
  
          isToday:
            false,
  
          bookings:
            [],
  
          status:
            "empty",
  
          dayNumber:
            dateObj.getDate(),
        });
      }
  
      // =========================================================
      // CURRENT MONTH DAYS
      // =========================================================
  
      for (
        let i = 1;
        i <= daysInMonth;
        i++
      ) {
        const dateObj =
          new Date(
            year,
            month,
            i,
          );
  
        dateObj.setHours(
          0,
          0,
          0,
          0,
        );
  
        const isToday =
          dateObj.toDateString() ===
          today.toDateString();
  
        const dateKey =
          toDateKey(
            dateObj
          );
  
        // =======================================================
        // BOOKINGS FOR THIS EXACT DATE
        // =======================================================
        //
        // IMPORTANT:
        //
        // Backend calendar_summary is now authoritative.
        //
        // Do NOT calculate occupied dates again from scheduled
        // checkInDate/checkOutDate here.
        //
        // This prevents CHECKED_OUT / early-checkout bookings
        // from remaining red in frontend.
        // =======================================================
  
        const dayBookings =
          bookingData.filter(
            (
              booking:
                Booking,
            ) => {
              if (
                booking.bookingStatus ===
                  "CHECKED_OUT" ||
                booking.bookingStatus ===
                  "CANCELLED"
              ) {
                return false;
              }
  
              if (
                !Array.isArray(
                  booking.occupiedDates,
                )
              ) {
                return false;
              }
  
              return booking.occupiedDates.includes(
                dateKey,
              );
            },
          );
  
        // =======================================================
        // BACKEND DAILY SUMMARY
        // =======================================================
  
        const rawSummary =
          daySummaryMap[
            dateKey
          ];
  
        const daySummary:
          | DaySummary
          | undefined =
          rawSummary
            ? {
                ...rawSummary,
  
                date:
                  dateKey,
  
                totalRooms:
                  Number(
                    rawSummary.totalRooms,
                  ) || 0,
  
                occupiedCount:
                  Number(
                    rawSummary.occupiedCount,
                  ) || 0,
  
                availableCount:
                  Number(
                    rawSummary.availableCount,
                  ) || 0,
  
                maintenanceCount:
                  Number(
                    rawSummary.maintenanceCount,
                  ) || 0,
              }
            : undefined;
  
        // =======================================================
        // STATUS
        // =======================================================
  
        let status:
          DayInfo["status"] =
          "empty";
  
        if (daySummary) {
          const totalRooms =
            daySummary.totalRooms;
  
          const occupiedCount =
            daySummary.occupiedCount;
  
          const availableCount =
            daySummary.availableCount;
  
          const maintenanceCount =
            Number(
              daySummary.maintenanceCount,
            ) || 0;
  
          if (
            totalRooms <= 0
          ) {
            status =
              "empty";
          } else if (
            maintenanceCount > 0 &&
            occupiedCount === 0 &&
            availableCount === 0
          ) {
            status =
              "maintenance";
          } else if (
            occupiedCount > 0 &&
            availableCount === 0 &&
            maintenanceCount === 0
          ) {
            status =
              "occupied";
          } else if (
            occupiedCount > 0 &&
            availableCount > 0
          ) {
            status =
              "mixed";
          } else if (
            occupiedCount > 0 &&
            maintenanceCount > 0 &&
            availableCount === 0
          ) {
            status =
              "mixed";
          } else if (
            availableCount > 0 &&
            maintenanceCount > 0 &&
            occupiedCount === 0
          ) {
            status =
              "mixed";
          } else if (
            availableCount > 0 &&
            occupiedCount === 0 &&
            maintenanceCount === 0
          ) {
            status =
              "empty";
          } else {
            status =
              "empty";
          }
        } else {
          // Backend summary missing:
          // only active backend-provided occupiedDates may
          // temporarily control fallback UI.
          status =
            dayBookings.length > 0
              ? "occupied"
              : "empty";
        }
  
        days.push({
          date:
            dateObj,
  
          isCurrentMonth:
            true,
  
          isToday,
  
          bookings:
            dayBookings,
  
          status,
  
          dayNumber:
            i,
  
          daySummary,
        });
      }
  
      // =========================================================
      // NEXT MONTH DAYS
      // =========================================================
  
      const remainingDays =
        42 -
        days.length;
  
      for (
        let i = 1;
        i <= remainingDays;
        i++
      ) {
        const dateObj =
          new Date(
            year,
            month + 1,
            i,
          );
  
        days.push({
          date:
            dateObj,
  
          isCurrentMonth:
            false,
  
          isToday:
            false,
  
          bookings:
            [],
  
          status:
            "empty",
  
          dayNumber:
            dateObj.getDate(),
        });
      }
  
      return days;
    },
    [
      bookingData,
      daySummaryMap,
    ],
  );
  const generateMonthsData = useCallback((): MonthData[] => {
    const monthsData: MonthData[] = [];
    const startDate = new Date(currentDate);

    for (let i = 0; i < monthsToShow; i++) {
      const date = new Date(startDate);
      date.setMonth(startDate.getMonth() + i);

      const days = getDaysInMonth(date);
      const monthName = date.toLocaleString("default", { month: "long" });
      const year = date.getFullYear();

      const totalDays = days.filter((d: DayInfo) => d.isCurrentMonth).length;
      const emptyDays = days.filter(
        (d: DayInfo) => d.isCurrentMonth && d.status === "empty",
      ).length;
      const occupiedDays = days.filter(
        (d: DayInfo) => d.isCurrentMonth && d.status === "occupied",
      ).length;
      const maintenanceDays = days.filter(
        (d: DayInfo) => d.isCurrentMonth && d.status === "maintenance",
      ).length;
      const mixedDays = days.filter(
        (d: DayInfo) => d.isCurrentMonth && d.status === "mixed",
      ).length;

      monthsData.push({
        month: monthName,
        year,
        days,
        stats: {
          total: totalDays,
          empty: emptyDays,
          occupied: occupiedDays,
          maintenance: maintenanceDays,
          mixed: mixedDays,
        },
      });
    }

    return monthsData;
  }, [currentDate, monthsToShow, getDaysInMonth]);

  const monthsData = useMemo(() => generateMonthsData(), [generateMonthsData]);

  // Clicking any current-month date opens the day-detail modal (avl + occ room lists)
  const handleDateClick = (dayInfo: DayInfo) => {
    if (!dayInfo.isCurrentMonth) return;

    setSelectedDate(dayInfo.date);
    clearActionError();
    setIsDayDetailModalOpen(true);
    fetchDayDetail(dayInfo.date);
  };

  const closeDayDetailModal = () => {
    setIsDayDetailModalOpen(false);
    setDayDetail(null);
    setSelectedDate(null);
  };

  // Navigate to the room's detail page (adjust the route path to match your app's router)
  const goToRoom = (roomId: string) => {
    closeDayDetailModal();

    if (typeof window !== "undefined") {
      sessionStorage.setItem("lastActiveSidebarPath", "/app/rooms");
    }

    navigate({ to: "/app/rooms", search: { roomId } });
  };

  const goToBooking = (bookingId: string) => {
    closeDayDetailModal();

    if (typeof window !== "undefined") {
      sessionStorage.setItem("lastActiveSidebarPath", "/app/bookings");
    }

    navigate({ to: "/app/bookings", search: { bookingId } });
  };
  // Get background color based on status
  const getDayBackgroundColor = (
    status: DayInfo["status"],
    isCurrentMonth: boolean,
    isToday: boolean,
  ) => {
    if (!isCurrentMonth) {
      return "bg-gray-50/50";
    }

    let backgroundClass = "";

    switch (status) {
      case "empty":
        backgroundClass = "bg-green-50 hover:bg-green-100";
        break;

      case "occupied":
        backgroundClass = "bg-red-50 hover:bg-red-100";
        break;

      case "maintenance":
        backgroundClass = "bg-blue-50 hover:bg-blue-100";
        break;

      // case "mixed":
      //   backgroundClass = "bg-yellow-50 hover:bg-yellow-100";
      //   break;

      default:
        backgroundClass = "bg-gray-50 hover:bg-gray-100";
        break;
    }

    // Today keeps its actual status background
    // and gets an additional blue ring.
    if (isToday) {
      return `${backgroundClass} ring-2 ring-blue-500 ring-inset`;
    }

    return backgroundClass;
  };
  const getStatusColor = (status: DayInfo["status"]) => {
    switch (status) {
      case "empty":
        return "bg-green-100 text-green-800 border-green-300";
      case "occupied":
        return "bg-red-100 text-red-800 border-red-300";
      case "maintenance":
        return "bg-blue-100 text-blue-800 border-blue-300";
      // case 'mixed':
      //   return 'bg-yellow-100 text-yellow-800 border-yellow-300';
      default:
        return "bg-gray-100 text-gray-800 border-gray-300";
    }
  };

  const getStatusLabel = (status: DayInfo["status"]) => {
    switch (status) {
      case "empty":
        return "Empty";
      case "occupied":
        return "Occupied";
      case "maintenance":
        return "Maintenance";
      // case 'mixed':
      //   return 'Mixed';
      default:
        return "Unknown";
    }
  };

  const getStatusIcon = (status: DayInfo["status"]) => {
    switch (status) {
      case "empty":
        return CheckCircle;
      case "occupied":
        return XCircle;
      case "maintenance":
        return AlertCircle;
      // case 'mixed':
      //   return AlertCircle;
      default:
        return AlertCircle;
    }
  };

  const getBookingStatusColor = (status: Booking["bookingStatus"]) => {
    const colors = {
      BOOKED: "bg-yellow-100 text-yellow-800",
      CHECKED_IN: "bg-green-100 text-green-800",
      CHECKED_OUT: "bg-gray-100 text-gray-800",
      CANCELLED: "bg-red-100 text-red-800",
    };
    return colors[status] || "bg-gray-100 text-gray-800";
  };

  const formatDate = (dateString: string) => {
    if (!dateString) return "N/A";

    const date = new Date(dateString);

    if (Number.isNaN(date.getTime())) {
      return "N/A";
    }

    return date.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const formatTime = (dateString?: string | null) => {
    if (!dateString) return "N/A";

    const date = new Date(dateString);

    if (Number.isNaN(date.getTime())) {
      return "N/A";
    }

    return date.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  };

  const formatDateTime = (dateString?: string | null) => {
    if (!dateString) return "N/A";

    return `${formatDate(dateString)} ${formatTime(dateString)}`;
  };

  const changeMonthRange = (direction: number) => {
    setCurrentDate((prev) => {
      const newDate = new Date(prev);
      newDate.setMonth(prev.getMonth() + direction * monthsToShow);
      return newDate;
    });
  };

  const scrollLeft = () => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollBy({ left: -300, behavior: "smooth" });
    }
  };

  const scrollRight = () => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollBy({ left: 300, behavior: "smooth" });
    }
  };

  const checkScroll = () => {
    if (scrollContainerRef.current) {
      const { scrollWidth, clientWidth } = scrollContainerRef.current;
      setShowScrollButtons(scrollWidth > clientWidth);
    }
  };

  useEffect(() => {
    checkScroll();
    window.addEventListener("resize", checkScroll);
    return () => window.removeEventListener("resize", checkScroll);
  }, [monthsData]);

  if (loading) {
    return (
      <div className="mx-auto">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-48 mb-6"></div>
          <div className="h-12 bg-gray-200 rounded w-full mb-6"></div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white rounded-xl shadow-sm p-4">
                <div className="h-8 bg-gray-200 rounded w-32 mb-4"></div>
                <div className="grid grid-cols-7 gap-1 mb-2">
                  {["S", "M", "T", "W", "T", "F", "S"].map((day) => (
                    <div key={day} className="h-6 bg-gray-200 rounded"></div>
                  ))}
                </div>
                {Array.from({ length: 35 }).map((_, j) => (
                  <div key={j} className="h-12 bg-gray-200 rounded mb-1"></div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto">
      <ApiErrorAlert error={actionError} />

      {/* Toast Notification */}
      {toast.show && (
        <div
          className={`fixed top-4 right-4 z-50 p-4 rounded-lg shadow-lg flex items-center gap-3 min-w-[300px] ${
            toast.type === "success"
              ? "bg-green-50 border border-green-200"
              : "bg-red-50 border border-red-200"
          }`}
        >
          <div
            className={`p-1 rounded-full ${toast.type === "success" ? "bg-green-100" : "bg-red-100"}`}
          >
            {toast.type === "success" ? (
              <CheckCircle className="w-5 h-5 text-green-600" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-600" />
            )}
          </div>
          <span className="text-sm font-medium text-gray-800 flex-1">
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
          <h1 className="text-2xl font-bold text-gray-800">Room Calendar</h1>
          <p className="text-sm text-gray-500 mt-1">
            View room occupancy and availability
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          {/* Months Dropdown */}
          <div className="relative">
            <select
              value={monthsToShow}
              onChange={(e) => setMonthsToShow(Number(e.target.value))}
              className="appearance-none px-4 py-2 pr-10 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm font-medium text-gray-700"
            >
              <option value={1}>1 Month</option>
              <option value={2}>2 Months</option>
              <option value={3}>3 Months</option>
              <option value={6}>6 Months</option>
              <option value={12}>12 Months</option>
            </select>
            <ChevronDown className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4 pointer-events-none" />
          </div>

          <button
            onClick={() => fetchCalendarData(true)}
            disabled={refreshing}
            className="px-3 py-2 text-gray-600 hover:text-gray-800 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 transition-all disabled:opacity-50 flex items-center gap-2 text-sm"
          >
            <RefreshCw
              className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* Navigation */}
      <div className="flex justify-between items-center mb-6 bg-white rounded-lg p-4 shadow-sm border border-gray-100">
        <button
          onClick={() => changeMonthRange(-1)}
          className="p-2 hover:bg-gray-100 rounded-lg transition-all flex items-center gap-2"
        >
          <ChevronLeft className="w-5 h-5 text-gray-600" />
          <span className="hidden sm:inline text-sm">Previous</span>
        </button>
        <div className="flex items-center gap-2">
          <CalendarIcon className="w-5 h-5 text-blue-500" />
          <span className="text-sm font-medium text-gray-700">
            {monthsData.length > 0 &&
              `${monthsData[0].month} ${monthsData[0].year}`}
            {monthsData.length > 1 &&
              ` - ${monthsData[monthsData.length - 1].month} ${monthsData[monthsData.length - 1].year}`}
          </span>
        </div>
        <button
          onClick={() => changeMonthRange(1)}
          className="p-2 hover:bg-gray-100 rounded-lg transition-all flex items-center gap-2"
        >
          <span className="hidden sm:inline text-sm">Next</span>
          <ChevronRight className="w-5 h-5 text-gray-600" />
        </button>
      </div>

      {/* Legend */}
      <div className="bg-white rounded-lg shadow-sm p-4 mb-6 border border-gray-100 overflow-x-auto">
        <div className="flex flex-wrap items-center gap-4 md:gap-6">
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 bg-green-100 border border-green-300 rounded"></div>
            <span className="text-sm text-gray-600">Empty</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 bg-red-100 border border-red-300 rounded"></div>
            <span className="text-sm text-gray-600">Occupied</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 bg-blue-100 border border-blue-300 rounded"></div>
            <span className="text-sm text-gray-600">Maintenance</span>
          </div>
          {/* <div className="flex items-center gap-2">
            <div className="w-4 h-4 bg-yellow-100 border border-yellow-300 rounded"></div>
            <span className="text-sm text-gray-600">Mixed</span>
          </div> */}
          <div className="flex items-center gap-2">
            <DoorOpen className="w-4 h-4 text-emerald-600" />
            <span className="text-sm text-gray-600">Avl (available rooms)</span>
          </div>
          {/* <div className="flex items-center gap-2">
            <DoorClosed className="w-4 h-4 text-rose-600" />
            <span className="text-sm text-gray-600">Occ (occupied rooms)</span>
          </div> */}
          <div className="flex items-center gap-2 ml-auto">
            <div className="w-4 h-4 bg-blue-500 border border-blue-600 rounded"></div>
            <span className="text-sm text-gray-600">Today</span>
          </div>
        </div>
      </div>

      {/* Scrollable Calendar Container */}
      <div className="relative">
        {showScrollButtons && (
          <>
            <button
              onClick={scrollLeft}
              className="absolute left-0 top-1/2 transform -translate-y-1/2 z-10 bg-white shadow-lg rounded-full p-2 hover:bg-gray-50 transition-all border border-gray-200"
            >
              <ChevronLeft className="w-5 h-5 text-gray-600" />
            </button>
            <button
              onClick={scrollRight}
              className="absolute right-0 top-1/2 transform -translate-y-1/2 z-10 bg-white shadow-lg rounded-full p-2 hover:bg-gray-50 transition-all border border-gray-200"
            >
              <ChevronRight className="w-5 h-5 text-gray-600" />
            </button>
          </>
        )}

        <div
          ref={scrollContainerRef}
          className="flex gap-6 overflow-x-auto pb-4 scroll-smooth hide-scrollbar"
          style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
        >
          {monthsData.map((monthData, monthIndex) => (
            <div
              key={monthIndex}
              className="flex-shrink-0 w-full md:w-[calc(50%-12px)] lg:w-[calc(33.333%-16px)] min-w-[280px]"
            >
              <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden h-full">
                {/* Month Header */}
                <div className="bg-gradient-to-r from-blue-50 to-indigo-50 px-4 py-3 border-b border-gray-100">
                  <h3 className="text-lg font-semibold text-gray-800">
                    {monthData.month} {monthData.year}
                  </h3>
                </div>

                {/* Day Headers */}
                <div className="grid grid-cols-7 gap-0 border-b border-gray-100">
                  {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                    (day) => (
                      <div
                        key={day}
                        className="py-2 text-center text-xs font-medium text-gray-600 bg-gray-50/50"
                      >
                        {day.substring(0, 3)}
                      </div>
                    ),
                  )}
                </div>

                {/* Days Grid with Background Colors */}
                <div className="grid grid-cols-7 gap-0">
                  {monthData.days.map((dayInfo, index) => {
                    const StatusIcon = getStatusIcon(dayInfo.status);
                    const isToday = dayInfo.isToday;
                    const bgColor = getDayBackgroundColor(
                      dayInfo.status,
                      dayInfo.isCurrentMonth,
                      isToday,
                    );

                    const todayStart = new Date();
                    todayStart.setHours(0, 0, 0, 0);
                    const isPastDate =
                      dayInfo.isCurrentMonth &&
                      !isToday &&
                      dayInfo.date.getTime() < todayStart.getTime();

                    return (
                      <div
                        key={index}
                        onClick={() => handleDateClick(dayInfo)}
                        className={`
                        relative min-h-[68px] p-1 border-r border-b border-gray-100
                        ${bgColor}
                        ${dayInfo.isCurrentMonth ? "cursor-pointer" : ""}
                        ${isToday ? "ring-2 ring-blue-500 ring-inset" : ""}
                        ${isPastDate ? "opacity-50" : ""}
                        transition-all duration-200
                        hover:shadow-inner
                      `}
                      >
                        <div className="flex flex-col h-full">
                          <span
                            className={`
                            text-xs font-medium px-1 py-0.5 rounded-full inline-block w-6 text-center
                            ${!dayInfo.isCurrentMonth ? "text-gray-400" : "text-gray-700"}
                            ${isToday ? "bg-blue-500 text-white" : ""}
                          `}
                          >
                            {dayInfo.dayNumber}
                          </span>

                          {dayInfo.isCurrentMonth && dayInfo.daySummary && (
                            <div className="mt-0.5 leading-tight">
                              {/* Past dates: Avl hide — only today + future */}
                              {!isPastDate &&
                                dayInfo.daySummary.availableCount > 0 && (
                                  <div className="text-[10px] font-semibold text-emerald-600">
                                    {dayInfo.daySummary.availableCount} Avl
                                  </div>
                                )}
                              {dayInfo.daySummary.occupiedCount > 0 && (
                                <div className="text-[10px] font-semibold text-rose-600">
                                  {dayInfo.daySummary.occupiedCount} Occ
                                </div>
                              )}
                            </div>
                          )}

                          {dayInfo.isCurrentMonth &&
                            dayInfo.status !== "empty" && (
                              <div className="flex-1 flex items-center justify-center mt-0.5">
                                <div
                                  className={`
                                w-full px-0.5 py-0.5 rounded text-[9px] font-medium flex items-center justify-center gap-0.5
                                ${getStatusColor(dayInfo.status)}
                              `}
                                >
                                  <StatusIcon className="w-2.5 h-2.5" />
                                  <span className="hidden xl:inline">
                                    {getStatusLabel(dayInfo.status).substring(
                                      0,
                                      3,
                                    )}
                                  </span>
                                </div>
                              </div>
                            )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ==================== DAY DETAIL MODAL ==================== */}
      {/* Opens on clicking any current-month date. Shows two lists: */}
      {/* Available rooms (click -> room detail page) and Occupied rooms (click -> booking detail page) */}
      {isDayDetailModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col">
            <ApiErrorAlert error={actionError} />

            {/* Fixed Header */}
            <div className="flex-shrink-0 bg-white border-b border-gray-100 px-6 py-4 flex justify-between items-center rounded-t-xl">
              <div>
                <h2 className="text-xl font-bold text-gray-800">
                  Room Status for{" "}
                  {selectedDate ? formatDate(selectedDate.toISOString()) : ""}
                </h2>
                {dayDetail && (
                  <p className="text-sm text-gray-500">
                    {dayDetail.totalRooms} total rooms —{" "}
                    {dayDetail.availableCount} available,{" "}
                    {dayDetail.occupiedCount} occupied
                  </p>
                )}
              </div>
              <button
                onClick={closeDayDetailModal}
                className="p-1 hover:bg-gray-100 rounded-lg transition-all"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-6 py-4">
              {dayDetailLoading && (
                <div className="flex items-center justify-center py-10">
                  <RefreshCw className="w-6 h-6 text-blue-500 animate-spin" />
                  <span className="ml-2 text-sm text-gray-500">
                    Loading room details...
                  </span>
                </div>
              )}

              {!dayDetailLoading && dayDetail && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* -------- Available Rooms Column -------- */}
                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <DoorOpen className="w-4 h-4 text-emerald-600" />
                      <h3 className="text-sm font-semibold text-emerald-700">
                        Available Rooms ({dayDetail.availableRooms.length})
                      </h3>
                    </div>

                    {dayDetail.availableRooms.length === 0 && (
                      <p className="text-sm text-gray-400">
                        No rooms available on this date.
                      </p>
                    )}

                    <div className="space-y-2">
                      {dayDetail.availableRooms.map((room) => (
                        <button
                          key={room.roomId}
                          onClick={() => goToRoom(room.roomId)}
                          className="w-full text-left bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg p-3 transition-all flex items-center justify-between"
                        >
                          <div className="flex items-center gap-2">
                            <Bed className="w-4 h-4 text-emerald-600" />
                            <div>
                              <p className="text-sm font-semibold text-gray-800">
                                Room #{room.roomNumber}
                              </p>
                              <p className="text-xs text-gray-500">
                                {room.roomType} • Floor {room.floor}
                              </p>
                            </div>
                          </div>
                          <Eye className="w-4 h-4 text-emerald-500" />
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* -------- Occupied Rooms Column -------- */}
                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <DoorClosed className="w-4 h-4 text-rose-600" />

                      <h3 className="text-sm font-semibold text-rose-700">
                        Occupied Rooms ({dayDetail.occupiedRooms.length})
                      </h3>
                    </div>

                    {dayDetail.occupiedRooms.length === 0 && (
                      <p className="text-sm text-gray-400">
                        No occupied rooms on this date.
                      </p>
                    )}

                    <div className="space-y-3">
                      {dayDetail.occupiedRooms.map((room) => (
                        <div
                          key={room.roomId}
                          className="bg-rose-50 border border-rose-200 rounded-lg p-3"
                        >
                          {/* ROOM HEADER */}
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                              <Bed className="w-4 h-4 text-rose-600" />

                              <div>
                                <span className="text-sm font-semibold text-gray-800">
                                  Room #{room.roomNumber}
                                </span>

                                <p className="text-xs text-gray-500">
                                  {room.roomType} • Floor {room.floor}
                                </p>
                              </div>
                            </div>

                            <span className="px-2 py-1 rounded-full bg-rose-100 text-rose-700 text-[10px] font-semibold">
                              OCCUPIED
                            </span>
                          </div>

                          {/* ROOM BOOKINGS */}
                          <div className="space-y-2 mt-3">
                            {asArray(room.bookings).map((booking) => {
                              const customerName =
                                booking.customerName ||
                                booking.customer?.name ||
                                "N/A";

                              const customerMobile =
                                booking.customerMobile ||
                                booking.customer?.mobile ||
                                "N/A";

                              return (
                                <button
                                  key={booking.booking_id}
                                  onClick={() =>
                                    goToBooking(booking.booking_id)
                                  }
                                  className="w-full text-left bg-white hover:bg-rose-100 border border-rose-100 rounded-lg p-3 transition-all"
                                >
                                  {/* BOOKING HEADER */}
                                  <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center gap-2">
                                      <span className="text-xs font-semibold text-gray-800">
                                        {booking.bookingNumber}
                                      </span>

                                      <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${getBookingStatusColor(
                                          booking.bookingStatus,
                                        )}`}
                                      >
                                        {booking.bookingStatus}
                                      </span>
                                    </div>

                                    <Eye className="w-4 h-4 text-rose-500" />
                                  </div>

                                  {/* BOOKING TYPE */}
                                  <div className="flex items-center gap-1 text-xs text-gray-600 mb-2">
                                    <Clock className="w-3 h-3" />

                                    <span>
                                      {booking.bookingType === "HOURLY"
                                        ? "Hourly Booking"
                                        : "Daily Booking"}
                                    </span>
                                  </div>

                                  {/* CUSTOMER */}
                                  <div className="flex items-center gap-1 text-xs text-gray-600">
                                    <User className="w-3 h-3" />

                                    <span>{customerName}</span>
                                  </div>

                                  {/* MOBILE */}
                                  <div className="flex items-center gap-1 text-xs text-gray-600 mt-1">
                                    <Phone className="w-3 h-3" />

                                    <span>{customerMobile}</span>
                                  </div>

                                  {/* EXACT CHECK-IN TIME */}
                                  <div className="flex items-center gap-1 text-xs text-gray-600 mt-2">
                                    <DoorOpen className="w-3 h-3 text-emerald-600" />

                                    <span>
                                      {formatDateTime(booking.checkInDate)}
                                    </span>
                                  </div>

                                  {/* EXACT CHECK-OUT TIME */}
                                  <div className="flex items-center gap-1 text-xs text-gray-600 mt-1">
                                    <DoorClosed className="w-3 h-3 text-rose-600" />

                                    <span>
                                      {formatDateTime(booking.checkOutDate)}
                                    </span>
                                  </div>

                                  {/* TIME RANGE */}
                                  <div className="mt-2 pt-2 border-t border-gray-100">
                                    <div className="flex items-center gap-1 text-xs font-semibold text-gray-700">
                                      <Clock className="w-3 h-3 text-blue-500" />

                                      <span>
                                        {formatTime(booking.checkInDate)}
                                        {" → "}
                                        {formatTime(booking.checkOutDate)}
                                      </span>
                                    </div>
                                  </div>

                                  {/* AMOUNT */}
                                  <div className="flex items-center justify-between mt-2 pt-2 border-t border-gray-100">
                                    <span className="text-[11px] text-gray-500">
                                      Total
                                    </span>

                                    <span className="text-xs font-semibold text-gray-800">
                                      ₹
                                      {Number(
                                        booking.totalAmount || 0,
                                      ).toLocaleString("en-IN")}
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Fixed Footer */}
            <div className="flex-shrink-0 bg-white border-t border-gray-100 px-6 py-4 rounded-b-xl">
              <button
                onClick={closeDayDetailModal}
                className="w-full px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-all"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom CSS for hide scrollbar */}
      <style>{`
        .hide-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .hide-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}</style>
    </div>
  );
}

function parseCutoffTime(timeStr?: string | null): {
  hour: number;
  minute: number;
} {
  if (!timeStr || typeof timeStr !== "string") {
    return { hour: 10, minute: 0 };
  }

  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return { hour: 10, minute: 0 };

  let hour = parseInt(match[1], 10);
  const minute = parseInt(match[2], 10);
  const period = match[3].toUpperCase();

  if (period === "AM" && hour === 12) hour = 0;
  if (period === "PM" && hour !== 12) hour += 12;

  return { hour, minute };
}
function getBillingCycleDate(
  dateValue: string | Date,
  cutoff: { hour: number; minute: number },
): Date | null {
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return null;

  const cycleStart = new Date(d);
  cycleStart.setHours(cutoff.hour, cutoff.minute, 0, 0);

  if (d < cycleStart) {
    cycleStart.setDate(cycleStart.getDate() - 1);
  }

  cycleStart.setHours(0, 0, 0, 0);
  return cycleStart;
}
function getOccupiedDates(
  checkIn: string | Date,
  checkOut: string | Date,
  cutoff: { hour: number; minute: number },
): string[] {
  const start = new Date(checkIn);
  const end = new Date(checkOut);

  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    end <= start
  ) {
    return [];
  }

  const startCycle = getBillingCycleDate(start, cutoff);
  const endCycle = getBillingCycleDate(end, cutoff);

  if (!startCycle || !endCycle) return [];

  const dates: string[] = [];
  const cursor = new Date(startCycle);

  while (cursor <= endCycle) {
    dates.push(toDateKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }

  return dates;
}
