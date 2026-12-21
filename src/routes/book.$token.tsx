import { ApiErrorAlert } from "@/components/ApiErrorAlert";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useLatestRequest } from "@/hooks/useLatestRequest";
import { useSafeTimeout } from "@/hooks/useSafeTimeout";
import {
  getApiErrorMessage,
  logClientError,
  normalizeApiError,
} from "@/lib/api-error";
// src/routes/book/$token.tsx

import {
  public_available_rooms,
  public_booking_info,
  public_create_booking,
  server_post_json,
} from "@/services/Serviceconnection";
import { createFileRoute } from "@tanstack/react-router";
import { State } from "country-state-city";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  BedDouble,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Heart,
  Hotel,
  Loader2,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  Star,
  User,
  Users,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

export const Route = createFileRoute("/book/$token")({
  component: BookingPage,
});

/* =========================================================
   TYPES
========================================================= */

interface Hotel {
  hotelName?: string;
  logo?: string;
  city?: string;
  state?: string;
  country?: string;
  checkInTime?: string;
  checkOutTime?: string;
  rating?: number;
  totalRooms?: number;
}

interface Branch {
  branchName?: string;
  branchCode?: string;
  address?: string;
  city?: string;
  state?: string;
  stateCode?: string;
  country?: string;
}

interface Room {
  id: string;
  roomId?: string;
  _id?: string;
  roomNumber?: string;
  roomType?: string;
  floor?: number;
  capacity?: number;
  rentPerNight?: number;
  amenities?: string[];
  description?: string;
  images?: string[];
  status?: string;
  availabilityStatus?: string;
  isAvailable?: boolean;
  bookingStatus?: string | null;
}

interface BookingResponse {
  bookingReference?: string;
  bookingNumber?: string;
  booking?: {
    bookingNumber?: string;
    booking_id?: string;
    bookingReference?: string;
  };
  room?: {
    roomNumber?: string;
    roomType?: string;
    nights?: number;
    totalAmount?: number;
    rentPerNight?: number;
  };
}

interface Guest {
  name: string;
  mobile: string;
  email: string;
  gender: string;
  address: string;
  state: string;
  stateCode: string;
  idProofType: string;
  idProofNumber: string;
  remarks: string;
}

/* =========================================================
   GST STATE CODES (same as hotel management)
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

  // Fallback: case-insensitive match
  const key = Object.keys(GST_STATE_CODES).find(
    (k) => k.toLowerCase() === stateName.toLowerCase(),
  );
  return key ? GST_STATE_CODES[key] : "";
};

/* =========================================================
   HELPERS
========================================================= */

const getToday = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const getTomorrow = (fromDate?: string) => {
  const date = fromDate ? new Date(`${fromDate}T00:00:00`) : new Date();
  date.setDate(date.getDate() + 1);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const formatDate = (date?: string) => {
  if (!date) return "";
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const formatCurrency = (value?: number) => {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
};

const calculateNights = (checkIn: string, checkOut: string) => {
  if (!checkIn || !checkOut) return 0;
  const start = new Date(`${checkIn}T00:00:00`);
  const end = new Date(`${checkOut}T00:00:00`);
  const difference = end.getTime() - start.getTime();
  return Math.max(0, Math.ceil(difference / (1000 * 60 * 60 * 24)));
};

const getRatingStars = (rating?: number) => {
  const stars = [];
  const fullStars = Math.floor(rating || 0);
  const hasHalfStar = (rating || 0) - fullStars >= 0.5;

  for (let i = 0; i < fullStars; i++) {
    stars.push("full");
  }
  if (hasHalfStar) {
    stars.push("half");
  }
  while (stars.length < 5) {
    stars.push("empty");
  }
  return stars;
};

const createEmptyGuest = (): Guest => ({
  name: "",
  mobile: "",
  email: "",
  gender: "MALE",
  address: "",
  state: "",
  stateCode: "",
  idProofType: "AADHAR",
  idProofNumber: "",
  remarks: "",
});

/* =========================================================
   ROOM STATUS HELPERS
========================================================= */

const getRoomStatus = (
  room: Room,
): {
  label: string;
  color: string;
  bgColor: string;
  borderColor: string;
  icon: React.ReactNode;
  isAvailable: boolean;
} => {
  const isAvailable = room.isAvailable === true;
  const status = room.availabilityStatus || room.status || "";
  const bookingStatus = room.bookingStatus;

  if (isAvailable && status === "AVAILABLE") {
    return {
      label: "Available",
      color: "text-emerald-700",
      bgColor: "bg-emerald-50",
      borderColor: "border-emerald-200",
      icon: <CheckCircle2 className="h-3.5 w-3.5" />,
      isAvailable: true,
    };
  }

  if (
    bookingStatus === "BOOKED" ||
    status === "BOOKED" ||
    status === "OCCUPIED"
  ) {
    return {
      label: status === "OCCUPIED" ? "Checked In" : "Booked",
      color: "text-rose-700",
      bgColor: "bg-rose-50",
      borderColor: "border-rose-200",
      icon: <XCircle className="h-3.5 w-3.5" />,
      isAvailable: false,
    };
  }

  if (status === "CHECKED_IN" || bookingStatus === "CHECKED_IN") {
    return {
      label: "Checked In",
      color: "text-amber-700",
      bgColor: "bg-amber-50",
      borderColor: "border-amber-200",
      icon: <AlertCircle className="h-3.5 w-3.5" />,
      isAvailable: false,
    };
  }

  return {
    label: "Unavailable",
    color: "text-gray-500",
    bgColor: "bg-gray-50",
    borderColor: "border-gray-200",
    icon: <XCircle className="h-3.5 w-3.5" />,
    isAvailable: false,
  };
};

/* =========================================================
   PAGE
========================================================= */

function BookingPage() {
  const scheduleTimeout = useSafeTimeout();

  const {
    actionError,
    clearActionError,
    reportActionError,
    runAction,
    isActionPending,
  } = useAsyncAction();
  const startRequest = useLatestRequest();

  const { token } = Route.useParams();

  /* =======================================================
     HOTEL
  ======================================================= */

  const [hotel, setHotel] = useState<Hotel | null>(null);
  const [branch, setBranch] = useState<Branch | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");

  /* =======================================================
     SEARCH
  ======================================================= */

  const [checkInDate, setCheckInDate] = useState(getToday());
  const [checkOutDate, setCheckOutDate] = useState(getTomorrow());
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [roomsError, setRoomsError] = useState("");
  const [searched, setSearched] = useState(false);

  /* =======================================================
     SELECTED ROOM
  ======================================================= */

  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);

  /* =======================================================
     CUSTOMER - Primary Guest
  ======================================================= */

  const [customer, setCustomer] = useState({
    name: "",
    mobile: "",
    email: "",
    gender: "MALE",
    address: "",
    state: "",
    stateCode: "",
    idProofType: "AADHAR",
    idProofNumber: "",
    remarks: "",
  });

  /* =======================================================
     ADDITIONAL GUESTS
  ======================================================= */

  const [additionalGuests, setAdditionalGuests] = useState<Guest[]>([]);
  const [guestErrors, setGuestErrors] = useState<{ [key: string]: string }>({});

  /* =======================================================
     STATE DROPDOWN STATES (same logic as hotel form)
  ======================================================= */

  const allIndiaStates = State.getStatesOfCountry("IN");

  // Primary guest state dropdown
  const [showPrimaryStateDropdown, setShowPrimaryStateDropdown] =
    useState(false);
  const [primaryStateInput, setPrimaryStateInput] = useState("");
  const primaryStateDropdownRef = useRef<HTMLDivElement>(null);

  // Additional guests state dropdown
  const [showGuestStateDropdown, setShowGuestStateDropdown] = useState(false);
  const [guestStateInput, setGuestStateInput] = useState("");
  const [activeGuestIndex, setActiveGuestIndex] = useState<number>(-1);

  const filteredPrimaryStates = allIndiaStates.filter((s) =>
    s.name.toLowerCase().includes(primaryStateInput.toLowerCase()),
  );

  const filteredGuestStates = allIndiaStates.filter((s) =>
    s.name.toLowerCase().includes(guestStateInput.toLowerCase()),
  );

  /* =======================================================
     BOOKING STATE
  ======================================================= */

  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingError, setBookingError] = useState("");
  const [bookingSuccess, setBookingSuccess] = useState<BookingResponse | null>(
    null,
  );

  /* =======================================================
     CALCULATIONS
  ======================================================= */

  const nights = useMemo(
    () => calculateNights(checkInDate, checkOutDate),
    [checkInDate, checkOutDate],
  );
  const totalGuests = adults + children;

  const totalAmount = useMemo(() => {
    if (!selectedRoom) return 0;
    return (Number(selectedRoom.rentPerNight) || 0) * nights;
  }, [selectedRoom, nights]);

  /* =======================================================
     SYNC ADDITIONAL GUESTS WITH ADULT COUNT
  ======================================================= */

  useEffect(() => {
    const targetCount = Math.max(0, adults - 1);
    setAdditionalGuests((prev) => {
      if (prev.length === targetCount) return prev;
      return prev.length > targetCount
        ? prev.slice(0, targetCount)
        : [
            ...prev,
            ...Array.from(
              { length: targetCount - prev.length },
              createEmptyGuest,
            ),
          ];
    });
  }, [adults]);

  /* =======================================================
     CLOSE STATE DROPDOWNS ON OUTSIDE CLICK
  ======================================================= */

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        primaryStateDropdownRef.current &&
        !primaryStateDropdownRef.current.contains(event.target as Node)
      ) {
        setShowPrimaryStateDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  /* =======================================================
     UPDATE PRIMARY GUEST
  ======================================================= */

  const updateCustomer = (field: string, value: string) => {
    setCustomer((prev) => {
      if (field === "state") {
        return {
          ...prev,
          state: value,
          stateCode: getGstStateCode(value), // Auto-set numeric GST code
        };
      }
      return {
        ...prev,
        [field]: value,
      };
    });
    setBookingError("");
    setGuestErrors({});
  };

  /* =======================================================
     UPDATE ADDITIONAL GUEST
  ======================================================= */

  const updateAdditionalGuest = (
    index: number,
    field: string,
    value: string,
  ) => {
    setAdditionalGuests((prev) => {
      const updated = [...prev];
      if (!updated[index]) {
        return prev;
      }
      if (field === "state") {
        updated[index] = {
          ...updated[index],
          state: value,
          stateCode: getGstStateCode(value), // Auto-set numeric GST code
        };
        return updated;
      }
      updated[index] = {
        ...updated[index],
        [field]: value,
      };
      return updated;
    });
    setBookingError("");
    setGuestErrors({});
  };

  /* =======================================================
     LOAD HOTEL
  ======================================================= */

  useEffect(() => {
    let active = true;
    const loadHotel = async () => {
      const request = startRequest("loadHotel");
      clearActionError();

      try {
        setLoading(true);
        setPageError("");
        const response = await server_post_json(
          public_booking_info(token),
          {},
          { signal: request.signal },
        );
        if (!request.isCurrent()) return;

        if (!active) return;
        const data = response?.data?.data || response?.data || {};
        setHotel(data?.hotel || null);
        setBranch(data?.branch || null);
      } catch (error: unknown) {
        if (!request.isCurrent()) return;

        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);

        if (!active) return;
        setPageError(
          getApiErrorMessage(
            error,
            "This booking link is invalid or no longer available.",
          ),
        );
      } finally {
        if (request.isCurrent()) {
          if (active) setLoading(false);
        }
      }
    };
    clearActionError();

    loadHotel();
    return () => {
      active = false;
    };
  }, [token, reportActionError, startRequest, clearActionError]);

  /* =======================================================
     AUTO-UPDATE CHECKOUT
  ======================================================= */

  const handleCheckInChange = (value: string) => {
    setCheckInDate(value);
    if (checkOutDate <= value) {
      setCheckOutDate(getTomorrow(value));
    }
  };

  /* =======================================================
     SEARCH ROOMS
  ======================================================= */

  const handleSearchRooms = async () => {
    const request = startRequest("handleSearchRooms");
    clearActionError();

    setRoomsError("");
    setBookingError("");
    setSelectedRoom(null);

    if (!checkInDate) {
      setRoomsError("Please select check-in date.");
      return;
    }
    if (!checkOutDate) {
      setRoomsError("Please select check-out date.");
      return;
    }
    if (checkOutDate <= checkInDate) {
      setRoomsError("Check-out date must be after check-in date.");
      return;
    }
    if (adults < 1) {
      setRoomsError("At least one adult is required.");
      return;
    }

    try {
      setRoomsLoading(true);
      const response = await server_post_json(
        public_available_rooms(token),
        {
          checkInDate,
          checkOutDate,
          adults,
          children,
        },
        { signal: request.signal },
      );
      if (!request.isCurrent()) return;

      const data = response?.data?.data || response?.data || {};
      const availableRooms = Array.isArray(data?.rooms) ? data.rooms : [];

      // Normalize room data - ensure id field exists
      const normalizedRooms = availableRooms.map((room: Room) => ({
        ...room,
        id: room._id || room.id || room.roomId || "",
      }));

      setRooms(normalizedRooms);
      setSearched(true);
      if (normalizedRooms.length === 0) {
        setRoomsError("No rooms are available for the selected dates.");
      }
      scheduleTimeout(() => {
        document.getElementById("rooms-section")?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }, 100);
    } catch (error: unknown) {
      if (!request.isCurrent()) return;

      if (normalizeApiError(error).kind === "cancelled") return;
      reportActionError(error);

      setRooms([]);
      setSearched(true);
      setRoomsError(
        getApiErrorMessage(error, "Unable to check room availability."),
      );
    } finally {
      if (request.isCurrent()) {
        setRoomsLoading(false);
      }
    }
  };

  /* =======================================================
     SELECT ROOM - Only allow if available
  ======================================================= */

  const handleSelectRoom = (room: Room) => {
    const status = getRoomStatus(room);
    if (!status.isAvailable) {
      setBookingError("This room is not available for booking.");
      return;
    }

    const roomId = room?.id || room?._id || room?.roomId;
    if (!roomId) {
      setBookingError(
        "Unable to identify the selected room. Please select another room.",
      );
      return;
    }

    const normalizedRoom: Room = {
      ...room,
      id: roomId,
    };

    setSelectedRoom(normalizedRoom);
    setBookingError("");
    setGuestErrors({});

    if (normalizedRoom.capacity && adults > normalizedRoom.capacity) {
      setAdults(normalizedRoom.capacity);
    }

    scheduleTimeout(() => {
      document.getElementById("guest-section")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 100);
  };

  /* =======================================================
     VALIDATE GUESTS
  ======================================================= */

  const validateGuests = (): boolean => {
    const errors: { [key: string]: string } = {};
    let isValid = true;

    if (!customer.name.trim()) {
      errors["primary_name"] = "Primary guest name is required.";
      isValid = false;
    }
    if (!customer.mobile.trim()) {
      errors["primary_mobile"] = "Primary guest mobile is required.";
      isValid = false;
    }

    additionalGuests.forEach((guest, index) => {
      const guestNumber = index + 2;
      if (!guest.name.trim()) {
        errors[`guest_${guestNumber}_name`] =
          `Guest ${guestNumber} name is required.`;
        isValid = false;
      }
      if (!guest.mobile.trim()) {
        errors[`guest_${guestNumber}_mobile`] =
          `Guest ${guestNumber} mobile is required.`;
        isValid = false;
      }
    });

    setGuestErrors(errors);
    return isValid;
  };

  /* =======================================================
     CREATE BOOKING
  ======================================================= */

  const handleBooking = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    return runAction("handleBooking", async () => {
      event.preventDefault();

      setBookingError("");
      setGuestErrors({});

      if (!selectedRoom) {
        setBookingError("Please select a room.");
        return;
      }

      // Re-check room availability before booking
      const status = getRoomStatus(selectedRoom);
      if (!status.isAvailable) {
        setBookingError("This room is no longer available for booking.");
        return;
      }

      const roomId =
        selectedRoom?.id || selectedRoom?._id || selectedRoom?.roomId;
      if (!roomId) {
        setBookingError(
          "Selected room could not be identified. Please select the room again.",
        );
        return;
      }

      if (!validateGuests()) {
        document.getElementById("guest-section")?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
        return;
      }

      if (!checkInDate || !checkOutDate) {
        setBookingError("Please select valid booking dates.");
        return;
      }

      if (checkOutDate <= checkInDate) {
        setBookingError("Please select valid booking dates.");
        return;
      }

      if (selectedRoom.capacity && adults > selectedRoom.capacity) {
        setBookingError(
          `Room capacity is ${selectedRoom.capacity} adults. Please reduce the number of adults.`,
        );
        return;
      }

      try {
        setBookingLoading(true);

        const payload: Record<string, unknown> = {
          roomId: String(roomId),
          checkInDate,
          checkOutDate,
          adults,
          children,
          name: customer.name.trim(),
          mobile: customer.mobile.trim(),
          email: customer.email.trim(),
          gender: customer.gender,
          address: customer.address.trim(),
          state: customer.state.trim(),
          stateCode: customer.stateCode.trim(), // Numeric GST code
          idProofType: customer.idProofType,
          idProofNumber: customer.idProofNumber.trim(),
          remarks: customer.remarks.trim(),
        };

        if (additionalGuests.length > 0) {
          payload.additionalCustomers = additionalGuests.map((guest) => ({
            name: guest.name.trim(),
            mobile: guest.mobile.trim(),
            email: guest.email.trim(),
            gender: guest.gender,
            address: guest.address.trim(),
            state: guest.state.trim(),
            stateCode: guest.stateCode.trim(), // Numeric GST code
            idProofType: guest.idProofType,
            idProofNumber: guest.idProofNumber.trim(),
            remarks: guest.remarks.trim(),
          }));
        }

        const response = await server_post_json(
          public_create_booking(token),
          payload,
        );

        const data = response?.data?.data || response?.data || {};
        setBookingSuccess(data);

        window.scrollTo({
          top: 0,
          behavior: "smooth",
        });
      } catch (error: unknown) {
        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);

        logClientError("Dashboard operation failed", error);
        setBookingError(
          getApiErrorMessage(
            error,
            "Unable to create booking. Please try again.",
          ),
        );
      } finally {
        setBookingLoading(false);
      }
    });
  };

  /* =======================================================
     LOADING, ERROR, SUCCESS SCREENS
  ======================================================= */

  if (loading) {
    return (
      <div className="min-h-screen bg-[--bg-primary]">
        <div className="mx-auto flex min-h-screen max-w-7xl items-center justify-center px-5">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center"
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[--bg-accent]">
              <Loader2 className="h-6 w-6 animate-spin text-[--text-primary]" />
            </div>
            <p className="mt-5 text-sm font-semibold text-[--text-primary]">
              Loading booking page...
            </p>
            <p className="mt-1 text-xs text-[--text-muted]">
              Please wait a moment
            </p>
          </motion.div>
        </div>
      </div>
    );
  }

  if (pageError || !hotel) {
    return (
      <div className="min-h-screen bg-[--bg-primary] px-5">
        <div className="flex min-h-screen items-center justify-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-md rounded-2xl border border-[--border-color] bg-[--bg-card] p-8 text-center shadow-[0_25px_80px_rgba(0,0,0,0.07)]"
          >
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-50 text-red-600">
              <Building2 className="h-7 w-7" />
            </div>
            <p className="mt-6 text-[10px] font-bold uppercase tracking-[0.2em] text-[--text-muted]">
              BOOKING LINK
            </p>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-[--text-primary]">
              Booking page unavailable
            </h1>
            <p className="mt-3 text-sm leading-6 text-[--text-secondary]">
              {pageError ||
                "This booking link is invalid or the hotel is unavailable."}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-7 inline-flex items-center gap-2 rounded-xl bg-[--bg-accent] px-5 py-3 text-sm font-bold text-[--text-primary-inverse] transition hover:opacity-80"
            >
              Try again
              <ArrowRight className="h-4 w-4" />
            </button>
          </motion.div>
        </div>
      </div>
    );
  }

  if (bookingSuccess) {
    const bookingReference =
      bookingSuccess?.bookingReference ||
      bookingSuccess?.bookingNumber ||
      bookingSuccess?.booking?.bookingReference ||
      bookingSuccess?.booking?.bookingNumber ||
      bookingSuccess?.booking?.booking_id ||
      "CONFIRMED";

    const successRoom = bookingSuccess?.room;
    const successAmount = successRoom?.totalAmount ?? totalAmount;

    return (
      <div className="min-h-screen bg-[--bg-primary]">
        <header className="border-b border-[--border-color] bg-[--bg-card]">
          <div className="mx-auto flex min-h-[72px] max-w-7xl items-center justify-between px-5 sm:px-8">
            <div className="flex items-center gap-3">
              {hotel.logo ? (
                <img
                  src={hotel.logo}
                  alt={hotel.hotelName || "Hotel"}
                  className="h-11 w-11 rounded-2xl object-cover"
                />
              ) : (
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[--bg-accent] text-sm font-bold text-[--text-primary-inverse]">
                  {(hotel.hotelName || "H").charAt(0).toUpperCase()}
                </div>
              )}
              <div>
                <p className="text-sm font-bold text-[--text-primary]">
                  {hotel.hotelName}
                </p>
                {branch?.branchName && (
                  <p className="text-xs text-[--text-secondary]">
                    {branch.branchName}
                  </p>
                )}
              </div>
            </div>
            <div className="hidden items-center gap-2 rounded-full bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 sm:flex">
              <CheckCircle2 className="h-4 w-4" />
              Confirmed
            </div>
          </div>
        </header>

        <main className="mx-auto flex min-h-[calc(100vh-72px)] max-w-3xl items-center px-5 py-10 sm:px-8">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full overflow-hidden rounded-2xl border border-[--border-color] bg-[--bg-card] shadow-[0_30px_100px_rgba(0,0,0,0.08)]"
          >
            <div className="px-6 py-10 text-center sm:px-12 sm:py-14">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 300, damping: 20 }}
                className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"
              >
                <Check className="h-9 w-9" strokeWidth={2.5} />
              </motion.div>
              <p className="mt-7 text-[10px] font-extrabold uppercase tracking-[0.22em] text-[--text-muted]">
                RESERVATION CONFIRMED
              </p>
              <h1 className="mt-3 text-3xl font-extrabold tracking-[-0.05em] text-[--text-primary] sm:text-5xl">
                Your stay is booked.
              </h1>
              <p className="mx-auto mt-4 max-w-lg text-sm leading-6 text-[--text-secondary]">
                Your reservation at{" "}
                <span className="font-bold text-[--text-primary]">
                  {hotel.hotelName}
                </span>{" "}
                has been successfully created.
              </p>
              <div className="mx-auto mt-8 max-w-sm rounded-2xl bg-[--bg-accent] p-5 text-[--text-primary-inverse]">
                <p className="text-[9px] font-bold uppercase tracking-[0.2em] opacity-40">
                  BOOKING REFERENCE
                </p>
                <p className="mt-2 break-all text-xl font-extrabold tracking-wide">
                  {bookingReference}
                </p>
              </div>
            </div>

            <div className="border-t border-[--border-color] bg-[--bg-secondary] p-5 sm:p-8">
              <div className="grid overflow-hidden rounded-2xl border border-[--border-color] bg-[--bg-card] sm:grid-cols-2">
                <div className="border-b border-[--border-color] p-5 sm:border-r">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-[--text-muted]">
                    ROOM
                  </p>
                  <p className="mt-2 text-sm font-extrabold text-[--text-primary]">
                    Room{" "}
                    {successRoom?.roomNumber || selectedRoom?.roomNumber || "—"}
                  </p>
                  <p className="mt-1 text-xs text-[--text-secondary]">
                    {successRoom?.roomType || selectedRoom?.roomType || "Room"}
                  </p>
                </div>
                <div className="border-b border-[--border-color] p-5">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-[--text-muted]">
                    GUESTS
                  </p>
                  <p className="mt-2 text-sm font-extrabold text-[--text-primary]">
                    {adults} Adult{adults !== 1 ? "s" : ""}
                    {children > 0
                      ? `, ${children} Child${children !== 1 ? "ren" : ""}`
                      : ""}
                  </p>
                  <p className="mt-1 text-xs text-[--text-secondary]">
                    {adults} adult{adults > 1 ? "s" : ""} details provided
                  </p>
                </div>
                <div className="border-b border-[--border-color] p-5 sm:border-b-0 sm:border-r">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-[--text-muted]">
                    CHECK-IN
                  </p>
                  <p className="mt-2 text-sm font-extrabold text-[--text-primary]">
                    {formatDate(checkInDate)}
                  </p>
                  <p className="mt-1 flex items-center gap-1 text-xs text-[--text-secondary]">
                    <Clock3 className="h-3 w-3" />
                    {hotel.checkInTime || "12:00 PM"}
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-[--text-muted]">
                    CHECK-OUT
                  </p>
                  <p className="mt-2 text-sm font-extrabold text-[--text-primary]">
                    {formatDate(checkOutDate)}
                  </p>
                  <p className="mt-1 flex items-center gap-1 text-xs text-[--text-secondary]">
                    <Clock3 className="h-3 w-3" />
                    {hotel.checkOutTime || "11:00 AM"}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between rounded-2xl border border-[--border-color] bg-[--bg-card] px-5 py-4">
                <div>
                  <p className="text-xs text-[--text-muted]">
                    {successRoom?.nights ?? nights} night
                    {(successRoom?.nights ?? nights) !== 1 ? "s" : ""}
                  </p>
                  <p className="mt-1 text-sm font-bold text-[--text-primary]">
                    Total amount
                  </p>
                </div>
                <p className="text-xl font-extrabold tracking-tight text-[--text-primary]">
                  {formatCurrency(successAmount)}
                </p>
              </div>

              <div className="mt-5 flex gap-3 rounded-2xl bg-emerald-50 p-4 text-emerald-800">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />
                <p className="text-xs leading-5">
                  Please keep your booking reference{" "}
                  <span className="font-extrabold">{bookingReference}</span> for
                  your records.
                </p>
              </div>
            </div>
          </motion.div>
        </main>
      </div>
    );
  }

  /* =======================================================
     NORMAL PAGE
  ======================================================= */

  return (
    <div className="min-h-screen overflow-x-hidden bg-[--bg-primary] text-[--text-primary]">
      <ApiErrorAlert error={actionError} />

      {/* HEADER */}
      <header className="sticky top-0 z-50 border-b border-[--border-color] bg-[--bg-card]/90 backdrop-blur-xl">
        <div className="mx-auto flex min-h-[72px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            {hotel.logo ? (
              <img
                src={hotel.logo}
                alt={hotel.hotelName || "Hotel"}
                className="h-11 w-11 shrink-0 rounded-2xl object-cover"
              />
            ) : (
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[--bg-accent] text-sm font-bold text-[--text-primary-inverse]">
                {(hotel.hotelName || "H").charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold tracking-tight text-[--text-primary]">
                {hotel.hotelName}
              </p>
              {branch?.branchName && (
                <p className="truncate text-xs text-[--text-secondary]">
                  {branch.branchName}
                </p>
              )}
            </div>
          </div>
          <div className="hidden items-center gap-2 rounded-full bg-[--bg-secondary] px-3 py-2 text-[11px] font-semibold text-[--text-secondary] sm:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Direct booking
          </div>
        </div>
      </header>

      {/* HERO */}
      <section className="relative overflow-hidden bg-[--bg-accent]">
        <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-[--bg-primary]/[0.06] blur-3xl" />
        <div className="absolute -bottom-48 -right-32 h-[30rem] w-[30rem] rounded-full bg-[--bg-primary]/[0.05] blur-3xl" />

        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[1fr_470px] lg:gap-20 lg:px-8 lg:py-24">
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6 }}
            className="max-w-2xl"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-[--bg-primary]/10 bg-[--bg-primary]/[0.06] px-3 py-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[--text-primary-inverse]/60">
              <Sparkles className="h-3.5 w-3.5 text-[--text-primary-inverse]" />
              Welcome to {hotel.hotelName}
            </div>
            <h1 className="mt-6 text-5xl font-extrabold leading-[0.95] tracking-[-0.065em] text-[--text-primary-inverse] sm:text-6xl lg:text-7xl">
              Stay
              <br />
              comfortably.
              <br />
              <span className="text-[--text-primary-inverse]/35">
                Book directly.
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-sm leading-7 text-[--text-primary-inverse]/55 sm:text-base">
              Reserve your room directly with{" "}
              <span className="font-semibold text-[--text-primary-inverse]/85">
                {hotel.hotelName}
              </span>
              . Choose your dates, find an available room and complete your
              reservation.
            </p>
            {hotel.rating && (
              <div className="mt-4 flex items-center gap-2">
                <div className="flex gap-0.5">
                  {getRatingStars(hotel.rating).map((type, i) => (
                    <Star
                      key={i}
                      className={cn(
                        "h-4 w-4",
                        type === "full"
                          ? "fill-yellow-400 text-yellow-400"
                          : type === "half"
                            ? "fill-yellow-400/50 text-yellow-400"
                            : "text-[--text-muted]",
                      )}
                    />
                  ))}
                </div>
                <span className="text-sm font-semibold text-[--text-primary-inverse]/80">
                  {hotel.rating}
                </span>
                <span className="text-xs text-[--text-primary-inverse]/50">
                  · {hotel.totalRooms || 0} rooms
                </span>
              </div>
            )}
            {[
              branch?.address,
              branch?.city,
              branch?.state,
              branch?.country,
            ].filter(Boolean).length > 0 && (
              <div className="mt-7 flex items-start gap-2 text-xs leading-5 text-[--text-primary-inverse]/55">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[--text-primary-inverse]/80" />
                <span>
                  {[
                    branch?.address,
                    branch?.city,
                    branch?.state,
                    branch?.country,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </span>
              </div>
            )}
            <div className="mt-8 flex flex-wrap gap-3">
              <div className="flex items-center gap-2 rounded-full border border-[--bg-primary]/10 bg-[--bg-primary]/[0.05] px-3 py-2 text-[11px] text-[--text-primary-inverse]/60">
                <ShieldCheck className="h-3.5 w-3.5 text-[--text-primary-inverse]/80" />{" "}
                Secure booking
              </div>
              <div className="flex items-center gap-2 rounded-full border border-[--bg-primary]/10 bg-[--bg-primary]/[0.05] px-3 py-2 text-[11px] text-[--text-primary-inverse]/60">
                <CheckCircle2 className="h-3.5 w-3.5 text-[--text-primary-inverse]/80" />{" "}
                Real availability
              </div>
              <div className="flex items-center gap-2 rounded-full border border-[--bg-primary]/10 bg-[--bg-primary]/[0.05] px-3 py-2 text-[11px] text-[--text-primary-inverse]/60">
                <Heart className="h-3.5 w-3.5 text-[--text-primary-inverse]/80" />{" "}
                Best price
              </div>
            </div>
          </motion.div>

          {/* SEARCH CARD */}
          <motion.div
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="rounded-2xl border border-[--bg-primary]/10 bg-[--bg-primary]/[0.07] p-4 backdrop-blur-2xl sm:p-5"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[9px] font-extrabold uppercase tracking-[0.2em] text-[--text-muted]">
                  YOUR STAY
                </p>
                <h2 className="mt-1.5 text-xl font-extrabold tracking-tight text-[--text-primary]">
                  Find your room
                </h2>
              </div>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[--bg-accent] text-[--text-primary-inverse]">
                <BedDouble className="h-4 w-4" />
              </div>
            </div>

            {/* DATES */}
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <label className="rounded-xl border border-[--border-color] bg-[--bg-secondary] p-3 transition focus-within:border-[--bg-accent] focus-within:bg-[--bg-card]">
                <span className="flex items-center gap-1.5 text-[9px] font-extrabold uppercase tracking-[0.16em] text-[--text-muted]">
                  <CalendarDays className="h-3 w-3" /> Check-in
                </span>
                <input
                  type="date"
                  min={getToday()}
                  value={checkInDate}
                  onChange={(e) => handleCheckInChange(e.target.value)}
                  className="mt-2 w-full border-0 bg-transparent p-0 text-sm font-semibold text-[--text-primary] outline-none"
                />
                <span className="mt-1 block text-[10px] text-[--text-muted]">
                  {hotel.checkInTime || "12:00 PM"}
                </span>
              </label>

              <label className="rounded-xl border border-[--border-color] bg-[--bg-secondary] p-3 transition focus-within:border-[--bg-accent] focus-within:bg-[--bg-card]">
                <span className="flex items-center gap-1.5 text-[9px] font-extrabold uppercase tracking-[0.16em] text-[--text-muted]">
                  <CalendarDays className="h-3 w-3" /> Check-out
                </span>
                <input
                  type="date"
                  min={checkInDate || getToday()}
                  value={checkOutDate}
                  onChange={(e) => setCheckOutDate(e.target.value)}
                  className="mt-2 w-full border-0 bg-transparent p-0 text-sm font-semibold text-[--text-primary] outline-none"
                />
                <span className="mt-1 block text-[10px] text-[--text-muted]">
                  {hotel.checkOutTime || "11:00 AM"}
                </span>
              </label>
            </div>

            {/* GUESTS */}
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="relative rounded-xl border border-[--border-color] bg-[--bg-secondary] p-3">
                <span className="flex items-center gap-1.5 text-[9px] font-extrabold uppercase tracking-[0.16em] text-[--text-muted]">
                  <Users className="h-3 w-3" />
                  Adults
                </span>
                <select
                  value={adults}
                  onChange={(e) => {
                    const newValue = Number(e.target.value);
                    if (
                      selectedRoom?.capacity &&
                      newValue > selectedRoom.capacity
                    ) {
                      setRoomsError(
                        `Room capacity is ${selectedRoom.capacity} adults.`,
                      );
                      return;
                    }
                    setAdults(newValue);
                    setRoomsError("");
                  }}
                  className="mt-2 w-full appearance-none border-0 bg-transparent p-0 pr-5 text-sm font-semibold text-[--text-primary] outline-none"
                >
                  {[1, 2, 3, 4, 5, 6].map((value) => (
                    <option
                      key={value}
                      value={value}
                      disabled={
                        selectedRoom?.capacity
                          ? value > selectedRoom.capacity
                          : false
                      }
                    >
                      {value} Adult{value > 1 ? "s" : ""}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute bottom-3.5 right-3 h-4 w-4 text-[--text-muted]" />
                {selectedRoom?.capacity && (
                  <span className="mt-1 block text-[9px] text-[--text-muted]">
                    Max {selectedRoom.capacity} adults
                  </span>
                )}
              </label>

              <label className="relative rounded-xl border border-[--border-color] bg-[--bg-secondary] p-3">
                <span className="flex items-center gap-1.5 text-[9px] font-extrabold uppercase tracking-[0.16em] text-[--text-muted]">
                  <Users className="h-3 w-3" />
                  Children
                </span>
                <select
                  value={children}
                  onChange={(e) => setChildren(Number(e.target.value))}
                  className="mt-2 w-full appearance-none border-0 bg-transparent p-0 pr-5 text-sm font-semibold text-[--text-primary] outline-none"
                >
                  {[0, 1, 2, 3, 4].map((value) => (
                    <option key={value} value={value}>
                      {value} Child{value !== 1 ? "ren" : ""}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute bottom-3.5 right-3 h-4 w-4 text-[--text-muted]" />
              </label>
            </div>

            {roomsError && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-4 rounded-xl border border-red-100 bg-red-50 px-3.5 py-3 text-xs font-semibold leading-5 text-red-700"
              >
                {roomsError}
              </motion.div>
            )}

            <motion.button
              type="button"
              disabled={roomsLoading}
              onClick={handleSearchRooms}
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[--bg-accent] px-4 py-3.5 text-sm font-bold text-[--text-primary-inverse] transition hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {roomsLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Checking
                  availability...
                </>
              ) : (
                <>
                  Check availability <ArrowRight className="h-4 w-4" />
                </>
              )}
            </motion.button>

            {nights > 0 && (
              <div className="mt-4 flex items-center justify-between border-t border-[--border-color] pt-4 text-xs">
                <span className="text-[--text-muted]">
                  {nights} night{nights !== 1 ? "s" : ""}
                </span>
                <span className="font-semibold text-[--text-secondary]">
                  {totalGuests} guest{totalGuests !== 1 ? "s" : ""}
                </span>
              </div>
            )}
          </motion.div>
        </div>
      </section>

      {/* ROOMS */}
      <main className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
        <section id="rooms-section" className="scroll-mt-24">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-[--text-muted]">
                {searched ? "AVAILABLE ROOMS" : "CHOOSE YOUR STAY"}
              </p>
              <h2 className="mt-2 text-3xl font-extrabold tracking-[-0.045em] text-[--text-primary] sm:text-4xl">
                {searched ? "Pick your room." : "Ready when you are."}
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-[--text-secondary]">
                {searched
                  ? `${formatDate(checkInDate)} — ${formatDate(checkOutDate)} · ${nights} night${nights !== 1 ? "s" : ""}`
                  : "Select your dates and guest count to see available rooms."}
              </p>
            </div>
            {searched && rooms.length > 0 && (
              <div className="inline-flex w-fit items-center gap-2 rounded-full bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {rooms.filter((r) => getRoomStatus(r).isAvailable).length}{" "}
                available
              </div>
            )}
          </div>

          {!searched && (
            <div className="mt-8 rounded-2xl border border-dashed border-[--border-color] bg-[--bg-card] px-6 py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[--bg-secondary]">
                <BedDouble className="h-6 w-6 text-[--text-muted]" />
              </div>
              <h3 className="mt-5 text-xl font-bold tracking-tight text-[--text-primary]">
                Find an available room
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[--text-secondary]">
                Select your dates and guests above to check real-time
                availability.
              </p>
            </div>
          )}

          {searched && !roomsLoading && rooms.length === 0 && (
            <div className="mt-8 rounded-2xl border border-[--border-color] bg-[--bg-card] px-6 py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[--bg-secondary]">
                <CalendarDays className="h-6 w-6 text-[--text-muted]" />
              </div>
              <h3 className="mt-5 text-xl font-bold tracking-tight text-[--text-primary]">
                No rooms available
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[--text-secondary]">
                Try another date range or guest count.
              </p>
            </div>
          )}

          {rooms.length > 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3"
            >
              {rooms.map((room, index) => {
                const selected =
                  selectedRoom?.id === room.id ||
                  selectedRoom?._id === room._id;
                const status = getRoomStatus(room);
                const isAvailable = status.isAvailable;

                return (
                  <motion.div
                    key={room._id || room.id || index}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                    className={`group relative overflow-hidden rounded-2xl border bg-[--bg-card] p-5 text-left transition-all ${
                      !isAvailable
                        ? "cursor-not-allowed border-gray-200 bg-gray-50/50 opacity-70 grayscale-[0.4]"
                        : selected
                          ? "border-[--bg-accent] shadow-[0_20px_55px_rgba(0,0,0,0.12)] ring-1 ring-[--bg-accent]"
                          : "border-[--border-color] shadow-[0_6px_25px_rgba(0,0,0,0.035)] hover:-translate-y-1 hover:border-[--bg-accent]/30 hover:shadow-[0_18px_45px_rgba(0,0,0,0.08)]"
                    }`}
                  >
                    {/* Status Badge */}
                    <div
                      className={`absolute right-3 top-3 flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold ${status.bgColor} ${status.color} ${status.borderColor}`}
                    >
                      {status.icon}
                      {status.label}
                    </div>

                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-[--text-muted]">
                          ROOM
                        </p>
                        <p className="mt-1 text-3xl font-extrabold tracking-[-0.05em] text-[--text-primary]">
                          {room.roomNumber || "—"}
                        </p>
                      </div>
                      {isAvailable && (
                        <div
                          className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                            selected
                              ? "bg-[--bg-accent] text-[--text-primary-inverse]"
                              : "bg-[--bg-secondary] text-[--text-muted] group-hover:bg-[--bg-accent] group-hover:text-[--text-primary-inverse]"
                          }`}
                        />
                      )}
                    </div>
                    <div className="mt-7 flex items-center gap-2">
                      <BedDouble className="h-4 w-4 text-[--text-muted]" />
                      <p className="text-base font-bold text-[--text-primary]">
                        {room.roomType || "Standard Room"}
                      </p>
                    </div>
                    {room.description && (
                      <p className="mt-2 line-clamp-2 text-xs leading-5 text-[--text-secondary]">
                        {room.description}
                      </p>
                    )}
                    {room.amenities && room.amenities.length > 0 && (
                      <div className="mt-5 flex flex-wrap gap-1.5">
                        {room.amenities.slice(0, 4).map((amenity) => (
                          <span
                            key={amenity}
                            className="rounded-lg bg-[--bg-secondary] px-2 py-1.5 text-[10px] font-medium text-[--text-secondary]"
                          >
                            {amenity}
                          </span>
                        ))}
                        {room.amenities.length > 4 && (
                          <span className="rounded-lg bg-[--bg-secondary] px-2 py-1.5 text-[10px] font-medium text-[--text-muted]">
                            +{room.amenities.length - 4}
                          </span>
                        )}
                      </div>
                    )}
                    <div className="mt-6 flex items-end justify-between gap-4 border-t border-[--border-color] pt-4">
                      <div>
                        <span className="text-xl font-extrabold tracking-tight text-[--text-primary]">
                          {formatCurrency(room.rentPerNight)}
                        </span>
                        <span className="ml-1 text-[11px] text-[--text-muted]">
                          / night
                        </span>
                      </div>
                      {room.capacity && (
                        <span className="text-right text-[10px] text-[--text-muted]">
                          Up to{" "}
                          <span className="font-bold text-[--text-secondary]">
                            {room.capacity}
                          </span>{" "}
                          guests
                        </span>
                      )}
                    </div>
                    {room.floor && (
                      <div className="mt-3 flex items-center gap-1 text-[10px] text-[--text-muted]">
                        <Hotel className="h-3 w-3" /> Floor {room.floor}
                      </div>
                    )}

                    {isAvailable && (
                      <button
                        type="button"
                        onClick={() => handleSelectRoom(room)}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                        aria-label={`Select room ${room.roomNumber}`}
                      />
                    )}
                  </motion.div>
                );
              })}
            </motion.div>
          )}
        </section>

        {/* =================================================
            GUEST DETAILS
        ================================================= */}

        <AnimatePresence>
          {selectedRoom && (
            <motion.section
              id="guest-section"
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -30 }}
              className="mt-20 scroll-mt-24"
            >
              <div className="mb-7">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-[--text-muted]">
                  COMPLETE RESERVATION
                </p>
                <h2 className="mt-2 text-3xl font-extrabold tracking-[-0.045em] text-[--text-primary] sm:text-4xl">
                  Guest details.
                </h2>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-sm leading-6 text-[--text-secondary]">
                  <span>
                    {adults} adult{adults > 1 ? "s" : ""} · {adults} guest
                    detail{adults > 1 ? "s" : ""} required
                  </span>
                  {selectedRoom.capacity && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[--bg-secondary] px-2.5 py-0.5 text-xs text-[--text-muted]">
                      <Users className="h-3 w-3" /> Max {selectedRoom.capacity}{" "}
                      adults
                    </span>
                  )}
                </div>
                {adults > 1 && (
                  <div className="mt-2 text-xs font-medium text-emerald-600">
                    ✅ Showing {adults} guest forms (1 primary + {adults - 1}{" "}
                    additional)
                  </div>
                )}
              </div>

              <div className="grid items-start gap-5 lg:grid-cols-[1fr_360px]">
                {/* FORM */}
                <form
                  onSubmit={handleBooking}
                  className="rounded-2xl border border-[--border-color] bg-[--bg-card] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.035)] sm:p-7"
                >
                  <ApiErrorAlert error={actionError} />

                  {/* =============================================
                      PRIMARY GUEST
                  ============================================= */}

                  <div className="mb-6 flex items-center gap-2 border-b border-[--border-color] pb-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[--bg-accent] text-xs font-bold text-[--text-primary-inverse]">
                      1
                    </div>
                    <div>
                      <p className="text-sm font-bold text-[--text-primary]">
                        Primary Guest
                      </p>
                      <p className="text-[10px] text-[--text-muted]">
                        Main contact for this booking
                      </p>
                    </div>
                    <div className="ml-auto rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                      Primary
                    </div>
                  </div>

                  <div className="grid gap-5 sm:grid-cols-2">
                    <label className="sm:col-span-2">
                      <span className="mb-2 block text-xs font-bold text-[--text-secondary]">
                        Full name <span className="text-red-500">*</span>
                      </span>
                      <input
                        required
                        type="text"
                        value={customer.name}
                        maxLength={100}
                        placeholder="Enter guest full name"
                        onChange={(e) => updateCustomer("name", e.target.value)}
                        className={cn(
                          "w-full rounded-xl border bg-[--bg-secondary] px-3.5 py-3 text-sm outline-none transition placeholder:text-[--text-muted] focus:ring-4",
                          guestErrors["primary_name"]
                            ? "border-red-400 focus:border-red-400 focus:ring-red-100"
                            : "border-[--border-color] focus:border-[--bg-accent] focus:bg-[--bg-card] focus:ring-[--bg-accent]/[0.08]",
                        )}
                      />
                      {guestErrors["primary_name"] && (
                        <p className="mt-1 text-[10px] text-red-500">
                          {guestErrors["primary_name"]}
                        </p>
                      )}
                    </label>

                    <label>
                      <span className="mb-2 block text-xs font-bold text-[--text-secondary]">
                        Mobile number <span className="text-red-500">*</span>
                      </span>
                      <div className="relative">
                        <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[--text-muted]" />
                        <input
                          required
                          type="tel"
                          value={customer.mobile}
                          maxLength={20}
                          placeholder="+91 98765 43210"
                          onChange={(e) =>
                            updateCustomer("mobile", e.target.value)
                          }
                          className={cn(
                            "w-full rounded-xl border bg-[--bg-secondary] py-3 pl-10 pr-3.5 text-sm outline-none transition placeholder:text-[--text-muted] focus:ring-4",
                            guestErrors["primary_mobile"]
                              ? "border-red-400 focus:border-red-400 focus:ring-red-100"
                              : "border-[--border-color] focus:border-[--bg-accent] focus:bg-[--bg-card] focus:ring-[--bg-accent]/[0.08]",
                          )}
                        />
                      </div>
                      {guestErrors["primary_mobile"] && (
                        <p className="mt-1 text-[10px] text-red-500">
                          {guestErrors["primary_mobile"]}
                        </p>
                      )}
                    </label>

                    <label>
                      <span className="mb-2 block text-xs font-bold text-[--text-secondary]">
                        Email
                      </span>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[--text-muted]" />
                        <input
                          type="email"
                          value={customer.email}
                          maxLength={150}
                          placeholder="guest@email.com"
                          onChange={(e) =>
                            updateCustomer("email", e.target.value)
                          }
                          className="w-full rounded-xl border border-[--border-color] bg-[--bg-secondary] py-3 pl-10 pr-3.5 text-sm outline-none transition placeholder:text-[--text-muted] focus:border-[--bg-accent] focus:bg-[--bg-card] focus:ring-4 focus:ring-[--bg-accent]/[0.08]"
                        />
                      </div>
                    </label>

                    <label>
                      <span className="mb-2 block text-xs font-bold text-[--text-secondary]">
                        Gender
                      </span>
                      <select
                        value={customer.gender}
                        onChange={(e) =>
                          updateCustomer("gender", e.target.value)
                        }
                        className="w-full rounded-xl border border-[--border-color] bg-[--bg-secondary] px-3.5 py-3 text-sm outline-none focus:border-[--bg-accent] focus:bg-[--bg-card] focus:ring-4 focus:ring-[--bg-accent]/[0.08]"
                      >
                        <option value="MALE">Male</option>
                        <option value="FEMALE">Female</option>
                        <option value="OTHER">Other</option>
                      </select>
                    </label>

                    <label>
                      <span className="mb-2 block text-xs font-bold text-[--text-secondary]">
                        ID proof type
                      </span>
                      <select
                        value={customer.idProofType}
                        onChange={(e) =>
                          updateCustomer("idProofType", e.target.value)
                        }
                        className="w-full rounded-xl border border-[--border-color] bg-[--bg-secondary] px-3.5 py-3 text-sm outline-none focus:border-[--bg-accent] focus:bg-[--bg-card] focus:ring-4 focus:ring-[--bg-accent]/[0.08]"
                      >
                        <option value="AADHAR">Aadhaar</option>
                        <option value="NATIONAL_ID">National ID</option>
                        <option value="PAN">PAN</option>
                        <option value="PASSPORT">Passport</option>
                        <option value="DRIVING_LICENSE">Driving License</option>
                        <option value="VOTER_ID">Voter ID</option>
                        <option value="OTHER">Other</option>
                      </select>
                    </label>

                    <label className="sm:col-span-2">
                      <span className="mb-2 block text-xs font-bold text-[--text-secondary]">
                        ID proof number
                      </span>
                      <input
                        type="text"
                        value={customer.idProofNumber}
                        maxLength={100}
                        placeholder="Enter ID proof number"
                        onChange={(e) =>
                          updateCustomer("idProofNumber", e.target.value)
                        }
                        className="w-full rounded-xl border border-[--border-color] bg-[--bg-secondary] px-3.5 py-3 text-sm outline-none transition placeholder:text-[--text-muted] focus:border-[--bg-accent] focus:bg-[--bg-card] focus:ring-4 focus:ring-[--bg-accent]/[0.08]"
                      />
                    </label>

                    <label className="sm:col-span-2">
                      <span className="mb-2 block text-xs font-bold text-[--text-secondary]">
                        Address
                      </span>
                      <textarea
                        rows={3}
                        value={customer.address}
                        maxLength={500}
                        placeholder="Guest address"
                        onChange={(e) =>
                          updateCustomer("address", e.target.value)
                        }
                        className="w-full resize-none rounded-xl border border-[--border-color] bg-[--bg-secondary] px-3.5 py-3 text-sm outline-none transition placeholder:text-[--text-muted] focus:border-[--bg-accent] focus:bg-[--bg-card] focus:ring-4 focus:ring-[--bg-accent]/[0.08]"
                      />
                    </label>

                    {/* Primary Guest - State Dropdown (dynamic + GST code) */}
                    <div className="relative" ref={primaryStateDropdownRef}>
                      <span className="mb-2 block text-xs font-bold text-[--text-secondary]">
                        State
                      </span>
                      <div
                        onClick={() =>
                          setShowPrimaryStateDropdown((prev) => !prev)
                        }
                        className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-[--border-color] bg-[--bg-secondary] px-3.5 py-3 text-sm outline-none transition focus:border-[--bg-accent] focus:bg-[--bg-card] focus:ring-4 focus:ring-[--bg-accent]/[0.08]"
                      >
                        <span
                          className={
                            customer.state
                              ? "text-[--text-primary]"
                              : "text-[--text-muted]"
                          }
                        >
                          {customer.state || "Select State"}
                        </span>
                        <ChevronDown
                          className={`h-4 w-4 text-[--text-muted] transition-transform ${
                            showPrimaryStateDropdown ? "rotate-180" : ""
                          }`}
                        />
                      </div>

                      {showPrimaryStateDropdown && (
                        <div className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-xl border border-[--border-color] bg-[white] shadow-xl">
                          <div className="border-b border-[--border-color] p-2">
                            <input
                              type="text"
                              value={primaryStateInput}
                              onChange={(e) =>
                                setPrimaryStateInput(e.target.value)
                              }
                              onClick={(e) => e.stopPropagation()}
                              className="w-full rounded-lg border border-[--border-color] px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-[--bg-accent]"
                              placeholder="Search state..."
                            />
                          </div>
                          <div className="max-h-48 overflow-y-auto">
                            {filteredPrimaryStates.length === 0 ? (
                              <p className="py-4 text-center text-sm text-[--text-muted]">
                                No states found
                              </p>
                            ) : (
                              filteredPrimaryStates.map((s) => (
                                <button
                                  key={s.isoCode}
                                  type="button"
                                  onClick={() => {
                                    updateCustomer("state", s.name);
                                    setPrimaryStateInput("");
                                    setShowPrimaryStateDropdown(false);
                                  }}
                                  className={`w-full border-b border-[--border-color] px-4 py-2.5 text-left text-sm last:border-0 transition-colors hover:bg-[--bg-accent]/5 ${
                                    customer.state === s.name
                                      ? "bg-[--bg-accent]/10 font-medium text-[--bg-accent]"
                                      : "text-[--text-primary]"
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

                    {/* Primary Guest - State Code (auto-filled, read-only) */}
                    <div>
                      <span className="mb-2 block text-xs font-bold text-[--text-secondary]">
                        State Code
                      </span>
                      <input
                        type="text"
                        value={customer.stateCode}
                        readOnly
                        className="w-full cursor-not-allowed rounded-xl border border-[--border-color] bg-gray-50 px-3.5 py-3 text-sm text-[--text-primary]"
                        placeholder="Auto from state"
                      />
                      <p className="mt-1 text-[10px] text-[--text-muted]">
                        Automatically set when you select a state
                      </p>
                    </div>

                    <label className="sm:col-span-2">
                      <span className="mb-2 block text-xs font-bold text-[--text-secondary]">
                        Special request
                      </span>
                      <textarea
                        rows={3}
                        value={customer.remarks}
                        maxLength={1000}
                        placeholder="Any special request for the hotel?"
                        onChange={(e) =>
                          updateCustomer("remarks", e.target.value)
                        }
                        className="w-full resize-none rounded-xl border border-[--border-color] bg-[--bg-secondary] px-3.5 py-3 text-sm outline-none transition placeholder:text-[--text-muted] focus:border-[--bg-accent] focus:bg-[--bg-card] focus:ring-4 focus:ring-[--bg-accent]/[0.08]"
                      />
                    </label>
                  </div>

                  {/* =============================================
                      ADDITIONAL GUESTS
                  ============================================= */}

                  {additionalGuests.length > 0 ? (
                    additionalGuests.map((guest, index) => {
                      const guestNumber = index + 2;
                      const nameErrorKey = `guest_${guestNumber}_name`;
                      const mobileErrorKey = `guest_${guestNumber}_mobile`;

                      return (
                        <div
                          key={`guest-${index}-${guestNumber}`}
                          className="mt-8 border-t border-[--border-color] pt-6"
                        >
                          <div className="mb-4 flex items-center gap-2">
                            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[--bg-secondary] text-xs font-bold text-[--text-secondary]">
                              {guestNumber}
                            </div>
                            <div>
                              <p className="text-sm font-bold text-[--text-primary]">
                                Guest {guestNumber}
                              </p>
                              <p className="text-[10px] text-[--text-muted]">
                                Additional adult guest
                              </p>
                            </div>
                            <div className="ml-auto rounded-full bg-[--bg-secondary] px-2 py-0.5 text-[10px] font-medium text-[--text-muted]">
                              Adult {guestNumber}
                            </div>
                          </div>

                          <div className="grid gap-5 sm:grid-cols-2">
                            <label className="sm:col-span-2">
                              <span className="mb-2 block text-xs font-bold text-[--text-secondary]">
                                Full name{" "}
                                <span className="text-red-500">*</span>
                              </span>
                              <input
                                required
                                type="text"
                                value={guest.name}
                                maxLength={100}
                                placeholder="Enter guest full name"
                                onChange={(e) =>
                                  updateAdditionalGuest(
                                    index,
                                    "name",
                                    e.target.value,
                                  )
                                }
                                className={cn(
                                  "w-full rounded-xl border bg-[--bg-secondary] px-3.5 py-3 text-sm outline-none transition placeholder:text-[--text-muted] focus:ring-4",
                                  guestErrors[nameErrorKey]
                                    ? "border-red-400 focus:border-red-400 focus:ring-red-100"
                                    : "border-[--border-color] focus:border-[--bg-accent] focus:bg-[--bg-card] focus:ring-[--bg-accent]/[0.08]",
                                )}
                              />
                              {guestErrors[nameErrorKey] && (
                                <p className="mt-1 text-[10px] text-red-500">
                                  {guestErrors[nameErrorKey]}
                                </p>
                              )}
                            </label>

                            <label>
                              <span className="mb-2 block text-xs font-bold text-[--text-secondary]">
                                Mobile number{" "}
                                <span className="text-red-500">*</span>
                              </span>
                              <div className="relative">
                                <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[--text-muted]" />
                                <input
                                  required
                                  type="tel"
                                  value={guest.mobile}
                                  maxLength={20}
                                  placeholder="+91 98765 43210"
                                  onChange={(e) =>
                                    updateAdditionalGuest(
                                      index,
                                      "mobile",
                                      e.target.value,
                                    )
                                  }
                                  className={cn(
                                    "w-full rounded-xl border bg-[--bg-secondary] py-3 pl-10 pr-3.5 text-sm outline-none transition placeholder:text-[--text-muted] focus:ring-4",
                                    guestErrors[mobileErrorKey]
                                      ? "border-red-400 focus:border-red-400 focus:ring-red-100"
                                      : "border-[--border-color] focus:border-[--bg-accent] focus:bg-[--bg-card] focus:ring-[--bg-accent]/[0.08]",
                                  )}
                                />
                              </div>
                              {guestErrors[mobileErrorKey] && (
                                <p className="mt-1 text-[10px] text-red-500">
                                  {guestErrors[mobileErrorKey]}
                                </p>
                              )}
                            </label>

                            <label>
                              <span className="mb-2 block text-xs font-bold text-[--text-secondary]">
                                Email
                              </span>
                              <div className="relative">
                                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[--text-muted]" />
                                <input
                                  type="email"
                                  value={guest.email}
                                  maxLength={150}
                                  placeholder="guest@email.com"
                                  onChange={(e) =>
                                    updateAdditionalGuest(
                                      index,
                                      "email",
                                      e.target.value,
                                    )
                                  }
                                  className="w-full rounded-xl border border-[--border-color] bg-[--bg-secondary] py-3 pl-10 pr-3.5 text-sm outline-none transition placeholder:text-[--text-muted] focus:border-[--bg-accent] focus:bg-[--bg-card] focus:ring-4 focus:ring-[--bg-accent]/[0.08]"
                                />
                              </div>
                            </label>

                            <label>
                              <span className="mb-2 block text-xs font-bold text-[--text-secondary]">
                                Gender
                              </span>
                              <select
                                value={guest.gender}
                                onChange={(e) =>
                                  updateAdditionalGuest(
                                    index,
                                    "gender",
                                    e.target.value,
                                  )
                                }
                                className="w-full rounded-xl border border-[--border-color] bg-[--bg-secondary] px-3.5 py-3 text-sm outline-none focus:border-[--bg-accent] focus:bg-[--bg-card] focus:ring-4 focus:ring-[--bg-accent]/[0.08]"
                              >
                                <option value="MALE">Male</option>
                                <option value="FEMALE">Female</option>
                                <option value="OTHER">Other</option>
                              </select>
                            </label>

                            <label>
                              <span className="mb-2 block text-xs font-bold text-[--text-secondary]">
                                ID proof type
                              </span>
                              <select
                                value={guest.idProofType}
                                onChange={(e) =>
                                  updateAdditionalGuest(
                                    index,
                                    "idProofType",
                                    e.target.value,
                                  )
                                }
                                className="w-full rounded-xl border border-[--border-color] bg-[--bg-secondary] px-3.5 py-3 text-sm outline-none focus:border-[--bg-accent] focus:bg-[--bg-card] focus:ring-4 focus:ring-[--bg-accent]/[0.08]"
                              >
                                <option value="AADHAR">Aadhaar</option>
                                <option value="NATIONAL_ID">National ID</option>
                                <option value="PAN">PAN</option>
                                <option value="PASSPORT">Passport</option>
                                <option value="DRIVING_LICENSE">
                                  Driving License
                                </option>
                                <option value="VOTER_ID">Voter ID</option>
                                <option value="OTHER">Other</option>
                              </select>
                            </label>

                            <label className="sm:col-span-2">
                              <span className="mb-2 block text-xs font-bold text-[--text-secondary]">
                                ID proof number
                              </span>
                              <input
                                type="text"
                                value={guest.idProofNumber}
                                maxLength={100}
                                placeholder="Enter ID proof number"
                                onChange={(e) =>
                                  updateAdditionalGuest(
                                    index,
                                    "idProofNumber",
                                    e.target.value,
                                  )
                                }
                                className="w-full rounded-xl border border-[--border-color] bg-[--bg-secondary] px-3.5 py-3 text-sm outline-none transition placeholder:text-[--text-muted] focus:border-[--bg-accent] focus:bg-[--bg-card] focus:ring-4 focus:ring-[--bg-accent]/[0.08]"
                              />
                            </label>

                            <label className="sm:col-span-2">
                              <span className="mb-2 block text-xs font-bold text-[--text-secondary]">
                                Address
                              </span>
                              <textarea
                                rows={3}
                                value={guest.address}
                                maxLength={500}
                                placeholder="Guest address"
                                onChange={(e) =>
                                  updateAdditionalGuest(
                                    index,
                                    "address",
                                    e.target.value,
                                  )
                                }
                                className="w-full resize-none rounded-xl border border-[--border-color] bg-[--bg-secondary] px-3.5 py-3 text-sm outline-none transition placeholder:text-[--text-muted] focus:border-[--bg-accent] focus:bg-[--bg-card] focus:ring-4 focus:ring-[--bg-accent]/[0.08]"
                              />
                            </label>

                            {/* Additional Guest - State Dropdown */}
                            <div className="relative">
                              <span className="mb-2 block text-xs font-bold text-[--text-secondary]">
                                State
                              </span>
                              <div
                                onClick={() => {
                                  setShowGuestStateDropdown((prev) =>
                                    activeGuestIndex === index ? !prev : true,
                                  );
                                  setActiveGuestIndex(index);
                                  setGuestStateInput("");
                                }}
                                className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-[--border-color] bg-[--bg-secondary] px-3.5 py-3 text-sm outline-none transition"
                              >
                                <span
                                  className={
                                    guest.state
                                      ? "text-[--text-primary]"
                                      : "text-[--text-muted]"
                                  }
                                >
                                  {guest.state || "Select State"}
                                </span>
                                <ChevronDown
                                  className={`h-4 w-4 text-[--text-muted] transition-transform ${
                                    showGuestStateDropdown &&
                                    activeGuestIndex === index
                                      ? "rotate-180"
                                      : ""
                                  }`}
                                />
                              </div>

                              {showGuestStateDropdown &&
                                activeGuestIndex === index && (
                                  <div className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-xl border border-[--border-color] bg-[--bg-card] shadow-xl">
                                    <div className="sticky top-0 border-b border-[--border-color] bg-[--bg-card] p-2">
                                      <input
                                        type="text"
                                        value={guestStateInput}
                                        onChange={(e) =>
                                          setGuestStateInput(e.target.value)
                                        }
                                        onClick={(e) => e.stopPropagation()}
                                        className="w-full rounded-lg border border-[--border-color] px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-[--bg-accent]"
                                        placeholder="Search state..."
                                      />
                                    </div>
                                    <div className="max-h-48 overflow-y-auto">
                                      {filteredGuestStates.length === 0 ? (
                                        <p className="py-4 text-center text-sm text-[--text-muted]">
                                          No states found
                                        </p>
                                      ) : (
                                        filteredGuestStates.map((s) => (
                                          <button
                                            key={s.isoCode}
                                            type="button"
                                            onClick={() => {
                                              updateAdditionalGuest(
                                                index,
                                                "state",
                                                s.name,
                                              );
                                              setGuestStateInput("");
                                              setShowGuestStateDropdown(false);
                                              setActiveGuestIndex(-1);
                                            }}
                                            className={`w-full border-b border-[--border-color] px-4 py-2.5 text-left text-sm last:border-0 transition-colors hover:bg-[--bg-accent]/5 ${
                                              guest.state === s.name
                                                ? "bg-[--bg-accent]/10 font-medium text-[--bg-accent]"
                                                : "text-[--text-primary]"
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

                            {/* Additional Guest - State Code (auto-filled) */}
                            <div>
                              <span className="mb-2 block text-xs font-bold text-[--text-secondary]">
                                State Code
                              </span>
                              <input
                                type="text"
                                value={guest.stateCode}
                                readOnly
                                className="w-full cursor-not-allowed rounded-xl border border-[--border-color] bg-gray-50 px-3.5 py-3 text-sm text-[--text-primary]"
                                placeholder="Auto from state"
                              />
                              <p className="mt-1 text-[10px] text-[--text-muted]">
                                Automatically set when you select a state
                              </p>
                            </div>

                            <label className="sm:col-span-2">
                              <span className="mb-2 block text-xs font-bold text-[--text-secondary]">
                                Special request
                              </span>
                              <textarea
                                rows={3}
                                value={guest.remarks}
                                maxLength={1000}
                                placeholder="Any special request for the hotel?"
                                onChange={(e) =>
                                  updateAdditionalGuest(
                                    index,
                                    "remarks",
                                    e.target.value,
                                  )
                                }
                                className="w-full resize-none rounded-xl border border-[--border-color] bg-[--bg-secondary] px-3.5 py-3 text-sm outline-none transition placeholder:text-[--text-muted] focus:border-[--bg-accent] focus:bg-[--bg-card] focus:ring-4 focus:ring-[--bg-accent]/[0.08]"
                              />
                            </label>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="mt-4 text-center text-sm text-[--text-muted]">
                      {adults === 1 ? (
                        <span>
                          Single guest booking. No additional guests required.
                        </span>
                      ) : (
                        <span className="text-amber-600">
                          ⚠️ Loading additional guest forms...
                        </span>
                      )}
                    </div>
                  )}

                  {/* BOOKING ERROR */}
                  {bookingError && (
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="mt-6 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-xs font-semibold leading-5 text-red-700"
                    >
                      {bookingError}
                    </motion.div>
                  )}

                  {/* SUBMIT */}
                  <motion.button
                    type="submit"
                    disabled={
                      bookingLoading || isActionPending("handleBooking")
                    }
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[--bg-accent] px-5 py-4 text-sm font-bold text-[--text-primary-inverse] transition hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {bookingLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Creating
                        booking...
                      </>
                    ) : (
                      <>
                        Confirm booking <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </motion.button>

                  <div className="mt-4 flex items-center justify-center gap-2 text-center text-[10px] leading-4 text-[--text-muted]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Your reservation is created securely through the hotel
                    booking system.
                  </div>
                </form>

                {/* SUMMARY */}
                <aside className="lg:sticky lg:top-24">
                  <div className="overflow-hidden rounded-2xl border border-[--border-color] bg-[--bg-card] shadow-[0_10px_35px_rgba(0,0,0,0.045)]">
                    <div className="bg-[--bg-accent] p-5 text-[--text-primary-inverse]">
                      <p className="text-[9px] font-extrabold uppercase tracking-[0.2em] opacity-40">
                        BOOKING SUMMARY
                      </p>
                      <div className="mt-4 flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl bg-[--bg-primary]/10">
                          {hotel.logo ? (
                            <img
                              src={hotel.logo}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Building2 className="h-5 w-5 opacity-70" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold">
                            {hotel.hotelName}
                          </p>
                          <p className="mt-0.5 truncate text-xs opacity-45">
                            {branch?.branchName || "Hotel branch"}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="p-5">
                      <div className="flex items-center gap-3 rounded-xl bg-[--bg-secondary] p-3.5">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[--bg-card] shadow-sm">
                          <BedDouble className="h-4 w-4 text-[--text-secondary]" />
                        </div>
                        <div>
                          <p className="text-[9px] font-bold uppercase tracking-wider text-[--text-muted]">
                            SELECTED ROOM
                          </p>
                          <p className="mt-1 text-sm font-bold text-[--text-primary]">
                            Room {selectedRoom.roomNumber || "—"}
                          </p>
                          <p className="text-xs text-[--text-secondary]">
                            {selectedRoom.roomType || "Room"}
                          </p>
                        </div>
                      </div>

                      <div className="mt-5 space-y-3">
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex items-center gap-2">
                            <CalendarDays className="h-4 w-4 text-[--text-muted]" />
                            <span className="text-xs text-[--text-secondary]">
                              Check-in
                            </span>
                          </div>
                          <span className="text-xs font-bold text-[--text-primary]">
                            {formatDate(checkInDate)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex items-center gap-2">
                            <CalendarDays className="h-4 w-4 text-[--text-muted]" />
                            <span className="text-xs text-[--text-secondary]">
                              Check-out
                            </span>
                          </div>
                          <span className="text-xs font-bold text-[--text-primary]">
                            {formatDate(checkOutDate)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex items-center gap-2">
                            <Users className="h-4 w-4 text-[--text-muted]" />
                            <span className="text-xs text-[--text-secondary]">
                              Guests
                            </span>
                          </div>
                          <span className="text-xs font-bold text-[--text-primary]">
                            {adults} Adult{adults > 1 ? "s" : ""}
                            {children > 0
                              ? ` · ${children} Child${children !== 1 ? "ren" : ""}`
                              : ""}
                          </span>
                        </div>
                        {adults > 1 && (
                          <div className="flex items-center justify-between gap-4">
                            <div className="flex items-center gap-2">
                              <User className="h-4 w-4 text-[--text-muted]" />
                              <span className="text-xs text-[--text-secondary]">
                                Guest forms
                              </span>
                            </div>
                            <span className="text-xs font-bold text-[--text-primary]">
                              {adults} ({adults - 1} additional)
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="my-5 border-t border-[--border-color]" />

                      <div className="flex items-end justify-between gap-4">
                        <div>
                          <p className="text-xs text-[--text-muted]">
                            {formatCurrency(selectedRoom.rentPerNight)} ×{" "}
                            {nights} night{nights !== 1 ? "s" : ""}
                          </p>
                          <p className="mt-1 text-sm font-bold text-[--text-primary]">
                            Total
                          </p>
                        </div>
                        <p className="text-2xl font-extrabold tracking-[-0.04em] text-[--text-primary]">
                          {formatCurrency(totalAmount)}
                        </p>
                      </div>

                      <div className="mt-5 rounded-xl bg-emerald-50 p-3 text-[10px] leading-5 text-emerald-700">
                        <div className="flex gap-2">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>
                            Room availability is verified again when you confirm
                            the booking.
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </aside>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      {/* FOOTER */}
      <footer className="border-t border-[--border-color] bg-[--bg-card]">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-7 text-xs text-[--text-muted] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[--text-secondary]">
              {hotel.hotelName}
            </span>
            {branch?.branchName && (
              <>
                <span>·</span>
                <span>{branch.branchName}</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-3.5 w-3.5" /> Secure direct booking
          </div>
        </div>
      </footer>
    </div>
  );
}

/* =========================================================
   HELPER
========================================================= */

function cn(...classes: (string | boolean | undefined | null)[]) {
  return classes.filter(Boolean).join(" ");
}
