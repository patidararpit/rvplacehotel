import { ApiErrorAlert } from "@/components/ApiErrorAlert";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useLatestCallback } from "@/hooks/useLatestCallback";
import { useSafeTimeout } from "@/hooks/useSafeTimeout";
import {
  getApiErrorMessage,
  getApiFieldErrors,
  logClientError,
  normalizeApiError,
} from "@/lib/api-error";
import { asArray } from "@/lib/data";
import {
  create_amenity,
  create_room_type,
  create_update_room,
  delete_amenity,
  delete_room,
  delete_room_type,
  get_amenities,
  get_room_types,
  room_list,
  server_post_json,
} from "@/services/Serviceconnection";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  AlertCircle,
  AlertTriangle,
  Bed,
  Car,
  Check,
  Clock,
  Coffee,
  Dumbbell,
  Edit,
  Eye,
  Home,
  Lock,
  LucideIcon,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Tv,
  Users,
  Wifi,
  Wind,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

export const Route = createFileRoute("/app/rooms/")({
  component: RouteComponent,
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    roomId?: string;
  } => {
    return {
      roomId: typeof search.roomId === "string" ? search.roomId : undefined,
    };
  },
});

// ─── Types ──────────────────────────────────────────────────────────────────
interface Room {
  _id?: string;
  room_id: string;
  roomNumber: string;
  roomType: string;
  floor: number;
  capacity: number;
  rentPerNight: number;
  hourlyRate?: number | null;
  status: "AVAILABLE" | "OCCUPIED" | "MAINTENANCE";
  availabilityStatus?:
    | "AVAILABLE"
    | "BOOKED"
    | "CHECKED_IN"
    | "OCCUPIED"
    | "MAINTENANCE"
    | string;
  amenities: string[];
  description?: string;
  notes?: string;
  hotelId?: string;
  branchId?: string;
  createdAt?: string;
  updatedAt?: string;
  bookingId?: string | null;
  bookingNumber?: string | null;
  bookingStatus?: "BOOKED" | "CHECKED_IN" | string | null;
  customerId?: string | null;
  canDelete?: boolean;
  deleteReason?: string | null;
}

interface RoomFormData {
  roomNumber: string;
  roomType: string;
  floor: string | number;
  capacity: string | number;
  rentPerNight: string | number;
  hourlyRate: string | number;
  status: "AVAILABLE" | "OCCUPIED" | "MAINTENANCE";
  amenities: string[];
  description: string;
  notes: string;
}

interface ToastState {
  show: boolean;
  message: string;
  type: "success" | "error" | "warning";
}

interface ApiResponse {
  data?: {
    success?: boolean;
    data?: {
      rooms?: Room[];
      count?: number;
      room?: Room;
    };
    message?: string;
  };
}

interface AmenityOption {
  id: string;
  label: string;
  icon: LucideIcon;
}

// ─── Constants ──────────────────────────────────────────────────────────────
const DEFAULT_ROOM_TYPES = ["Deluxe", "Executive", "Standard", "Presidential"];
const DEFAULT_AMENITIES = ["wifi", "ac", "tv", "coffee"];

// 3 minutes TTL for sessionStorage
const SESSION_TTL_MS = 3 * 60 * 1000;

const amenitiesOptions: AmenityOption[] = [
  { id: "wifi", label: "Wi-Fi", icon: Wifi },
  { id: "ac", label: "AC", icon: Wind },
  { id: "tv", label: "TV", icon: Tv },
  { id: "coffee", label: "Coffee Machine", icon: Coffee },
  { id: "parking", label: "Parking", icon: Car },
  { id: "gym", label: "Gym Access", icon: Dumbbell },
  { id: "spa", label: "Spa", icon: Sparkles },
];

const roomStatuses: Room["status"][] = ["AVAILABLE", "OCCUPIED", "MAINTENANCE"];

// ─── Session Storage Helpers (3-min TTL) ──────────────────────────────────
interface SessionPayload {
  rooms: Room[];
  roomTypes: string[];
  amenities: string[];
  savedAt: number;
}

function getSessionKey(branchId: string): string {
  return `rooms-session-${branchId}`;
}

/**
 * sessionStorage se rooms read karo.
 * Agar missing / expired / invalid → null return karo
 * Aur expired entries auto-clear karo.
 */
function readSessionCache(branchId: string): SessionPayload | null {
  if (typeof window === "undefined" || !branchId) return null;
  try {
    const key = getSessionKey(branchId);
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as SessionPayload;
    if (!parsed || typeof parsed.savedAt !== "number") {
      sessionStorage.removeItem(key);
      return null;
    }

    // TTL check — 3 min se purana data clear karo
    if (Date.now() - parsed.savedAt > SESSION_TTL_MS) {
      sessionStorage.removeItem(key);
      return null;
    }

    // Sanity check
    if (!Array.isArray(parsed.rooms)) {
      sessionStorage.removeItem(key);
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

/**
 * sessionStorage me rooms write karo.
 * Aur 3 min baad auto-remove karne ka timer lagao.
 */
function writeSessionCache(
  branchId: string,
  payload: Omit<SessionPayload, "savedAt">,
) {
  if (typeof window === "undefined" || !branchId) return;
  try {
    const key = getSessionKey(branchId);
    const fullPayload: SessionPayload = {
      ...payload,
      savedAt: Date.now(),
    };
    sessionStorage.setItem(key, JSON.stringify(fullPayload));

    // Auto-removal timer (agar pehle se scheduled nahi hai)
    const timerKey = `${key}-timer`;
    if (!(window as any)[timerKey]) {
      (window as any)[timerKey] = window.setTimeout(() => {
        try {
          sessionStorage.removeItem(key);
        } catch {
          /* ignore */
        }
        (window as any)[timerKey] = null;
      }, SESSION_TTL_MS);
    }
  } catch {
    /* ignore quota errors */
  }
}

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
  if (role === "HOTEL_HEAD" || role === "HOTEL_ADMIN") return true;
  return permissions.includes(permission);
}

// ─── Pure helpers ─────────────────────────────────────────────────────────
function computeDisplayStatus(room: Room | null | undefined): string {
  if (!room) return "AVAILABLE";
  if (room.status === "MAINTENANCE") return "MAINTENANCE";
  if (
    room.availabilityStatus === "BOOKED" ||
    room.availabilityStatus === "CHECKED_IN"
  ) {
    return room.availabilityStatus;
  }

  return room.status || "AVAILABLE";
}

function computeStatusColor(status: string): string {
  switch (status) {
    case "AVAILABLE":
      return "bg-green-500/10 text-green-600";
    case "BOOKED":
      return "bg-blue-500/10 text-blue-600";
    case "CHECKED_IN":
      return "bg-primary/10 text-primary";
    case "OCCUPIED":
      return "bg-primary/10 text-primary";
    case "MAINTENANCE":
      return "bg-yellow-500/10 text-yellow-600";
    default:
      return "bg-muted text-muted-foreground";
  }
}

function computeStatusIcon(status: string): LucideIcon {
  switch (status) {
    case "AVAILABLE":
      return Check;
    case "BOOKED":
      return Clock;
    case "CHECKED_IN":
      return Users;
    case "OCCUPIED":
      return Users;
    case "MAINTENANCE":
      return AlertCircle;
    default:
      return AlertCircle;
  }
}

function roomHasActiveBooking(room: Room | null | undefined): boolean {
  if (!room) return false;
  if (room.status === "MAINTENANCE" && room.bookingStatus !== "CHECKED_IN") return false;
  if (room.bookingStatus === "BOOKED" || room.bookingStatus === "CHECKED_IN") {
    return true;
  }
  if (room.status === "OCCUPIED" && room.bookingId) return true;
  return false;
}

// ─── Restricted Section Component ─────────────────────────────────────────
function RestrictedSection({
  permission,
  children,
}: {
  permission: string;
  children: React.ReactNode;
}) {
  const role = getUserRole();
  if (role === "HOTEL_HEAD" || role === "HOTEL_ADMIN") return <>{children}</>;
  if (!hasPermission(permission)) {
    return (
      <div className="rounded-xl border bg-card p-6 shadow-sm">
        <div className="flex flex-col items-center justify-center gap-2 text-center py-6">
          <Lock className="h-8 w-8 text-muted-foreground/40" />
          <div>
            <p className="text-sm font-medium text-muted-foreground">
              Access Restricted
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

// ─── Main Component ──────────────────────────────────────────────────────────
function RouteComponent() {
  const scheduleTimeout = useSafeTimeout();
  const navigate = useNavigate();
  const { roomId: roomIdFromUrl } = Route.useSearch();

  // ─── Synchronous session read (before first paint) ─────────────────────
  // Isse "No rooms" flash khatam ho jayega — agar session me data hai
  // to pehli render pe hi dikhega.
  const initialBranchId =
    typeof window !== "undefined"
      ? localStorage.getItem("branch-id") || ""
      : "";
  const initialSession = readSessionCache(initialBranchId);

  // ─── State ─────────────────────────────────────────────────────────────
  const [loading, setLoading] = useState<boolean>(!initialSession);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [rooms, setRooms] = useState<Room[]>(initialSession?.rooms ?? []);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState<boolean>(false);
  const [modalMode, setModalMode] = useState<"edit" | "view">("view");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [formData, setFormData] = useState<RoomFormData>({
    roomNumber: "",
    roomType: "Standard",
    floor: "",
    capacity: "",
    rentPerNight: "",
    hourlyRate: "",
    status: "AVAILABLE",
    amenities: [],
    description: "",
    notes: "",
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<ToastState>({
    show: false,
    message: "",
    type: "success",
  });
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Dynamic Room Types & Amenities — session se seed karo
  const [roomTypesList, setRoomTypesList] = useState<string[]>(
    initialSession?.roomTypes ?? DEFAULT_ROOM_TYPES,
  );
  const [amenitiesList, setAmenitiesList] = useState<string[]>(
    initialSession?.amenities ?? DEFAULT_AMENITIES,
  );
  const [newRoomType, setNewRoomType] = useState("");
  const [isAddingRoomType, setIsAddingRoomType] = useState(false);
  const [isManagingTypes, setIsManagingTypes] = useState(false);
  const [newAmenity, setNewAmenity] = useState("");
  const [isAddingAmenity, setIsAddingAmenity] = useState(false);
  const [isManagingAmenities, setIsManagingAmenities] = useState(false);
  const [typeError, setTypeError] = useState<string>("");
  const [amenityError, setAmenityError] = useState<string>("");

  // ─── Permissions (memoized once per mount) ─────────────────────────────
  const canViewRooms = useMemo(() => hasPermission("view_rooms"), []);
  const canCreateRooms = useMemo(() => hasPermission("create_rooms"), []);
  const canEditRooms = useMemo(() => hasPermission("edit_rooms"), []);
  const canDeleteRooms = useMemo(() => hasPermission("delete_rooms"), []);

  const {
    actionError,
    clearActionError,
    reportActionError,
    runAction,
    isActionPending,
  } = useAsyncAction();

  // ─── Toast helper ──────────────────────────────────────────────────────
  const showToast = useCallback(
    (message: string, type: "success" | "error" | "warning" = "success") => {
      setToast({ show: true, message, type });
      scheduleTimeout(
        () => {
          setToast((prev) =>
            prev.message === message
              ? { show: false, message: "", type: "success" }
              : prev,
          );
        },
        4000,
        "toast",
      );
    },
    [scheduleTimeout],
  );

  // ─── View modal ────────────────────────────────────────────────────────
  const openViewModal = useLatestCallback((room: Room) => {
    if (!canViewRooms) {
      showToast("You do not have permission to view rooms", "error");
      return;
    }
    setModalMode("view");
    setSelectedRoom(room);
    clearActionError();
    setIsModalOpen(true);
  });

  // ─── Initialize Defaults in DB ─────────────────────────────────────────
  const initializeDefaults = useCallback(async () => {
    if (!canCreateRooms) return;
    const branchId = localStorage.getItem("branch-id");
    if (!branchId) return;

    return runAction("initializeDefaults", async () => {
      const initializedKey = `defaults-initialized-${branchId}`;
      if (localStorage.getItem(initializedKey) === "true") return;
      try {
        for (const [endpoint, entries, field] of [
          [create_room_type, DEFAULT_ROOM_TYPES, "roomType"],
          [create_amenity, DEFAULT_AMENITIES, "amenity"],
        ] as const) {
          for (const entry of entries) {
            try {
              await server_post_json(endpoint, { [field]: entry });
            } catch (error) {
              const normalized = normalizeApiError(error);
              if (
                normalized.kind === "validation" &&
                /already exists|duplicate/i.test(normalized.message)
              )
                continue;
              throw error;
            }
          }
        }
        localStorage.setItem(initializedKey, "true");
      } catch (error) {
        logClientError("Initialize defaults failed", error);
      }
    });
  }, [canCreateRooms, runAction]);

  // ─── Fetch Rooms ───────────────────────────────────────────────────────
  const fetchRooms = useCallback(
    async (isRefresh: boolean = false, retryCount = 0) => {
      if (!canViewRooms) {
        setLoading(false);
        return;
      }

      const branchId = localStorage.getItem("branch-id");
      console.log("[FETCH] attempt:", retryCount, "branchId:", branchId);

      // ✅ FIX: Agar branch-id abhi tak set nahi hua, to wait karo
      if (!branchId) {
        if (retryCount < 20) {
          setTimeout(() => fetchRooms(isRefresh, retryCount + 1), 300);
          return;
        }
        console.warn("[FETCH] branch-id never appeared after 6s");
        setLoading(false);
        return;
      }

      // ✅ FIX: Session cache re-read karo (another tab ne likha ho sakta hai)
      const sessionData = readSessionCache(branchId);

      // Agar already data hai (state ya session me), skeleton mat dikhao
      const hasExistingData = rooms.length > 0 || !!sessionData;

      // Session me fresh data hai but state empty — apply karo
      if (sessionData && sessionData.rooms.length > 0 && rooms.length === 0) {
        setRooms(sessionData.rooms);
        if (sessionData.roomTypes?.length)
          setRoomTypesList(sessionData.roomTypes);
        if (sessionData.amenities?.length)
          setAmenitiesList(sessionData.amenities);
      }

      if (isRefresh) {
        setRefreshing(true);
      } else if (!hasExistingData) {
        setLoading(true);
      }

      try {
        const payload: Record<string, unknown> = { branch_id: branchId };
        console.log("[FETCH] payload:", payload);

        // ✅ FIX: Sequential API calls — parallel me race condition thi
        // ─── Rooms ──────────────────────────────────────────────────────
        let roomsResult:
          | { status: "fulfilled"; value: any }
          | { status: "rejected"; reason: any };
        try {
          const r = await server_post_json(room_list, payload);
          roomsResult = { status: "fulfilled", value: r };
        } catch (e) {
          roomsResult = { status: "rejected", reason: e };
        }

        // ─── Room Types ─────────────────────────────────────────────────
        let typesResult:
          | { status: "fulfilled"; value: any }
          | { status: "rejected"; reason: any };
        try {
          const r = await server_post_json(get_room_types, payload);
          typesResult = { status: "fulfilled", value: r };
        } catch (e) {
          typesResult = { status: "rejected", reason: e };
        }

        // ─── Amenities ──────────────────────────────────────────────────
        let amenitiesResult:
          | { status: "fulfilled"; value: any }
          | { status: "rejected"; reason: any };
        try {
          const r = await server_post_json(get_amenities, payload);
          amenitiesResult = { status: "fulfilled", value: r };
        } catch (e) {
          amenitiesResult = { status: "rejected", reason: e };
        }

        console.log("[ROOMS RAW]", roomsResult);
        console.log("[TYPES RAW]", typesResult);
        console.log("[AMENITIES RAW]", amenitiesResult);

        // ─── Rooms — handle all shapes ──────────────────────────────────
        let freshRooms: Room[] = [];
        let roomsOk = false;
        if (roomsResult.status === "fulfilled") {
          const res = roomsResult.value?.data;
          const inner = res?.data;

          if (Array.isArray(inner?.rooms)) {
            freshRooms = inner.rooms;
          } else if (Array.isArray(inner)) {
            freshRooms = inner as Room[];
          } else if (Array.isArray(res?.rooms)) {
            freshRooms = (res as any).rooms;
          } else if (Array.isArray(res?.data?.data)) {
            freshRooms = res.data.data as Room[];
          }

          console.log("[ROOMS EXTRACTED]", freshRooms.length, freshRooms[0]);
          setRooms(freshRooms);
          roomsOk = true;
        } else {
          const reason = roomsResult.reason;
          console.error("[ROOMS REJECTED]", reason);
          const normalized = normalizeApiError(reason);
          if (normalized.kind !== "cancelled" && !hasExistingData) {
            logClientError("Fetch rooms failed", reason);
            reportActionError(reason);
            showToast(
              getApiErrorMessage(reason, "Unable to load rooms."),
              "error",
            );
          }
        }

        // ─── Room Types ─────────────────────────────────────────────────
        let freshRoomTypes: string[] = roomTypesList;
        if (typesResult.status === "fulfilled") {
          const res = typesResult.value?.data;
          const inner = res?.data;
          const apiTypes = asArray(
            inner?.data ?? inner?.roomTypes ?? inner?.types ?? inner,
          );
          if (apiTypes.length > 0) {
            freshRoomTypes = Array.from(
              new Set([...DEFAULT_ROOM_TYPES, ...apiTypes]),
            );
            setRoomTypesList(freshRoomTypes);
          }
        }

        // ─── Amenities ──────────────────────────────────────────────────
        let freshAmenities: string[] = amenitiesList;
        if (amenitiesResult.status === "fulfilled") {
          const res = amenitiesResult.value?.data;
          const inner = res?.data;
          const apiAmenities = asArray(
            inner?.data ?? inner?.amenities ?? inner?.items ?? inner,
          );
          if (apiAmenities.length > 0) {
            freshAmenities = Array.from(
              new Set([...DEFAULT_AMENITIES, ...apiAmenities]),
            );
            setAmenitiesList(freshAmenities);
          }
        }

        // ─── Write to sessionStorage (3-min TTL) ────────────────────────
        if (roomsOk) {
          writeSessionCache(branchId, {
            rooms: freshRooms,
            roomTypes: freshRoomTypes,
            amenities: freshAmenities,
          });
        }
      } catch (error) {
        console.error("[FETCH THROWN]", error);
        const normalized = normalizeApiError(error);
        if (normalized.kind === "cancelled") return;
        logClientError("Fetch rooms failed", error);
        if (!hasExistingData) {
          reportActionError(error);
          showToast(getApiErrorMessage(error, "Request failed."), "error");
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [
      canViewRooms,
      reportActionError,
      showToast,
      rooms.length,
      roomTypesList,
      amenitiesList,
    ],
  );

  // ─── Initialize on Mount (ONCE only) ───────────────────────────────────
  useEffect(() => {
    fetchRooms().then(() => {
      initializeDefaults();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // AUTO-OPEN ROOM FROM CALENDAR CLICK
  useEffect(() => {
    if (roomIdFromUrl && rooms.length > 0) {
      const found = rooms.find(
        (r) => r.room_id === roomIdFromUrl || r._id === roomIdFromUrl,
      );
      if (found) {
        openViewModal(found);
        navigate({ to: "/app/rooms", search: {}, replace: true });
      }
    }
  }, [roomIdFromUrl, rooms, openViewModal, navigate]);

  // ─── Filters ───────────────────────────────────────────────────────────
  const filteredRooms = useMemo(() => {
    let filtered = rooms;
    if (searchTerm) {
      const search = searchTerm.toLowerCase();
      filtered = filtered.filter(
        (room: Room) =>
          room.roomNumber?.toLowerCase().includes(search) ||
          room.roomType?.toLowerCase().includes(search),
      );
    }
    if (statusFilter !== "ALL") {
      filtered = filtered.filter(
        (room: Room) => computeDisplayStatus(room) === statusFilter,
      );
    }
    return filtered;
  }, [searchTerm, statusFilter, rooms]);

  // ─── Statistics ────────────────────────────────────────────────────────
  const stats = useMemo(() => {
    let available = 0;
    let occupied = 0;
    let maintenance = 0;
    for (const r of rooms) {
      if (r.status === "AVAILABLE") available++;
      else if (r.status === "OCCUPIED") occupied++;
      else if (r.status === "MAINTENANCE") maintenance++;
    }
    return { total: rooms.length, available, occupied, maintenance };
  }, [rooms]);

  // ─── Navigate to Add Room page ─────────────────────────────────────────
  const goToAddRoom = useCallback(() => {
    if (!canCreateRooms) {
      showToast("You do not have permission to create rooms", "error");
      return;
    }
    navigate({ to: "/app/rooms/addroom" });
  }, [canCreateRooms, navigate, showToast]);

  // ─── Form Handlers ─────────────────────────────────────────────────────
  const handleInputChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >,
  ) => {
    const { name } = e.target;
    let { value } = e.target;
    if (name === "roomNumber") {
      value = value.replace(/\D/g, "");
    }
    if (name === "floor" || name === "capacity") {
      const numVal = Number(value);
      if (value !== "" && numVal < 0) value = "0";
    }
    if (name === "rentPerNight" || name === "hourlyRate") {
      value = value.replace(/\./g, "");
      const numVal = Number(value);
      if (value !== "" && numVal < 0) value = "0";
    }
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (formErrors[name]) {
      setFormErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  const toggleAmenity = (amenityId: string) => {
    setFormData((prev) => ({
      ...prev,
      amenities: prev.amenities.includes(amenityId)
        ? prev.amenities.filter((id: string) => id !== amenityId)
        : [...prev.amenities, amenityId],
    }));
  };

  // ─── Add / Delete Room Type ────────────────────────────────────────────
  const handleAddRoomType = async () => {
    return runAction("handleAddRoomType", async () => {
      const trimmedType = newRoomType.trim();
      if (!trimmedType) {
        setTypeError("Please enter a room type name");
        return;
      }
      const exists = roomTypesList.some(
        (t) => t.toLowerCase() === trimmedType.toLowerCase(),
      );
      if (exists) {
        setTypeError(`Room type "${trimmedType}" already exists`);
        showToast(`Room type "${trimmedType}" already exists`, "warning");
        return;
      }
      try {
        const res = await server_post_json(create_room_type, {
          roomType: trimmedType,
        });
        if (res?.data?.success) {
          setRoomTypesList((prev) => [...prev, trimmedType]);
          setFormData((prev) => ({ ...prev, roomType: trimmedType }));
          setNewRoomType("");
          setIsAddingRoomType(false);
          showToast("Room type added successfully", "success");
          setTypeError("");
        } else {
          const errorMsg = res?.data?.message || "Error adding room type";
          setTypeError(errorMsg);
          showToast(errorMsg, "error");
        }
      } catch (error: unknown) {
        if (normalizeApiError(error).kind === "cancelled") return;
        logClientError("Add room type failed", error);
        const errorMsg = getApiErrorMessage(error, "Error adding room type");
        setTypeError(errorMsg);
        showToast(errorMsg, "error");
      }
    });
  };

  const handleDeleteRoomType = async (type: string, e: React.MouseEvent) => {
    return runAction("handleDeleteRoomType", async () => {
      e.stopPropagation();
      e.preventDefault();
      if (DEFAULT_ROOM_TYPES.includes(type)) {
        setTypeError("Cannot delete default room types");
        return;
      }
      try {
        const res = await server_post_json(delete_room_type, {
          roomType: type,
        });
        if (res?.data?.success) {
          setRoomTypesList((prev) => {
            const updated = prev.filter((t) => t !== type);
            if (updated.length === 0) setIsManagingTypes(false);
            return updated;
          });
          if (formData.roomType === type) {
            setFormData((prev) => ({
              ...prev,
              roomType: DEFAULT_ROOM_TYPES[0] || "Standard",
            }));
          }
          showToast("Room type deleted successfully", "success");
          setTypeError("");
        } else {
          const errorMsg = res?.data?.message || "Error deleting room type";
          setTypeError(errorMsg);
          showToast(errorMsg, "error");
        }
      } catch (error: unknown) {
        if (normalizeApiError(error).kind === "cancelled") return;
        logClientError("Delete room type failed", error);
        const errorMsg = getApiErrorMessage(error, "Error deleting room type");
        setTypeError(errorMsg);
        showToast(errorMsg, "error");
      }
    });
  };

  // ─── Add / Delete Amenity ──────────────────────────────────────────────
  const handleAddAmenity = async () => {
    return runAction("handleAddAmenity", async () => {
      const trimmedAmenity = newAmenity.trim();
      if (!trimmedAmenity) {
        setAmenityError("Please enter an amenity name");
        return;
      }
      const exists = amenitiesList.some(
        (a) => a.toLowerCase() === trimmedAmenity.toLowerCase(),
      );
      if (exists) {
        setAmenityError(`Amenity "${trimmedAmenity}" already exists`);
        showToast(`Amenity "${trimmedAmenity}" already exists`, "warning");
        return;
      }
      try {
        const res = await server_post_json(create_amenity, {
          amenity: trimmedAmenity,
        });
        if (res?.data?.success) {
          setAmenitiesList((prev) => [...prev, trimmedAmenity]);
          toggleAmenity(trimmedAmenity);
          setNewAmenity("");
          setIsAddingAmenity(false);
          showToast("Amenity added successfully", "success");
          setAmenityError("");
        } else {
          const errorMsg = res?.data?.message || "Error adding amenity";
          setAmenityError(errorMsg);
          showToast(errorMsg, "error");
        }
      } catch (error: unknown) {
        if (normalizeApiError(error).kind === "cancelled") return;
        logClientError("Add amenity failed", error);
        const errorMsg = getApiErrorMessage(error, "Error adding amenity");
        setAmenityError(errorMsg);
        showToast(errorMsg, "error");
      }
    });
  };

  const handleDeleteAmenity = async (amenity: string, e: React.MouseEvent) => {
    return runAction("handleDeleteAmenity", async () => {
      e.stopPropagation();
      e.preventDefault();
      if (DEFAULT_AMENITIES.includes(amenity)) {
        setAmenityError("Cannot delete default amenities");
        return;
      }
      try {
        const res = await server_post_json(delete_amenity, { amenity });
        if (res?.data?.success) {
          setAmenitiesList((prev) => {
            const updated = prev.filter((a) => a !== amenity);
            if (updated.length === 0) setIsManagingAmenities(false);
            return updated;
          });
          setFormData((prev) => ({
            ...prev,
            amenities: prev.amenities.filter((a: string) => a !== amenity),
          }));
          showToast("Amenity deleted successfully", "success");
          setAmenityError("");
        } else {
          const errorMsg = res?.data?.message || "Error deleting amenity";
          setAmenityError(errorMsg);
          showToast(errorMsg, "error");
        }
      } catch (error: unknown) {
        if (normalizeApiError(error).kind === "cancelled") return;
        logClientError("Delete amenity failed", error);
        const errorMsg = getApiErrorMessage(error, "Error deleting amenity");
        setAmenityError(errorMsg);
        showToast(errorMsg, "error");
      }
    });
  };

  // ─── Modal Handlers ────────────────────────────────────────────────────
  const openEditModal = useCallback(
    (room: Room) => {
      if (!canEditRooms) {
        showToast("You do not have permission to edit rooms", "error");
        return;
      }
      setModalMode("edit");
      setSelectedRoom(room);
      setFormData({
        roomNumber: room.roomNumber || "",
        roomType: room.roomType || DEFAULT_ROOM_TYPES[0] || "Standard",
        floor: room.floor || "",
        capacity: room.capacity || "",
        rentPerNight: room.rentPerNight || "",
        hourlyRate: room.hourlyRate ?? "",
        status: room.status || "AVAILABLE",
        amenities: asArray(room.amenities),
        description: room.description || "",
        notes: room.notes || "",
      });
      setFormErrors({});
      setTypeError("");
      setAmenityError("");
      clearActionError();
      setIsModalOpen(true);
    },
    [canEditRooms, showToast, clearActionError],
  );

  const openDeleteModal = useCallback(
    (room: Room) => {
      if (!canDeleteRooms) {
        showToast("You do not have permission to delete rooms", "error");
        return;
      }
      setSelectedRoom(room);
      clearActionError();
      setIsDeleteModalOpen(true);
    },
    [canDeleteRooms, showToast, clearActionError],
  );

  // ─── Submit (Edit only) ────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    return runAction("handleSubmit", async () => {
      const errors: Record<string, string> = {};
      if (!formData.roomNumber) {
        errors.roomNumber = "Room number is required";
      } else if (/\D/.test(formData.roomNumber)) {
        errors.roomNumber = "Only numbers are allowed";
      }
      if (!formData.roomType) errors.roomType = "Room type is required";
      if (
        formData.floor === "" ||
        formData.floor === undefined ||
        formData.floor === null
      ) {
        errors.floor = "Floor is required";
      } else if (Number(formData.floor) < 0) {
        errors.floor = "Floor cannot be negative";
      }
      if (!formData.capacity && formData.capacity !== 0) {
        errors.capacity = "Capacity is required";
      } else if (Number(formData.capacity) < 0) {
        errors.capacity = "Capacity cannot be negative";
      }
      if (
        formData.rentPerNight === "" ||
        formData.rentPerNight === undefined ||
        formData.rentPerNight === null
      ) {
        errors.rentPerNight = "Rent per night is required";
      } else if (Number(formData.rentPerNight) < 50) {
        errors.rentPerNight = "Rent per night must be at least ₹50";
      }
      if (
        formData.hourlyRate !== "" &&
        formData.hourlyRate !== null &&
        formData.hourlyRate !== undefined
      ) {
        const hourlyVal = Number(formData.hourlyRate);
        if (isNaN(hourlyVal) || hourlyVal < 0) {
          errors.hourlyRate = "Hourly rate must be a valid number";
        } else if (
          hourlyVal > 0 &&
          formData.rentPerNight &&
          hourlyVal > Number(formData.rentPerNight)
        ) {
          errors.hourlyRate = "Hourly rate should be less than nightly rate";
        }
      }
      if (!formData.status) errors.status = "Status is required";

      if (
        modalMode === "edit" &&
        selectedRoom &&
        roomHasActiveBooking(selectedRoom) &&
        formData.status !== selectedRoom.status
      ) {
        errors.status =
          "Cannot change room status while it has an active booking. Cancel or check-out the booking first.";
      }

      if (Object.keys(errors).length > 0) {
        setFormErrors(errors);
        scheduleTimeout(
          () => {
            setFormErrors((prev) => {
              const next = { ...prev };
              delete next.apiError;
              return next;
            });
          },
          2000,
          "form-errors",
        );
        return;
      }

      try {
        setIsSubmitting(true);
        setFormErrors((prev) => {
          const next = { ...prev };
          delete next.apiError;
          return next;
        });
        const branchId = localStorage.getItem("branch-id");
        const hourlyRateValue =
          formData.hourlyRate === "" ||
          formData.hourlyRate === null ||
          formData.hourlyRate === undefined ||
          Number(formData.hourlyRate) === 0
            ? null
            : Number(formData.hourlyRate);

        const payload: Record<string, unknown> = {
          roomNumber: formData.roomNumber,
          roomType: formData.roomType,
          floor: parseInt(formData.floor as string),
          capacity: parseInt(formData.capacity as string),
          rentPerNight: parseFloat(formData.rentPerNight as string),
          hourlyRate: hourlyRateValue,
          status: formData.status,
          amenities: formData.amenities,
          description: formData.description || "",
          notes: formData.notes || "",
          branch_id: branchId,
          hotel_id: localStorage.getItem("hotel-id"),
        };
        if (selectedRoom) {
          payload.room_id = selectedRoom.room_id || selectedRoom._id;
        }
        const response: ApiResponse = await server_post_json(
          create_update_room,
          payload,
        );
        if (response?.data?.success) {
          showToast("Room updated successfully!", "success");
          setIsModalOpen(false);
          setFormErrors({});
          fetchRooms(true);
        } else {
          const errorMsg = response?.data?.message || "Operation failed";
          setFormErrors({ apiError: errorMsg });
          showToast(errorMsg, "error");
        }
      } catch (error: unknown) {
        if (normalizeApiError(error).kind === "cancelled") return;
        logClientError("Update room failed", error);
        const fieldErrors = getApiFieldErrors(error, Object.keys(formData));
        const errorMsg = getApiErrorMessage(error, "Error saving room");
        setFormErrors((prev) => ({ ...prev, ...fieldErrors }));
        showToast(errorMsg, "error");
      } finally {
        setIsSubmitting(false);
      }
    });
  };

  // ─── Delete ────────────────────────────────────────────────────────────
  const handleDelete = async () => {
    return runAction("handleDelete", async () => {
      if (!selectedRoom) return;
      try {
        const payload = {
          room_id: selectedRoom.room_id || selectedRoom._id,
          hotel_id: localStorage.getItem("hotel-id"),
          branch_id: localStorage.getItem("branch-id"),
        };
        const response: ApiResponse = await server_post_json(
          delete_room,
          payload,
        );
        if (response?.data?.success) {
          showToast("Room deleted successfully!", "success");
          setIsDeleteModalOpen(false);
          setSelectedRoom(null);
          setFormErrors({});
          fetchRooms(true);
        } else {
          const errorMsg = response?.data?.message || "Delete failed";
          setFormErrors({ apiError: errorMsg });
          showToast(errorMsg, "error");
        }
      } catch (error: unknown) {
        if (normalizeApiError(error).kind === "cancelled") return;
        logClientError("Delete room failed", error);
        const errorMsg = getApiErrorMessage(error, "Error deleting room");
        setFormErrors({ apiError: errorMsg });
        showToast(errorMsg, "error");
      }
    });
  };

  // ─── No Permission ─────────────────────────────────────────────────────
  if (!canViewRooms) {
    return (
      <div className="mx-auto">
        <div className="text-center py-12 bg-card rounded-xl shadow-sm">
          <Bed className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-600">Access Denied</h3>
          <p className="text-gray-400 text-sm mt-1">
            You don't have permission to view rooms
          </p>
        </div>
      </div>
    );
  }

  // ─── Loading (skeleton) — only when truly no data ──────────────────────
  if (loading && rooms.length === 0) {
    return (
      <div className="mx-auto">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-48 mb-6"></div>
          <div className="flex flex-col sm:flex-row justify-between gap-4 mb-6">
            <div className="h-10 bg-gray-200 rounded w-full sm:w-64"></div>
            <div className="h-10 bg-gray-200 rounded w-32"></div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            {[1, 2, 3, 4].map((i: number) => (
              <div key={i} className="h-20 bg-gray-200 rounded-lg"></div>
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((i: number) => (
              <div key={i} className="bg-card rounded-xl shadow-sm p-4">
                <div className="h-40 bg-gray-200 rounded-lg mb-4"></div>
                <div className="h-4 bg-gray-200 rounded w-3/4 mb-2"></div>
                <div className="h-4 bg-gray-200 rounded w-1/2"></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ─── Render ────────────────────────────────────────────────────────────
  return (
    <div className="mx-auto max-w-7xl">
      <ApiErrorAlert error={actionError} />

      {/* Toast Notification */}
      {toast.show && (
        <div
          className={`fixed top-4 right-4 z-50 p-4 rounded-lg shadow-lg flex items-center gap-3 min-w-[300px] max-w-[90vw] ${
            toast.type === "success"
              ? "bg-green-50 border border-green-200"
              : toast.type === "warning"
                ? "bg-yellow-50 border border-yellow-200"
                : "bg-red-50 border border-red-200"
          }`}
        >
          <div
            className={`p-1 rounded-full ${
              toast.type === "success"
                ? "bg-green-100"
                : toast.type === "warning"
                  ? "bg-yellow-100"
                  : "bg-red-100"
            }`}
          >
            {toast.type === "success" ? (
              <Check className="w-5 h-5 text-green-600" />
            ) : toast.type === "warning" ? (
              <AlertTriangle className="w-5 h-5 text-yellow-600" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-600" />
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
          <h1 className="text-2xl font-bold text-foreground">
            Room Management
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage all rooms in your hotel
          </p>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <button
            onClick={() => fetchRooms(true)}
            disabled={refreshing}
            className="px-3 py-2 text-gray-600 hover:text-foreground bg-card border border-border rounded-lg hover:bg-gray-50 transition-all disabled:opacity-50 flex items-center gap-2 text-sm"
          >
            <RefreshCw
              className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          {canCreateRooms && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div>
                    <button
                      onClick={goToAddRoom}
                      className="px-4 py-2 rounded-lg transition-all flex items-center gap-2 shadow-sm hover:shadow-md text-sm font-medium whitespace-nowrap bg-primary hover:bg-primary/90 text-primary-foreground"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Room</span>
                    </button>
                  </div>
                </TooltipTrigger>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
        <RestrictedSection permission="view_rooms">
          <div className="bg-card rounded-xl shadow-sm border border-border p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total Rooms</p>
                <p className="text-2xl font-bold text-foreground">
                  {stats.total}
                </p>
              </div>
              <div className="p-3 bg-primary/10 rounded-lg">
                <Bed className="w-6 h-6 text-primary" />
              </div>
            </div>
          </div>
        </RestrictedSection>

        <RestrictedSection permission="view_rooms">
          <div className="bg-card rounded-xl shadow-sm border border-border p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Available</p>
                <p className="text-2xl font-bold text-green-600">
                  {stats.available}
                </p>
              </div>
              <div className="p-3 bg-green-500/10 rounded-lg">
                <Check className="w-6 h-6 text-green-600" />
              </div>
            </div>
          </div>
        </RestrictedSection>

        <RestrictedSection permission="view_rooms">
          <div className="bg-card rounded-xl shadow-sm border border-border p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Occupied</p>
                <p className="text-2xl font-bold text-yellow-600">
                  {stats.occupied}
                </p>
              </div>
              <div className="p-3 bg-yellow-500/10 rounded-lg">
                <Users className="w-6 h-6 text-yellow-600" />
              </div>
            </div>
          </div>
        </RestrictedSection>

        <RestrictedSection permission="view_rooms">
          <div className="bg-card rounded-xl shadow-sm border border-border p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Maintenance</p>
                <p className="text-2xl font-bold text-red-600">
                  {stats.maintenance}
                </p>
              </div>
              <div className="p-3 bg-red-500/10 rounded-lg">
                <AlertCircle className="w-6 h-6 text-red-600" />
              </div>
            </div>
          </div>
        </RestrictedSection>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search room..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-10 py-2.5 border border-border rounded-lg bg-card"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm("")}
              className="absolute right-3 top-1/2 -translate-y-1/2"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="min-w-[220px] px-3 py-2.5 border border-border rounded-lg bg-card text-foreground"
        >
          <option value="ALL">All</option>
          <option value="AVAILABLE">Available</option>
          <option value="BOOKED">Booked</option>
          <option value="CHECKED_IN">Checked In</option>
          <option value="MAINTENANCE">Maintenance</option>
        </select>
      </div>

      {/* Room Grid */}
      {filteredRooms.length === 0 ? (
        <div className="text-center py-12 bg-card rounded-xl shadow-sm">
          <Home className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-600">No rooms found</h3>
          <p className="text-gray-400 text-sm mt-1">
            {searchTerm
              ? "Try adjusting your search"
              : "Add your first room to get started"}
          </p>
          {!searchTerm && canCreateRooms && (
            <button
              onClick={goToAddRoom}
              className="mt-4 px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg text-sm"
            >
              Add Room
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-border">
              <tr>
                {["Room Number", "Status", "Availability"].map((label) => (
                  <th key={label} className="p-4 font-medium">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredRooms.map((room: Room) => {
                const status = computeDisplayStatus(room);
                const label = ["BOOKED", "CHECKED_IN"].includes(status)
                  ? "OCCUPIED"
                  : status;
                return (
                  <tr
                    key={room.room_id || room._id}
                    className="border-b border-border"
                  >
                    <td className="p-4">
                      <button
                        className="font-semibold"
                        onClick={() => openViewModal(room)}
                      >
                        Room #{room.roomNumber}
                      </button>
                      <div className="flex gap-3 mt-2 text-xs">
                        {canEditRooms && (
                          <button
                            className="text-primary"
                            onClick={() =>
                              navigate({
                                to: "/app/rooms/addroom",
                                search: { roomId: room.room_id || room._id },
                              })
                            }
                          >
                            Edit
                          </button>
                        )}
                        {canDeleteRooms && (
                          <button
                            className="text-red-600 disabled:opacity-40"
                            disabled={room.canDelete === false}
                            title={room.deleteReason || undefined}
                            onClick={() => openDeleteModal(room)}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="p-4">
                      <span
                        className={`rounded-full px-2 py-1 ${computeStatusColor(label)}`}
                      >
                        {label}
                      </span>
                    </td>
                    <td className="p-4">
                      {label === "AVAILABLE" ? "AVAILABLE" : "UNAVAILABLE"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ─── Edit / View Modal ─────────────────────────────── */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col">
            {/* Modal Header */}
            <div className="flex-shrink-0 bg-card border-b border-border rounded-t-xl">
              <div className="px-6 py-4 flex justify-between items-center">
                <h2 className="text-xl font-bold text-foreground">
                  {modalMode === "edit" && "Edit Room"}
                  {modalMode === "view" && "Room Details"}
                </h2>
                <button
                  onClick={() => {
                    setIsModalOpen(false);
                    setFormErrors({});
                    setTypeError("");
                    setAmenityError("");
                  }}
                  className="p-1 hover:bg-gray-100 rounded-lg transition-all"
                >
                  <X className="w-5 h-5 text-muted-foreground" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto px-6 py-4">
              {modalMode === "view" && selectedRoom ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm text-muted-foreground">
                        Room Number
                      </label>
                      <p className="font-medium text-foreground">
                        #{selectedRoom.roomNumber}
                      </p>
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">
                        Room Type
                      </label>
                      <p className="font-medium text-foreground">
                        {selectedRoom.roomType}
                      </p>
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">
                        Floor
                      </label>
                      <p className="font-medium text-foreground">
                        {selectedRoom.floor}
                      </p>
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">
                        Capacity
                      </label>
                      <p className="font-medium text-foreground">
                        {selectedRoom.capacity} guests
                      </p>
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">
                        Rent Per Night
                      </label>
                      <p className="font-medium text-foreground">
                        ₹{selectedRoom.rentPerNight}
                      </p>
                    </div>

                    <div>
                      <label className="text-sm text-muted-foreground">
                        Hourly Rate
                      </label>
                      <p className="font-medium text-foreground">
                        {selectedRoom.hourlyRate &&
                        selectedRoom.hourlyRate > 0 ? (
                          <span className="text-green-600 flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />₹
                            {selectedRoom.hourlyRate}/hour
                          </span>
                        ) : (
                          <span className="text-muted-foreground text-sm">
                            Not enabled
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2 items-center">
                      <label className="text-sm text-muted-foreground">
                        Status
                      </label>
                      <span
                        className={`inline-block px-3 py-1 rounded-full text-xs font-medium ${computeStatusColor(selectedRoom.status)}`}
                      >
                        {selectedRoom.status}
                      </span>
                    </div>
                  </div>

                  {selectedRoom.amenities &&
                    selectedRoom.amenities.length > 0 && (
                      <div>
                        <label className="text-sm text-muted-foreground block mb-2">
                          Amenities
                        </label>
                        <div className="flex flex-wrap gap-2">
                          {selectedRoom.amenities.map((amenity: string) => {
                            const option = amenitiesOptions.find(
                              (a: AmenityOption) => a.id === amenity,
                            );
                            const Icon = option?.icon;
                            return option && Icon ? (
                              <span
                                key={amenity}
                                className="px-3 py-1 bg-primary/10 text-primary rounded-lg text-sm flex items-center gap-1"
                              >
                                <Icon className="w-3 h-3" />
                                {option.label}
                              </span>
                            ) : null;
                          })}
                        </div>
                      </div>
                    )}

                  {selectedRoom.description && (
                    <div>
                      <label className="text-sm text-muted-foreground block mb-1">
                        Description
                      </label>
                      <p className="text-gray-700">
                        {selectedRoom.description}
                      </p>
                    </div>
                  )}

                  {selectedRoom.notes && (
                    <div>
                      <label className="text-sm text-muted-foreground block mb-1">
                        Notes
                      </label>
                      <p className="text-gray-700">{selectedRoom.notes}</p>
                    </div>
                  )}
                </div>
              ) : (
                /* EDIT FORM */
                <form
                  id="room-form"
                  onSubmit={handleSubmit}
                  className="space-y-4"
                >
                  {(formErrors.apiError || typeError || amenityError) && (
                    <div className="bg-red-50 border-2 border-red-500 rounded-lg p-3 flex items-start gap-2">
                      <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <p className="text-sm text-red-700 font-medium">
                          {formErrors.apiError || typeError || amenityError}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setFormErrors((prev) => {
                            const next = { ...prev };
                            delete next.apiError;
                            return next;
                          });
                          setTypeError("");
                          setAmenityError("");
                        }}
                        className="text-red-400 hover:text-red-600 flex-shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Room Number *
                      </label>
                      <input
                        type="text"
                        name="roomNumber"
                        value={formData.roomNumber}
                        onChange={handleInputChange}
                        className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary ${
                          formErrors.roomNumber
                            ? "border-red-500"
                            : "border-border"
                        }`}
                        placeholder="e.g., 101"
                      />
                      {formErrors.roomNumber && (
                        <p className="text-xs text-red-500 mt-1">
                          {formErrors.roomNumber}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Room Type *
                      </label>
                      <div className="flex gap-2">
                        {isAddingRoomType ? (
                          <div className="flex w-full gap-2">
                            <input
                              type="text"
                              value={newRoomType}
                              onChange={(e) => setNewRoomType(e.target.value)}
                              className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                              placeholder="New Type"
                            />
                            <button
                              type="button"
                              onClick={handleAddRoomType}
                              className="px-3 py-2 bg-primary text-primary-foreground rounded-lg whitespace-nowrap"
                              disabled={isActionPending("handleAddRoomType")}
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setIsAddingRoomType(false);
                                setTypeError("");
                              }}
                              className="px-3 py-2 bg-gray-200 rounded-lg whitespace-nowrap"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <>
                            <select
                              name="roomType"
                              value={formData.roomType}
                              onChange={handleInputChange}
                              className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                            >
                              {roomTypesList.map((type: string) => (
                                <option key={type} value={type}>
                                  {type}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => {
                                setIsAddingRoomType(true);
                                setTypeError("");
                              }}
                              className="p-2 border border-border rounded-lg hover:bg-gray-50 flex items-center justify-center"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setIsManagingTypes(!isManagingTypes);
                                setTypeError("");
                              }}
                              className="p-2 border border-border rounded-lg hover:bg-gray-50 flex items-center justify-center"
                              title="Manage Types"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                      {isManagingTypes && roomTypesList.length > 0 && (
                        <div className="mt-2 p-2 bg-gray-50 rounded-lg border border-border flex flex-wrap gap-2">
                          {roomTypesList.map((type) => {
                            const isDefault = DEFAULT_ROOM_TYPES.includes(type);
                            return (
                              <span
                                key={type}
                                className="px-2 py-1 bg-white border border-border rounded text-xs flex items-center gap-1"
                              >
                                {type}
                                {!isDefault && (
                                  <button
                                    type="button"
                                    onClick={(e) =>
                                      handleDeleteRoomType(type, e)
                                    }
                                    className="text-red-500 hover:text-red-700"
                                    disabled={isActionPending(
                                      "handleDeleteRoomType",
                                    )}
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                )}
                              </span>
                            );
                          })}
                        </div>
                      )}
                      {formErrors.roomType && (
                        <p className="text-xs text-red-500 mt-1">
                          {formErrors.roomType}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Floor *
                      </label>
                      <input
                        type="number"
                        name="floor"
                        value={formData.floor}
                        onChange={handleInputChange}
                        min="0"
                        className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary ${formErrors.floor ? "border-red-500" : "border-border"}`}
                        placeholder="e.g., 1"
                      />
                      {formErrors.floor && (
                        <p className="text-xs text-red-500 mt-1">
                          {formErrors.floor}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Capacity *
                      </label>
                      <input
                        type="number"
                        name="capacity"
                        value={formData.capacity}
                        onChange={handleInputChange}
                        min="0"
                        className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary ${
                          formErrors.capacity
                            ? "border-red-500"
                            : "border-border"
                        }`}
                        placeholder="e.g., 2"
                      />
                      {formErrors.capacity && (
                        <p className="text-xs text-red-500 mt-1">
                          {formErrors.capacity}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Rent Per Night (₹) *
                      </label>
                      <input
                        type="number"
                        name="rentPerNight"
                        value={formData.rentPerNight}
                        onChange={handleInputChange}
                        step="1"
                        min="50"
                        className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary ${
                          formErrors.rentPerNight
                            ? "border-red-500"
                            : "border-border"
                        }`}
                        placeholder="e.g., 1500"
                      />
                      {formErrors.rentPerNight && (
                        <p className="text-xs text-red-500 mt-1">
                          {formErrors.rentPerNight}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-green-600" />
                        Hourly Rate (₹)
                        <span className="text-xs text-muted-foreground font-normal">
                          (optional)
                        </span>
                      </label>
                      <input
                        type="number"
                        name="hourlyRate"
                        value={formData.hourlyRate}
                        onChange={handleInputChange}
                        step="1"
                        min="0"
                        className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary ${
                          formErrors.hourlyRate
                            ? "border-red-500"
                            : "border-border"
                        }`}
                        placeholder="e.g., 500 (empty = disabled)"
                      />
                      {formErrors.hourlyRate ? (
                        <p className="text-xs text-red-500 mt-1">
                          {formErrors.hourlyRate}
                        </p>
                      ) : (
                        <p className="text-xs text-muted-foreground mt-1">
                          Set to enable hourly bookings for this room
                        </p>
                      )}
                    </div>

                    {/* Status */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Status
                      </label>
                      <select
                        name="status"
                        value={formData.status}
                        onChange={handleInputChange}
                        disabled={
                          modalMode === "edit" &&
                          roomHasActiveBooking(selectedRoom)
                        }
                        className={`w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary ${
                          modalMode === "edit" &&
                          roomHasActiveBooking(selectedRoom)
                            ? "opacity-50 cursor-not-allowed bg-muted/40"
                            : ""
                        }`}
                      >
                        {roomStatuses.map((status: Room["status"]) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        ))}
                      </select>

                      {modalMode === "edit" &&
                        roomHasActiveBooking(selectedRoom) && (
                          <p className="mt-1.5 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5 flex items-start gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                            <span>
                              Status change disabled — this room has an active
                              booking
                              {selectedRoom?.bookingNumber
                                ? ` (${selectedRoom.bookingNumber})`
                                : ""}
                              . Cancel or check-out the booking first, then
                              update status.
                            </span>
                          </p>
                        )}

                      {formErrors.status && (
                        <p className="text-xs text-red-500 mt-1">
                          {formErrors.status}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Amenities */}
                  <div className="col-span-1 sm:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span>Amenities</span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setIsAddingAmenity(!isAddingAmenity);
                            setAmenityError("");
                          }}
                          className="text-xs text-primary flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" /> Add
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsManagingAmenities(!isManagingAmenities);
                            setAmenityError("");
                          }}
                          className="text-xs text-red-500 flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" /> Manage
                        </button>
                      </div>
                    </label>

                    {isAddingAmenity && (
                      <div className="flex w-full gap-2 mb-3">
                        <input
                          type="text"
                          value={newAmenity}
                          onChange={(e) => setNewAmenity(e.target.value)}
                          className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm"
                          placeholder="New Amenity Name"
                        />
                        <button
                          type="button"
                          onClick={handleAddAmenity}
                          className="px-3 py-2 bg-primary text-primary-foreground rounded-lg text-sm whitespace-nowrap"
                          disabled={isActionPending("handleAddAmenity")}
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsAddingAmenity(false);
                            setAmenityError("");
                          }}
                          className="px-3 py-2 bg-gray-200 rounded-lg text-sm whitespace-nowrap"
                        >
                          Cancel
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {amenitiesList.map((amenity: string) => {
                        const isSelected = formData.amenities.includes(amenity);
                        const option = amenitiesOptions.find(
                          (a) => a.id === amenity,
                        );
                        const Icon = option?.icon || Sparkles;
                        const isDefault = DEFAULT_AMENITIES.includes(amenity);
                        return (
                          <button
                            key={amenity}
                            type="button"
                            onClick={() => toggleAmenity(amenity)}
                            className={`px-3 py-1.5 rounded-lg text-sm flex items-center gap-1.5 transition-all ${
                              isSelected
                                ? "bg-primary/10 text-primary border border-primary/20"
                                : "bg-gray-50 text-gray-600 border border-border hover:bg-gray-100"
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5 flex-shrink-0" />
                            <span className="truncate">
                              {option?.label || amenity}
                            </span>
                            {!isDefault && isManagingAmenities && (
                              <span
                                className="ml-auto pl-1"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteAmenity(amenity, e);
                                }}
                              >
                                <X className="w-4 h-4 text-red-500 hover:text-red-700" />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                    {formErrors.amenities && (
                      <p className="text-xs text-red-500 mt-1">
                        {formErrors.amenities}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Description
                    </label>
                    <textarea
                      name="description"
                      value={formData.description}
                      onChange={handleInputChange}
                      rows={2}
                      className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                      placeholder="Room description..."
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Notes
                    </label>
                    <textarea
                      name="notes"
                      value={formData.notes}
                      onChange={handleInputChange}
                      rows={2}
                      className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                      placeholder="Additional notes..."
                    />
                  </div>
                </form>
              )}
            </div>

            {/* Modal Footer */}
            {modalMode === "edit" && (
              <div className="flex-shrink-0 bg-card border-t border-border px-6 py-4 flex flex-col sm:flex-row gap-3 rounded-b-xl">
                <button
                  type="submit"
                  form="room-form"
                  disabled={isSubmitting}
                  className="flex-1 px-4 py-2 bg-primary hover:bg-primary/90 disabled:bg-primary/70 text-primary-foreground rounded-lg transition-all font-medium flex items-center justify-center gap-2 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Updating Room...
                    </>
                  ) : (
                    "Update Room"
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsModalOpen(false);
                    setFormErrors({});
                    setTypeError("");
                    setAmenityError("");
                  }}
                  className="flex-1 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-all"
                >
                  Cancel
                </button>
              </div>
            )}

            {modalMode === "view" && (
              <div className="flex-shrink-0 bg-card border-t border-border px-6 py-4 rounded-b-xl">
                <button
                  onClick={() => {
                    setIsModalOpen(false);
                    setFormErrors({});
                    setTypeError("");
                    setAmenityError("");
                  }}
                  className="w-full px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-all"
                >
                  Close
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {isDeleteModalOpen && selectedRoom && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card rounded-xl shadow-2xl w-full max-w-md">
            <div className="p-6">
              <div className="flex items-center justify-center w-12 h-12 bg-red-100 rounded-full mx-auto mb-4">
                <Trash2 className="w-6 h-6 text-red-600" />
              </div>

              <h3 className="text-lg font-bold text-foreground text-center mb-2">
                Delete Room
              </h3>

              <p className="text-gray-600 text-center mb-6">
                Are you sure you want to delete Room #{selectedRoom.roomNumber}?
                This action cannot be undone.
              </p>

              {formErrors.apiError && (
                <div className="mb-4 bg-red-50 border border-red-500 rounded-lg p-3 text-red-700 text-sm text-center">
                  {formErrors.apiError}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  onClick={handleDelete}
                  className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 text-primary-foreground rounded-lg transition-all font-medium"
                  disabled={isActionPending("handleDelete")}
                >
                  Delete Room
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsDeleteModalOpen(false);
                    setSelectedRoom(null);
                    setFormErrors({});
                  }}
                  className="flex-1 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-all"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
