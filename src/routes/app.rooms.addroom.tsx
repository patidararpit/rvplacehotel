import { ApiErrorAlert } from "@/components/ApiErrorAlert";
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
  create_amenity,
  create_room_type,
  create_update_room,
  delete_amenity,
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
  ArrowLeft,
  Bed,
  Car,
  Check,
  Clock,
  Coffee,
  Dumbbell,
  Home,
  IndianRupee,
  LucideIcon,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Tv,
  Users,
  Wifi,
  Wind,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

export const Route = createFileRoute("/app/rooms/addroom")({
  component: AddRoomPage,
  validateSearch: (search: Record<string, unknown>): { roomId?: string } => ({
    roomId: typeof search.roomId === "string" ? search.roomId : undefined,
  }),
});

// ─── Types ──────────────────────────────────────────────────────────────────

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

interface AmenityOption {
  id: string;
  label: string;
  icon: LucideIcon;
}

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
  amenities: string[];
  description?: string;
  notes?: string;
  bookingId?: string | null;
  bookingNumber?: string | null;
  bookingStatus?: "BOOKED" | "CHECKED_IN" | string | null;
}

// ─── Constants ──────────────────────────────────────────────────────────────

const DEFAULT_ROOM_TYPES = ["Deluxe", "Executive", "Standard", "Presidential"];
const DEFAULT_AMENITIES = ["wifi", "ac", "tv", "coffee"];

const amenitiesOptions: AmenityOption[] = [
  { id: "wifi", label: "Wi-Fi", icon: Wifi },
  { id: "ac", label: "AC", icon: Wind },
  { id: "tv", label: "TV", icon: Tv },
  { id: "coffee", label: "Coffee Machine", icon: Coffee },
  { id: "parking", label: "Parking", icon: Car },
  { id: "gym", label: "Gym Access", icon: Dumbbell },
  { id: "spa", label: "Spa", icon: Sparkles },
];

const roomStatuses = ["AVAILABLE", "OCCUPIED", "MAINTENANCE"] as const;

// ─── Permissions ────────────────────────────────────────────────────────────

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
  if (role === "HOTEL_HEAD" || role === "HOTEL_ADMIN") return true;
  return getUserPermissions().includes(permission);
}

// ─── Page Component ─────────────────────────────────────────────────────────

function AddRoomPage() {
  const scheduleTimeout = useSafeTimeout();
  const showToast = useCallback(
    (message: string, type: "success" | "error" | "warning" = "success") => {
      setToast({ show: true, message, type });
      scheduleTimeout(
        () => setToast({ show: false, message: "", type: "success" }),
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

  const navigate = useNavigate();
  const { roomId } = Route.useSearch();
  const isEditMode = Boolean(roomId);

  const canCreateRooms = hasPermission("create_rooms");
  const canEditRooms = hasPermission("edit_rooms");
  const hasAccess = isEditMode ? canEditRooms : canCreateRooms;

  const [formData, setFormData] = useState<RoomFormData>({
    roomNumber: "",
    roomType: DEFAULT_ROOM_TYPES[0] || "Standard",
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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loadingRoom, setLoadingRoom] = useState(false);
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);

  const [toast, setToast] = useState<{
    show: boolean;
    message: string;
    type: "success" | "error" | "warning";
  }>({ show: false, message: "", type: "success" });

  // Dynamic lists
  const [roomTypesList, setRoomTypesList] =
    useState<string[]>(DEFAULT_ROOM_TYPES);
  const [amenitiesList, setAmenitiesList] =
    useState<string[]>(DEFAULT_AMENITIES);
  const [loadingTypes, setLoadingTypes] = useState(false);
  const [loadingAmenities, setLoadingAmenities] = useState(false);

  const [newRoomType, setNewRoomType] = useState("");
  const [isAddingRoomType, setIsAddingRoomType] = useState(false);
  const [isManagingTypes, setIsManagingTypes] = useState(false);
  const [typeError, setTypeError] = useState("");

  const [newAmenity, setNewAmenity] = useState("");
  const [isAddingAmenity, setIsAddingAmenity] = useState(false);
  const [isManagingAmenities, setIsManagingAmenities] = useState(false);
  const [amenityError, setAmenityError] = useState("");

  const hasActiveBooking = (room: Room | null | undefined): boolean => {
    if (!room) return false;
    if (room.status === "MAINTENANCE" && room.bookingStatus !== "CHECKED_IN") return false;
    if (room.bookingStatus === "BOOKED" || room.bookingStatus === "CHECKED_IN")
      return true;
    if (room.status === "OCCUPIED" && room.bookingId) return true;
    return false;
  };

  // ─── Fetch types, amenities & room (if edit) ──────────────────────────────

  const fetchMeta = useCallback(async () => {
    const request = startRequest("fetchMeta");
    clearActionError();

    const branchId = localStorage.getItem("branch-id");
    if (!branchId) return;

    setLoadingTypes(true);
    setLoadingAmenities(true);

    try {
      const payload = { branch_id: branchId };
      const [typesRes, amenitiesRes] = await Promise.allSettled([
        server_post_json(get_room_types, payload, { signal: request.signal }),
        server_post_json(get_amenities, payload, { signal: request.signal }),
      ]);
      if (!request.isCurrent()) return;

      for (const result of [typesRes, amenitiesRes]) {
        if (result.status === "rejected") reportActionError(result.reason);
      }
      if (typesRes.status === "fulfilled" && typesRes.value?.data?.success) {
        const apiTypes = asArray(typesRes.value.data.data);
        setRoomTypesList(
          Array.from(new Set([...DEFAULT_ROOM_TYPES, ...apiTypes])),
        );
      }

      if (
        amenitiesRes.status === "fulfilled" &&
        amenitiesRes.value?.data?.success
      ) {
        const apiAmenities = asArray(amenitiesRes.value.data.data);
        setAmenitiesList(
          Array.from(new Set([...DEFAULT_AMENITIES, ...apiAmenities])),
        );
      }
    } catch (err) {
      if (!request.isCurrent()) return;

      if (normalizeApiError(err).kind === "cancelled") return;
      reportActionError(err);

      logClientError("Dashboard operation failed", err);
    } finally {
      if (request.isCurrent()) {
        setLoadingTypes(false);
        setLoadingAmenities(false);
      }
    }
  }, [reportActionError, startRequest, clearActionError]);

  const fetchRoomForEdit = useCallback(async () => {
    const request = startRequest("fetchRoomForEdit");
    clearActionError();

    if (!roomId) return;

    const branchId = localStorage.getItem("branch-id");
    if (!branchId) return;

    setLoadingRoom(true);
    try {
      const res = await server_post_json(
        room_list,
        { branch_id: branchId },
        { signal: request.signal },
      );
      if (!request.isCurrent()) return;

      if (res?.data?.success) {
        const rooms: Room[] = asArray(res.data.data?.rooms);
        const found = rooms.find(
          (r) => r.room_id === roomId || r._id === roomId,
        );

        if (found) {
          setSelectedRoom(found);
          setFormData({
            roomNumber: found.roomNumber || "",
            roomType: found.roomType || DEFAULT_ROOM_TYPES[0] || "Standard",
            floor: found.floor ?? "",
            capacity: found.capacity ?? "",
            rentPerNight: found.rentPerNight ?? "",
            hourlyRate: found.hourlyRate ?? "",
            status: found.status || "AVAILABLE",
            amenities: asArray(found.amenities),
            description: found.description || "",
            notes: found.notes || "",
          });
        } else {
          showToast("Room not found", "error");
          scheduleTimeout(() => navigate({ to: "/app/rooms" }), 1500);
        }
      } else {
        showToast("Failed to load room", "error");
      }
    } catch (err) {
      if (!request.isCurrent()) return;

      if (normalizeApiError(err).kind === "cancelled") return;
      reportActionError(err);

      logClientError("Dashboard operation failed", err);
      showToast(
        getApiErrorMessage(
          err,
          "Unable to complete this request. Please try again.",
        ),
        "error",
      );
    } finally {
      if (request.isCurrent()) {
        setLoadingRoom(false);
      }
    }
  }, [
    roomId,
    navigate,
    reportActionError,
    startRequest,
    scheduleTimeout,
    showToast,
    clearActionError,
  ]);

  useEffect(() => {
    fetchMeta();
    if (isEditMode) {
      fetchRoomForEdit();
    }
  }, [fetchMeta, fetchRoomForEdit, isEditMode]);

  // ─── Input handlers ───────────────────────────────────────────────────────


  const handleInputChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >,
  ) => {
    const { name } = e.target;
    let { value } = e.target;
  
    // Room number: allow letters, numbers, hyphen and slash
    if (name === "roomNumber") {
      value = value
        .toUpperCase()
        .replace(/[^A-Z0-9/-]/g, "");
    }
  
    // Floor and capacity validation
    if (name === "floor" || name === "capacity") {
      const num = Number(value);
  
      if (value !== "" && num < 0) {
        value = "0";
      }
    }
  
    // Rent and hourly rate validation
    if (name === "rentPerNight" || name === "hourlyRate") {
      value = value.replace(/\\./g, "");
  
      const num = Number(value);
  
      if (value !== "" && num < 0) {
        value = "0";
      }
    }
  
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
  

  const toggleAmenity = (id: string) => {
    setFormData((prev) => ({
      ...prev,
      amenities: prev.amenities.includes(id)
        ? prev.amenities.filter((a) => a !== id)
        : [...prev.amenities, id],
    }));
  };

  // ─── Room Type CRUD ───────────────────────────────────────────────────────

  const handleAddRoomType = async () => {
    return runAction("handleAddRoomType", async () => {
      const trimmed = newRoomType.trim();
      if (!trimmed) {
        setTypeError("Please enter a room type name");

        return;
      }
      if (
        roomTypesList.some((t) => t.toLowerCase() === trimmed.toLowerCase())
      ) {
        setTypeError(`"${trimmed}" already exists`);

        return;
      }

      try {
        const res = await server_post_json(create_room_type, {
          roomType: trimmed,
        });
        if (res?.data?.success) {
          setRoomTypesList((prev) => [...prev, trimmed]);
          setFormData((prev) => ({ ...prev, roomType: trimmed }));
          setNewRoomType("");
          setIsAddingRoomType(false);
          showToast("Room type added", "success");
        } else {
          const msg = res?.data?.message || "Failed to add room type";
          setTypeError(msg);
          showToast(msg, "error");
        }
      } catch (err: unknown) {
        if (normalizeApiError(err).kind === "cancelled") return;
        reportActionError(err);
        setFormErrors((prev) => ({
          ...prev,
          ...getApiFieldErrors(err, Object.keys(formData)),
        }));

        const msg = getApiErrorMessage(err, "Error adding room type");
        setTypeError(msg);
        showToast(
          getApiErrorMessage(
            err,
            "Unable to complete this request. Please try again.",
          ),
          "error",
        );
      }
    });
  };

  const handleDeleteRoomType = async (type: string, e: React.MouseEvent) => {
    return runAction("handleDeleteRoomType", async () => {
      e.stopPropagation();
      if (DEFAULT_ROOM_TYPES.includes(type)) {
        setTypeError("Cannot delete default room types");

        return;
      }
      try {
        const res = await server_post_json(delete_room_type, {
          roomType: type,
        });
        if (res?.data?.success) {
          setRoomTypesList((prev) => prev.filter((t) => t !== type));
          if (formData.roomType === type) {
            setFormData((prev) => ({
              ...prev,
              roomType: DEFAULT_ROOM_TYPES[0],
            }));
          }
          showToast("Room type deleted", "success");
        }
      } catch (err: unknown) {
        if (normalizeApiError(err).kind === "cancelled") return;
        reportActionError(err);
        setFormErrors((prev) => ({
          ...prev,
          ...getApiFieldErrors(err, Object.keys(formData)),
        }));

        showToast(
          getApiErrorMessage(
            err,
            "Unable to complete this request. Please try again.",
          ),
          "error",
        );
      }
    });
  };

  // ─── Amenity CRUD ─────────────────────────────────────────────────────────

  const handleAddAmenity = async () => {
    return runAction("handleAddAmenity", async () => {
      const trimmed = newAmenity.trim();
      if (!trimmed) {
        setAmenityError("Please enter an amenity name");

        return;
      }
      if (
        amenitiesList.some((a) => a.toLowerCase() === trimmed.toLowerCase())
      ) {
        setAmenityError(`"${trimmed}" already exists`);

        return;
      }

      try {
        const res = await server_post_json(create_amenity, {
          amenity: trimmed,
        });
        if (res?.data?.success) {
          setAmenitiesList((prev) => [...prev, trimmed]);
          toggleAmenity(trimmed);
          setNewAmenity("");
          setIsAddingAmenity(false);
          showToast("Amenity added", "success");
        } else {
          const msg = res?.data?.message || "Failed to add amenity";
          setAmenityError(msg);
          showToast(msg, "error");
        }
      } catch (err: unknown) {
        if (normalizeApiError(err).kind === "cancelled") return;
        reportActionError(err);
        setFormErrors((prev) => ({
          ...prev,
          ...getApiFieldErrors(err, Object.keys(formData)),
        }));

        const msg = getApiErrorMessage(err, "Error adding amenity");
        setAmenityError(msg);
        showToast(
          getApiErrorMessage(
            err,
            "Unable to complete this request. Please try again.",
          ),
          "error",
        );
      }
    });
  };

  const handleDeleteAmenity = async (amenity: string, e: React.MouseEvent) => {
    return runAction("handleDeleteAmenity", async () => {
      e.stopPropagation();
      if (DEFAULT_AMENITIES.includes(amenity)) {
        setAmenityError("Cannot delete default amenities");

        return;
      }
      try {
        const res = await server_post_json(delete_amenity, { amenity });
        if (res?.data?.success) {
          setAmenitiesList((prev) => prev.filter((a) => a !== amenity));
          setFormData((prev) => ({
            ...prev,
            amenities: prev.amenities.filter((a) => a !== amenity),
          }));
          showToast("Amenity deleted", "success");
        }
      } catch (err: unknown) {
        if (normalizeApiError(err).kind === "cancelled") return;
        reportActionError(err);
        setFormErrors((prev) => ({
          ...prev,
          ...getApiFieldErrors(err, Object.keys(formData)),
        }));

        showToast(
          getApiErrorMessage(
            err,
            "Unable to complete this request. Please try again.",
          ),
          "error",
        );
      }
    });
  };

  // ─── Submit (Create or Update) ────────────────────────────────────────────

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
  
    return runAction("handleSubmit", async () => {
      e.preventDefault();
  
      const errors: Record<string, string> = {};
  
      // Normalize room number
      const normalizedRoomNumber = String(formData.roomNumber || "")
        .trim()
        .toUpperCase();
  
      // Room number validation
      if (!normalizedRoomNumber) {
        errors.roomNumber = "Room number is required";
      } else if (
        !/^[A-Z0-9]+(?:[-/][A-Z0-9]+)*$/.test(normalizedRoomNumber)
      ) {
        errors.roomNumber =
          "Use letters, numbers, hyphens or slashes only";
      }
  
      if (!formData.roomType) {
        errors.roomType = "Room type is required";
      }
  
      if (formData.floor === "" || formData.floor == null) {
        errors.floor = "Floor is required";
      } else if (Number(formData.floor) < 0) {
        errors.floor = "Floor cannot be negative";
      }
  
      if (formData.capacity === "" || formData.capacity == null) {
        errors.capacity = "Capacity is required";
      } else if (Number(formData.capacity) < 0) {
        errors.capacity = "Capacity cannot be negative";
      }
  
      if (
        formData.rentPerNight === "" ||
        formData.rentPerNight == null
      ) {
        errors.rentPerNight = "Rent per night is required";
      } else if (Number(formData.rentPerNight) < 50) {
        errors.rentPerNight = "Minimum ₹50 required";
      }
  
      if (formData.hourlyRate !== "" && formData.hourlyRate != null) {
        const hr = Number(formData.hourlyRate);
  
        if (isNaN(hr) || hr < 0) {
          errors.hourlyRate = "Invalid hourly rate";
        } else if (
          hr > 0 &&
          formData.rentPerNight &&
          hr > Number(formData.rentPerNight)
        ) {
          errors.hourlyRate =
            "Hourly rate should be less than nightly rate";
        }
      }
  
      if (!formData.status) {
        errors.status = "Status is required";
      }
  
      // Prevent status change when room has active booking (edit only)
      if (
        isEditMode &&
        selectedRoom &&
        hasActiveBooking(selectedRoom) &&
        formData.status !== selectedRoom.status
      ) {
        errors.status =
          "Cannot change room status while it has an active booking. Cancel or check-out the booking first.";
      }
  
      if (Object.keys(errors).length > 0) {
        setFormErrors(errors);
        return;
      }
  
      try {
        setIsSubmitting(true);
        setFormErrors({});
  
        const branchId = localStorage.getItem("branch-id");
  
        const hourlyRateValue =
          formData.hourlyRate === "" ||
          formData.hourlyRate == null ||
          Number(formData.hourlyRate) === 0
            ? null
            : Number(formData.hourlyRate);
  
        const payload: Record<string, unknown> = {
          roomNumber: normalizedRoomNumber,
          roomType: formData.roomType,
          floor: parseInt(String(formData.floor)),
          capacity: parseInt(String(formData.capacity)),
          rentPerNight: parseFloat(String(formData.rentPerNight)),
          hourlyRate: hourlyRateValue,
          status: formData.status,
          amenities: formData.amenities,
          description: formData.description || "",
          notes: formData.notes || "",
          branch_id: branchId,
          hotel_id: localStorage.getItem("hotel-id"),
        };
  
        // Edit mode: send room_id so backend performs UPDATE
        if (isEditMode && roomId) {
          payload.room_id = roomId;
        }
  
        const response = await server_post_json(
          create_update_room,
          payload,
        );
  
        if (response?.data?.success) {
          showToast(
            isEditMode
              ? "Room updated successfully!"
              : "Room created successfully!",
            "success",
          );
  
          scheduleTimeout(
            () => navigate({ to: "/app/rooms" }),
            800,
          );
        } else {
          const msg = response?.data?.message || "Operation failed";
  
          setFormErrors({ apiError: msg });
          showToast(msg, "error");
        }
      } catch (err: unknown) {
        if (normalizeApiError(err).kind === "cancelled") return;
  
        reportActionError(err);
  
        setFormErrors((prev) => ({
          ...prev,
          ...getApiFieldErrors(err, Object.keys(formData)),
        }));
  
        const msg = getApiErrorMessage(err, "Error saving room");
  
        setFormErrors({ apiError: msg });
  
        showToast(
          getApiErrorMessage(
            err,
            "Unable to complete this request. Please try again.",
          ),
          "error",
        );
      } finally {
        setIsSubmitting(false);
      }
    });
  };
  

  // ─── Access Denied ────────────────────────────────────────────────────────

  if (!hasAccess) {
    return (
      <div className="mx-auto max-w-3xl py-16 text-center">
        <div className="bg-card rounded-2xl border shadow-sm p-10">
          <Bed className="w-16 h-16 text-muted-foreground/40 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-foreground">
            Access Denied
          </h2>
          <p className="text-muted-foreground mt-2">
            You don't have permission to {isEditMode ? "edit" : "create"} rooms.
          </p>
          <button
            onClick={() => navigate({ to: "/app/rooms" })}
            className="mt-6 inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Rooms
          </button>
        </div>
      </div>
    );
  }

  // ─── Loading room for edit ────────────────────────────────────────────────

  if (isEditMode && loadingRoom) {
    return (
      <div className="mx-auto max-w-4xl py-16">
        <div className="animate-pulse space-y-6">
          <div className="h-8 bg-gray-200 rounded w-48" />
          <div className="h-40 bg-gray-200 rounded-2xl" />
          <div className="h-32 bg-gray-200 rounded-2xl" />
          <div className="h-32 bg-gray-200 rounded-2xl" />
        </div>
      </div>
    );
  }

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="mx-auto">
      <ApiErrorAlert error={actionError} />

      {/* Toast */}
      {toast.show && (
        <div
          className={`fixed top-4 right-4 z-50 p-4 rounded-xl shadow-lg flex items-center gap-3 min-w-[280px] max-w-[90vw] border ${
            toast.type === "success"
              ? "bg-green-50 border-green-200"
              : toast.type === "warning"
                ? "bg-yellow-50 border-yellow-200"
                : "bg-red-50 border-red-200"
          }`}
        >
          <div
            className={`p-1.5 rounded-full ${
              toast.type === "success"
                ? "bg-green-100"
                : toast.type === "warning"
                  ? "bg-yellow-100"
                  : "bg-red-100"
            }`}
          >
            {toast.type === "success" ? (
              <Check className="w-4 h-4 text-green-600" />
            ) : toast.type === "warning" ? (
              <AlertTriangle className="w-4 h-4 text-yellow-600" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600" />
            )}
          </div>
          <span className="text-sm font-medium flex-1">{toast.message}</span>
          <button
            onClick={() =>
              setToast({ show: false, message: "", type: "success" })
            }
          >
            <X className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div className="flex items-start gap-4">
          <button
            onClick={() => navigate({ to: "/app/rooms" })}
            className="mt-1 p-2 rounded-lg border border-border hover:bg-muted transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {isEditMode ? "Edit Room" : "Add New Room"}
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              {isEditMode
                ? `Update details for Room #${formData.roomNumber || "..."}`
                : "Create a new room for your hotel branch"}
            </p>
          </div>
        </div>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-6">
        <ApiErrorAlert error={actionError} />

        {/* API Error Banner */}
        {(formErrors.apiError || typeError || amenityError) && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
            <div className="flex-1 text-sm text-red-700 font-medium">
              {formErrors.apiError || typeError || amenityError}
            </div>
            <button
              type="button"
              onClick={() => {
                setFormErrors({});
                setTypeError("");
                setAmenityError("");
              }}
            >
              <X className="w-4 h-4 text-red-400" />
            </button>
          </div>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 w-full">
          {/* Basic Info */}
          <div className="w-full bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-border bg-muted/30">
              <h2 className="font-semibold flex items-center gap-2">
                <Home className="w-4 h-4 text-primary" />
                Basic Information
              </h2>
            </div>

            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-5">
              {/* Room Number */}
              <div>
                <label className="block text-sm font-medium mb-1.5">
                  Room Number <span className="text-red-500">*</span>
                </label>

                <input
                  type="text"
                  name="roomNumber"
                  value={formData.roomNumber}
                  onChange={handleInputChange}
                  placeholder="e.g. 101"
                  className={`w-full px-3.5 py-2.5 rounded-xl border bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 transition ${
                    formErrors.roomNumber ? "border-red-500" : "border-border"
                  }`}
                />

                {formErrors.roomNumber && (
                  <p className="text-xs text-red-500 mt-1">
                    {formErrors.roomNumber}
                  </p>
                )}
              </div>

              {/* Room Type */}
              <div>
                <label className="block text-sm font-medium mb-1.5">
                  Room Type <span className="text-red-500">*</span>
                </label>

                {/* Select / Add Input */}
                <div className="w-full">
                  {isAddingRoomType ? (
                    <div className="flex gap-2 w-full">
                      <input
                        type="text"
                        value={newRoomType}
                        onChange={(e) => setNewRoomType(e.target.value)}
                        placeholder="New type name"
                        className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-border focus:outline-none focus:ring-2 focus:ring-primary/30"
                      />

                      <button
                        type="button"
                        onClick={handleAddRoomType}
                        className="px-4 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-medium flex-shrink-0"
                        disabled={isActionPending("handleAddRoomType")}
                        aria-busy={isActionPending("handleAddRoomType")}
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <select
                      name="roomType"
                      value={formData.roomType}
                      onChange={handleInputChange}
                      disabled={loadingTypes}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
                    >
                      {loadingTypes ? (
                        <option>Loading...</option>
                      ) : (
                        roomTypesList.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))
                      )}
                    </select>
                  )}
                </div>

                {/* Add / Close / Manage */}
                <div className="flex items-center gap-2 mt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingRoomType((v) => !v);
                      setNewRoomType("");
                      setTypeError("");
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-border rounded-lg hover:bg-muted text-xs font-medium"
                    title={isAddingRoomType ? "Close" : "Add new type"}
                  >
                    {isAddingRoomType ? (
                      <>
                        <X className="w-3.5 h-3.5" />
                        Close
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        Add New Type
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsManagingTypes((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-border rounded-lg hover:bg-muted text-xs font-medium"
                    title="Manage types"
                  >
                    <X className="w-3.5 h-3.5" />
                    Manage
                  </button>
                </div>

                {/* Manage Types */}
                {isManagingTypes && (
                  <div className="mt-2 flex flex-wrap gap-2 p-2 bg-muted/40 rounded-xl border">
                    {roomTypesList.map((type) => (
                      <span
                        key={type}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-background border rounded-lg text-xs"
                      >
                        {type}

                        {!DEFAULT_ROOM_TYPES.includes(type) && (
                          <button
                            type="button"
                            onClick={(e) => handleDeleteRoomType(type, e)}
                            className="text-red-500 hover:text-red-700"
                            disabled={isActionPending("handleDeleteRoomType")}
                            aria-busy={isActionPending("handleDeleteRoomType")}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                )}

                {formErrors.roomType && (
                  <p className="text-xs text-red-500 mt-1">
                    {formErrors.roomType}
                  </p>
                )}
              </div>

              {/* Floor */}
              <div>
                <label className="block text-sm font-medium mb-1.5">
                  Floor <span className="text-red-500">*</span>
                </label>

                <input
                  type="number"
                  name="floor"
                  value={formData.floor}
                  onChange={handleInputChange}
                  min={0}
                  placeholder="e.g. 1"
                  className={`w-full px-3.5 py-2.5 rounded-xl border bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 ${
                    formErrors.floor ? "border-red-500" : "border-border"
                  }`}
                />

                {formErrors.floor && (
                  <p className="text-xs text-red-500 mt-1">
                    {formErrors.floor}
                  </p>
                )}
              </div>

              {/* Capacity */}
              <div>
                <label className="block text-sm font-medium mb-1.5">
                  Capacity <span className="text-red-500">*</span>
                </label>

                <div className="relative">
                  <Users className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />

                  <input
                    type="number"
                    name="capacity"
                    value={formData.capacity}
                    onChange={handleInputChange}
                    min={0}
                    placeholder="e.g. 2"
                    className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl border bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 ${
                      formErrors.capacity ? "border-red-500" : "border-border"
                    }`}
                  />
                </div>

                {formErrors.capacity && (
                  <p className="text-xs text-red-500 mt-1">
                    {formErrors.capacity}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Pricing */}
          <div className="w-full bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-border bg-muted/30">
              <h2 className="font-semibold flex items-center gap-2">
                <IndianRupee className="w-4 h-4 text-primary" />
                Pricing
              </h2>
            </div>

            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-5">
              {/* Rent Per Night */}
              <div>
                <label className="block text-sm font-medium mb-1.5">
                  Rent Per Night (₹) <span className="text-red-500">*</span>
                </label>

                <input
                  type="number"
                  name="rentPerNight"
                  value={formData.rentPerNight}
                  onChange={handleInputChange}
                  min={50}
                  step={1}
                  placeholder="e.g. 2500"
                  className={`w-full px-3.5 py-2.5 rounded-xl border bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 ${
                    formErrors.rentPerNight ? "border-red-500" : "border-border"
                  }`}
                />

                {formErrors.rentPerNight && (
                  <p className="text-xs text-red-500 mt-1">
                    {formErrors.rentPerNight}
                  </p>
                )}
              </div>

              {/* Hourly Rate */}
              <div>
                <label className="block text-sm font-medium mb-1.5 flex items-center gap-1.5">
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
                  min={0}
                  step={1}
                  placeholder="Leave empty to disable"
                  className={`w-full px-3.5 py-2.5 rounded-xl border bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 ${
                    formErrors.hourlyRate ? "border-red-500" : "border-border"
                  }`}
                />

                {formErrors.hourlyRate ? (
                  <p className="text-xs text-red-500 mt-1">
                    {formErrors.hourlyRate}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground mt-1">
                    Enables hourly bookings for this room
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 w-full">
          {/* Status */}
          <div className="w-full bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-border bg-muted/30">
              <h2 className="font-semibold">Status</h2>
            </div>

            <div className="p-6">
              <div className="flex flex-wrap gap-3">
                {roomStatuses.map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setFormData((prev) => ({ ...prev, status }))}
                    disabled={isEditMode && hasActiveBooking(selectedRoom)}
                    className={`px-4 py-2 rounded-xl text-sm font-medium border transition-all ${
                      formData.status === status
                        ? status === "AVAILABLE"
                          ? "bg-green-500/10 text-green-700 border-green-300"
                          : status === "OCCUPIED"
                            ? "bg-primary/10 text-primary border-primary/30"
                            : "bg-yellow-500/10 text-yellow-700 border-yellow-300"
                        : "bg-muted/40 text-muted-foreground border-border hover:bg-muted"
                    } ${
                      isEditMode && hasActiveBooking(selectedRoom)
                        ? "opacity-50 cursor-not-allowed"
                        : ""
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>

              {isEditMode && hasActiveBooking(selectedRoom) && (
                <p className="mt-3 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5 flex items-start gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                  <span>
                    Status change disabled — this room has an active booking
                    {selectedRoom?.bookingNumber
                      ? ` (${selectedRoom.bookingNumber})`
                      : ""}
                    . Cancel or check-out the booking first.
                  </span>
                </p>
              )}

              {formErrors.status && (
                <p className="text-xs text-red-500 mt-2">{formErrors.status}</p>
              )}
            </div>
          </div>

          {/* Amenities */}
          <div className="w-full bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-border bg-muted/30 flex items-center justify-between">
              <h2 className="font-semibold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-primary" />
                Amenities
              </h2>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingAmenity((v) => !v);
                    setAmenityError("");
                  }}
                  className="text-xs text-primary flex items-center gap-1 font-medium"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>

                <button
                  type="button"
                  onClick={() => setIsManagingAmenities((v) => !v)}
                  className="text-xs text-red-500 flex items-center gap-1 font-medium"
                >
                  Manage
                </button>
              </div>
            </div>

            <div className="p-6">
              {isAddingAmenity && (
                <div className="flex gap-2 mb-4">
                  <input
                    type="text"
                    value={newAmenity}
                    onChange={(e) => setNewAmenity(e.target.value)}
                    placeholder="New amenity name"
                    className="flex-1 px-3.5 py-2 rounded-xl border border-border focus:outline-none focus:ring-2 focus:ring-primary/30 text-sm"
                  />

                  <button
                    type="button"
                    onClick={handleAddAmenity}
                    className="px-3 py-2 bg-primary text-primary-foreground rounded-xl text-sm"
                    disabled={isActionPending("handleAddAmenity")}
                    aria-busy={isActionPending("handleAddAmenity")}
                  >
                    Save
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingAmenity(false);
                      setAmenityError("");
                    }}
                    className="px-3 py-2 bg-muted rounded-xl text-sm"
                  >
                    Cancel
                  </button>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {loadingAmenities ? (
                  <p className="text-sm text-muted-foreground">
                    Loading amenities...
                  </p>
                ) : (
                  amenitiesList.map((amenity) => {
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
                        className={`px-3.5 py-2 rounded-xl text-sm flex items-center gap-2 border transition-all ${
                          isSelected
                            ? "bg-primary/10 text-primary border-primary/25"
                            : "bg-muted/30 text-muted-foreground border-border hover:bg-muted"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />

                        {option?.label || amenity}

                        {!isDefault && isManagingAmenities && (
                          <span
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteAmenity(amenity, e);
                            }}
                            className="ml-1 text-red-500 hover:text-red-700"
                          >
                            <X className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 w-full">
          {/* Description */}
          <div className="w-full bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-border bg-muted/30">
              <h2 className="font-semibold">Description</h2>
            </div>

            <div className="p-6">
              <label className="block text-sm font-medium mb-1.5">
                Room Description
              </label>

              <textarea
                name="description"
                value={formData.description}
                onChange={handleInputChange}
                rows={5}
                placeholder="Describe the room, view, special features..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none"
              />
            </div>
          </div>

          {/* Internal Notes */}
          <div className="w-full bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-border bg-muted/30">
              ₹<h2 className="font-semibold">Internal Notes</h2>
            </div>

            <div className="p-6">
              <label className="block text-sm font-medium mb-1.5">
                Staff Notes
              </label>

              <textarea
                name="notes"
                value={formData.notes}
                onChange={handleInputChange}
                rows={5}
                placeholder="Staff-only notes..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none"
              />
            </div>
          </div>
        </div>
        {/* Actions */}
        <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate({ to: "/app/rooms" })}
            className="flex-1 sm:flex-none px-6 py-3 rounded-xl border border-border bg-background hover:bg-muted font-medium transition"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting || isActionPending("handleSubmit")}
            className="flex-1 sm:flex-none px-8 py-3 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-medium flex items-center justify-center gap-2 disabled:opacity-70 transition shadow-sm"
          >
            {isSubmitting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                {isEditMode ? "Updating Room..." : "Creating Room..."}
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                {isEditMode ? "Update Room" : "Create Room"}
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
