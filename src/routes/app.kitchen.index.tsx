import { useReadCacheRefresh } from "@/hooks/useReadCacheRefresh";
import { getPageCache, setPageCache } from "@/lib/read-cache";
import { ApiErrorAlert } from "@/components/ApiErrorAlert";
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
// src/domains/hotel-admin/kitchen/index.tsx

import {
  booking_list,
  create_kitchen_order,
  create_update_menu_category,
  create_update_menu_item,
  delete_menu_category,
  delete_menu_item,
  get_kitchen_order_details,
  get_kitchen_order_list,
  get_menu_category_list,
  get_menu_item_list,
  kitchen_dashboard_summary,
  room_list,
  server_post_json,
  update_kitchen_order_status,
} from "@/services/Serviceconnection";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertCircle,
  Bed,
  Calendar,
  Check,
  ChefHat,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit,
  Eye,
  FolderOpen,
  ListChecks,
  Lock,
  MinusCircle,
  Plus,
  PlusCircle,
  RefreshCw,
  Save,
  Search,
  ShoppingBag,
  Trash2,
  TrendingUp,
  User,
  Users,
  Utensils,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/app/kitchen/")({
  component: RouteComponent,
});

// ─── Types ──────────────────────────────────────────────────────────────────

interface KitchenOrder {
  order_id: string;
  orderNumber: string;
  orderType: "ROOM_ORDER" | "RESTAURANT_ORDER";
  booking_id?: string;
  room_id?: string;
  customer_id?: string;
  tableNumber?: string;
  items: KitchenOrderItem[];
  quantity: number;
  totalAmount: number;
  orderStatus: "PENDING" | "PREPARING" | "READY" | "DELIVERED" | "CANCELLED";
  notes?: string;
  createdAt: string;
  updatedAt: string;
  booking?: { bookingNumber: string; bookingStatus: string };
  room?: { roomNumber: string; roomType: string };
  customer?: { name: string; mobile: string };
}

interface KitchenOrderItem {
  menuItemId: string;
  itemName: string;
  itemCode: string;
  price: number;
  quantity: number;
  subtotal: number;
}

interface KitchenRoom {
  bookingId?: string;
  booking_id?: string;
  booking_number?: string;
  bookingStatus?: string;
  customerId?: string;
  customer_id?: string;
  _id?: string;
  room_id?: string;
  roomNumber?: string;
  roomType?: string;
  status?: string;
  bookingNumber?: string;
}

interface MenuCategory {
  _id?: string;
  category_id: string;
  categoryName: string;
  description: string;
  isActive: boolean;
}

interface MenuItem {
  _id?: string;
  menu_item_id: string;
  itemName: string;
  itemCode: string;
  price: number;
  stock: number;
  description: string;
  image: string;
  isAvailable: boolean;
  isActive: boolean;
  category?: { category_id: string; categoryName: string };
}
interface DashboardSummary {
  totalOrders: number;
  pendingOrders: number;
  preparingOrders: number;
  readyOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  todayRevenue: number;
  todayOrders: number;
  kitchenRevenue: number;

  billingCycle?: {
    date?: string;
    start?: string;
    end?: string;
    cutoffTime?: string;
  };
}
interface ToastState {
  show: boolean;
  message: string;
  type: "success" | "error" | "info";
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

// ─── Constants ──────────────────────────────────────────────────────────────

const ORDER_STATUSES = [
  {
    value: "PENDING",
    label: "Pending",
    color: "bg-yellow-500/10 text-yellow-600",
    icon: Clock,
  },
  {
    value: "PREPARING",
    label: "Preparing",
    color: "bg-blue-500/10 text-blue-600",
    icon: ChefHat,
  },
  {
    value: "READY",
    label: "Ready",
    color: "bg-green-500/10 text-green-600",
    icon: Check,
  },
  {
    value: "DELIVERED",
    label: "Delivered",
    color: "bg-gray-500/10 text-gray-600",
    icon: ShoppingBag,
  },
  {
    value: "CANCELLED",
    label: "Cancelled",
    color: "bg-red-500/10 text-red-600",
    icon: X,
  },
];

const ORDER_TYPES = [
  { value: "ROOM_ORDER", label: "Room Order" },
  { value: "RESTAURANT_ORDER", label: "Restaurant Order" },
];

// ─── Main Component ──────────────────────────────────────────────────────────

function RouteComponent() {
  const scheduleTimeout = useSafeTimeout();
  const showToast = useCallback(
    (message: string, type: "success" | "error" | "info" = "success") => {
      setToast({ show: true, message, type });
      scheduleTimeout(
        () => setToast({ show: false, message: "", type: "success" }),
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
  const createDefaultCategory = useLatestCallback(async () => {
    return runAction("createDefaultCategory", async () => {
      try {
        const branchId = localStorage.getItem("branch-id");
        const user = JSON.parse(localStorage.getItem("hotel-user") || "{}");
        const hotelId = localStorage.getItem("hotel-id");

        const payload: Record<string, unknown> = {
          categoryName: "Main Menu",
          description: "Default menu category",
          isActive: true,
        };

        if (branchId) payload.branch_id = branchId;
        if (hotelId) payload.hotel_id = hotelId;

        const response = await server_post_json(
          create_update_menu_category,
          payload,
        );

        if (response?.data?.success) {
          await fetchCategories(); // Refresh categories
        }
      } catch (error) {
        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);

        logClientError("Dashboard operation failed", error);
      }
    });
  });

  // ─── State ──────────────────────────────────────────────────────────────────

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [orders, setOrders] = useState<KitchenOrder[]>([]);

  const [searchTerm, setSearchTerm] = useState<string>("");
  const [selectedOrder, setSelectedOrder] = useState<KitchenOrder | null>(null);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState<boolean>(false);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [typeFilter, setTypeFilter] = useState<string>("ALL");
  const [dashboardData, setDashboardData] = useState<DashboardSummary | null>(
    null,
  );
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState>({
    show: false,
    message: "",
    type: "success",
  });
  const [activeTab, setActiveTab] = useState<"orders" | "menu" | "create">(
    "orders",
  );
  const [selectedRoomBooking, setSelectedRoomBooking] = useState<{
    bookingId: string;
    bookingNumber: string;
  } | null>(null);
  // ─── Menu State ────────────────────────────────────────────────────────────

  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [isCategoryModalOpen, setIsCategoryModalOpen] =
    useState<boolean>(false);
  const [isMenuItemModalOpen, setIsMenuItemModalOpen] =
    useState<boolean>(false);
  const [categoryModalMode, setCategoryModalMode] = useState<"create" | "edit">(
    "create",
  );
  const [menuItemModalMode, setMenuItemModalMode] = useState<"create" | "edit">(
    "create",
  );
  const [selectedCategoryData, setSelectedCategoryData] =
    useState<MenuCategory | null>(null);
  const [selectedMenuItemData, setSelectedMenuItemData] =
    useState<MenuItem | null>(null);
  const [rooms, setRooms] = useState<KitchenRoom[]>([]);
  const [categoryForm, setCategoryForm] = useState({
    categoryName: "",
    description: "",
    isActive: true,
  });
  const [menuItemForm, setMenuItemForm] = useState({
    itemName: "",
    itemCode: "",
    price: "",
    stock: "",
    description: "",
    isAvailable: true,
    isActive: true,
    categoryId: "",
  });

  // ─── Create Order State ───────────────────────────────────────────────────

  const [isCreateOrderModalOpen, setIsCreateOrderModalOpen] =
    useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isCreateOrderModalOpen) {
      setFormError(null);
    }
  }, [isCreateOrderModalOpen]);

  const [orderForm, setOrderForm] = useState({
    orderType: "ROOM_ORDER",
    bookingId: "",
    roomId: "",
    customerId: "",
    tableNumber: "",
    notes: "",
    items: [] as { menuItemId: string; quantity: number; price: number }[],
  });
  const [selectedMenuItems, setSelectedMenuItems] = useState<
    { menuItemId: string; quantity: number; price: number }[]
  >([]);
  const [totalAmount, setTotalAmount] = useState<number>(0);

  // ─── Permissions ──────────────────────────────────────────────────────────

  const canViewKitchen = hasPermission("view_kitchen");
  const canManageKitchen = hasPermission("manage_kitchen");

  // ─── Fetch Dashboard ─────────────────────────────────────────────────────

  const fetchDashboard = useCallback(
    async (isRefresh: boolean = false, background = false) => {
      const request = startRequest("fetchDashboard");
      clearActionError();

      if (!canViewKitchen) return;

      const branchId = localStorage.getItem("branch-id");

      if (!branchId) return;

      const now = new Date();

      const cycleDateKey = (() => {
        const cycleDate = new Date(now);

        const cutoff = new Date(cycleDate);
        cutoff.setHours(10, 0, 0, 0);

        if (cycleDate < cutoff) {
          cycleDate.setDate(cycleDate.getDate() - 1);
        }

        const year = cycleDate.getFullYear();
        const month = String(cycleDate.getMonth() + 1).padStart(2, "0");
        const day = String(cycleDate.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
      })();

      const cacheKey = `kitchen-dashboard-cache-${branchId}-${cycleDateKey}`;

      try {
        // ⚡ Load cache instantly
        if (!isRefresh) {
          try {
            const cachedRaw = getPageCache(cacheKey);

            if (cachedRaw) {
              const cached = JSON.parse(cachedRaw);

              if (cached) {
                setDashboardData(cached);
              }
            }
          } catch (cacheError) {
            if (!request.isCurrent()) return;

            logClientError("Dashboard operation failed", cacheError);
          }
        }

        const payload = {
          branch_id: branchId,
        };

        const response = await server_post_json(
          kitchen_dashboard_summary,
          payload,
          { signal: request.signal, cache: isRefresh ? "reload" : "default" },
        );
        if (!request.isCurrent()) return;

        if (response?.data?.success) {
          const dashboard = response.data.data;

          // Update state
          setDashboardData(dashboard);

          // 💾 Save cache
          try {
            setPageCache(cacheKey, JSON.stringify(dashboard));
          } catch (cacheError) {
            if (!request.isCurrent()) return;

            logClientError("Dashboard operation failed", cacheError);
          }
        }
      } catch (error) {
        if (!request.isCurrent()) return;

        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);

        logClientError("Dashboard operation failed", error);

        // Cache already visible → don't show unnecessary error
        if (!getPageCache(cacheKey)) {
          showToast(
            getApiErrorMessage(
              error,
              "Unable to complete this request. Please try again.",
            ),
            "error",
          );
        }
      }
    },
    [
      canViewKitchen,
      reportActionError,
      startRequest,
      showToast,
      clearActionError,
    ],
  );
  // ─── Fetch Rooms (with session cache) ─────────────────────────────────────

  const fetchRooms = useCallback(
    async (isRefresh: boolean = false, background = false) => {
      const request = startRequest("fetchRooms");
      clearActionError();

      const branchId = localStorage.getItem("branch-id");
      if (!branchId) return;

      const cacheKey = `kitchen-rooms-cache-${branchId}`;

      try {
        // 1. Load from cache instantly
        if (!isRefresh) {
          try {
            const cachedRaw = getPageCache(cacheKey);
            if (cachedRaw) {
              const cached = JSON.parse(cachedRaw);
              if (Array.isArray(cached)) {
                setRooms(cached);
              }
            }
          } catch (e) {
            if (!request.isCurrent()) return;

            logClientError("Dashboard operation failed", e);
          }
        }

        // 2. Fetch fresh data
        const payload: Record<string, unknown> = { branch_id: branchId };
        const response = await server_post_json(room_list, payload, {
          signal: request.signal,
          cache: isRefresh ? "reload" : "default",
        });
        if (!request.isCurrent()) return;

        if (response?.data?.success) {
          const allRooms: KitchenRoom[] = asArray(response.data.data?.rooms);
          // Keep only occupied rooms for kitchen orders
          const occupiedRooms = allRooms.filter(
            (room) => room.status === "OCCUPIED",
          );
          setRooms(occupiedRooms);

          // Save to cache
          try {
            setPageCache(cacheKey, JSON.stringify(occupiedRooms));
          } catch (e) {
            if (!request.isCurrent()) return;

            logClientError("Dashboard operation failed", e);
          }
        }
      } catch (error) {
        if (!request.isCurrent()) return;

        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);

        logClientError("Dashboard operation failed", error);
      }
    },
    [reportActionError, startRequest, clearActionError],
  );
  // Room change handler
  const handleRoomChange = (roomId: string) => {
    const selectedRoom = rooms.find(
      (r) => r.room_id === roomId || r._id === roomId,
    );

    setOrderForm((prev) => ({
      ...prev,
      roomId: roomId,
      bookingId: selectedRoom?.bookingId || selectedRoom?.booking_id || "",
      customerId: selectedRoom?.customerId || selectedRoom?.customer_id || "",
    }));

    const bId = selectedRoom?.bookingId || selectedRoom?.booking_id;
    if (bId) {
      setSelectedRoomBooking({
        bookingId: bId,
        bookingNumber:
          selectedRoom?.bookingNumber || selectedRoom?.booking_number || bId,
      });
    } else {
      setSelectedRoomBooking(null);
    }
  };

  // ─── Fetch Orders ────────────────────────────────────────────────────────

  const fetchOrders = useCallback(
    async (isRefresh: boolean = false, background = false) => {
      const request = startRequest("fetchOrders");
      clearActionError();

      if (!canViewKitchen) {
        setLoading(false);
        return;
      }

      const branchId = localStorage.getItem("branch-id");

      if (!branchId) {
        setLoading(false);
        return;
      }

      const cacheKey = `kitchen-orders-cache-${branchId}`;

      try {
        // ⚡ Show cached orders immediately
        if (!isRefresh) {
          try {
            const cachedRaw = getPageCache(cacheKey);

            if (cachedRaw) {
              const cachedOrders = JSON.parse(cachedRaw);

              if (Array.isArray(cachedOrders)) {
                setOrders(cachedOrders);
              }
            }
          } catch (cacheError) {
            if (!request.isCurrent()) return;

            logClientError("Dashboard operation failed", cacheError);
          }
        }

        if (isRefresh && !background) {
          setRefreshing(true);
        } else {
          // Set loading outside state updaters so a deferred updater cannot restart the loader.
          if (!background && !getPageCache(cacheKey)) setLoading(true);
        }

        const payload = {
          branch_id: branchId,
        };

        const response = await server_post_json(
          get_kitchen_order_list,
          payload,
          { signal: request.signal, cache: isRefresh ? "reload" : "default" },
        );
        if (!request.isCurrent()) return;

        if (response?.data?.success) {
          const orderData = asArray(response.data.data?.orders);

          // Update state
          setOrders(orderData);

          // 💾 Save latest data
          try {
            setPageCache(cacheKey, JSON.stringify(orderData));
          } catch (cacheError) {
            if (!request.isCurrent()) return;

            logClientError("Dashboard operation failed", cacheError);
          }
        } else {
          // Don't show error if cached data is already visible
          const hasCache = getPageCache(cacheKey);

          if (!hasCache) {
            showToast(
              response?.data?.message || "Failed to fetch kitchen orders",
              "error",
            );
          }
        }
      } catch (error) {
        if (!request.isCurrent()) return;

        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);

        logClientError("Dashboard operation failed", error);

        // Cached data is already visible, so don't
        // unnecessarily disturb the user with an error.
        const hasCache = getPageCache(cacheKey);

        if (!hasCache) {
          showToast(
            getApiErrorMessage(
              error,
              "Unable to complete this request. Please try again.",
            ),
            "error",
          );
        }
      } finally {
        if (request.isCurrent()) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [
      canViewKitchen,
      reportActionError,
      startRequest,
      showToast,
      clearActionError,
    ],
  );
  const masterGetData = useCallback(async () => {
    const request = startRequest("masterGetData");
    clearActionError();

    try {
      const branchId = localStorage.getItem("branch-id");
      const payload: Record<string, unknown> = {};
      if (branchId) payload.branch_id = branchId;

      // Booking list fetch
      const bookingResponse = await server_post_json(booking_list, payload, {
        signal: request.signal,
      });
      if (!request.isCurrent()) return;

      if (bookingResponse?.data?.success) {
        /* No additional action is required. */
      }

      // Room list fetch (sirf occupied)
      const roomResponse = await server_post_json(room_list, payload, {
        signal: request.signal,
      });
      if (!request.isCurrent()) return;

      if (roomResponse?.data?.success) {
        const allRooms: KitchenRoom[] = asArray(roomResponse.data.data?.rooms);
        const occupiedRooms = allRooms.filter(
          (room) => room.status === "OCCUPIED",
        );
        setRooms(occupiedRooms);
      }
    } catch (error) {
      if (!request.isCurrent()) return;

      if (normalizeApiError(error).kind === "cancelled") return;
      reportActionError(error);

      logClientError("Dashboard operation failed", error);
    }
  }, [reportActionError, startRequest, clearActionError]);
  // ─── Fetch Categories (with session cache) ────────────────────────────────

  const fetchCategories = useCallback(
    async (isRefresh: boolean = false, background = false) => {
      const request = startRequest("fetchCategories");
      clearActionError();

      const branchId = localStorage.getItem("branch-id");
      if (!branchId) return;

      const cacheKey = `kitchen-categories-cache-${branchId}`;

      try {
        // 1. Load from cache instantly
        if (!isRefresh) {
          try {
            const cachedRaw = getPageCache(cacheKey);
            if (cachedRaw) {
              const cached = JSON.parse(cachedRaw);
              if (Array.isArray(cached)) {
                setCategories(cached);
              }
            }
          } catch (e) {
            if (!request.isCurrent()) return;

            logClientError("Dashboard operation failed", e);
          }
        }

        // 2. Fetch fresh data
        const payload: Record<string, unknown> = { branch_id: branchId };
        const response = await server_post_json(
          get_menu_category_list,
          payload,
          { signal: request.signal, cache: isRefresh ? "reload" : "default" },
        );
        if (!request.isCurrent()) return;

        if (response?.data?.success) {
          const categoriesData = asArray(response.data.data?.categories);
          setCategories(categoriesData);

          // Save to cache
          try {
            setPageCache(cacheKey, JSON.stringify(categoriesData));
          } catch (e) {
            if (!request.isCurrent()) return;

            logClientError("Dashboard operation failed", e);
          }

          // Create default if empty
          if (categoriesData.length === 0) {
            await createDefaultCategory();
            if (!request.isCurrent()) return;
          }
        }
      } catch (error) {
        if (!request.isCurrent()) return;

        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);

        logClientError("Dashboard operation failed", error);
      }
    },
    [reportActionError, startRequest, createDefaultCategory, clearActionError],
  );

  // ─── Fetch Menu Items (with session cache) ────────────────────────────────

  const fetchMenuItems = useCallback(
    async (isRefresh: boolean = false, background = false) => {
      const request = startRequest("fetchMenuItems");
      clearActionError();

      const branchId = localStorage.getItem("branch-id");
      if (!branchId) return;

      const cacheKey = `kitchen-menuitems-cache-${branchId}${selectedCategory ? `-${selectedCategory}` : ""}`;

      try {
        // 1. Load from cache instantly
        if (!isRefresh) {
          try {
            const cachedRaw = getPageCache(cacheKey);
            if (cachedRaw) {
              const cached = JSON.parse(cachedRaw);
              if (Array.isArray(cached)) {
                setMenuItems(cached);
              }
            }
          } catch (e) {
            if (!request.isCurrent()) return;

            logClientError("Dashboard operation failed", e);
          }
        }

        // 2. Fetch fresh data
        const payload: Record<string, unknown> = { branch_id: branchId };
        if (selectedCategory) payload.category_id = selectedCategory;

        const response = await server_post_json(get_menu_item_list, payload, {
          signal: request.signal,
          cache: isRefresh ? "reload" : "default",
        });
        if (!request.isCurrent()) return;

        if (response?.data?.success) {
          const data = response.data.data;
          const items =
            data?.menuItems || data?.items || (Array.isArray(data) ? data : []);
          setMenuItems(items);

          // Save to cache
          try {
            setPageCache(cacheKey, JSON.stringify(items));
          } catch (e) {
            if (!request.isCurrent()) return;

            logClientError("Dashboard operation failed", e);
          }
        }
      } catch (error) {
        if (!request.isCurrent()) return;

        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);

        logClientError("Dashboard operation failed", error);
      }
    },
    [selectedCategory, reportActionError, startRequest, clearActionError],
  );
  useReadCacheRefresh(() => {
    fetchDashboard(false, true);
    fetchOrders(false, true);
    fetchRooms(false, true);
    fetchCategories(false, true);
    fetchMenuItems(false, true);
  });
  useEffect(() => {
    fetchDashboard();
    fetchOrders();
    fetchCategories();
    fetchMenuItems();
    fetchRooms();
  }, [
    fetchDashboard,
    fetchOrders,
    fetchCategories,
    fetchMenuItems,
    fetchRooms,
  ]);

  // ─── Filters ──────────────────────────────────────────────────────────────

  const filteredOrders = useMemo(() => {
    let filtered = orders;
    if (searchTerm) {
      const search = searchTerm.toLowerCase();
      filtered = filtered.filter(
        (order) =>
          order.orderNumber?.toLowerCase().includes(search) ||
          order.customer?.name?.toLowerCase().includes(search) ||
          order.room?.roomNumber?.toLowerCase().includes(search) ||
          order.items?.some((item) =>
            item.itemName?.toLowerCase().includes(search),
          ),
      );
    }
    if (statusFilter !== "ALL")
      filtered = filtered.filter((order) => order.orderStatus === statusFilter);
    if (typeFilter !== "ALL")
      filtered = filtered.filter((order) => order.orderType === typeFilter);
    return filtered;
  }, [searchTerm, statusFilter, typeFilter, orders]);

  // ─── Status Update ───────────────────────────────────────────────────────

  const handleStatusUpdate = async (order: KitchenOrder, newStatus: string) => {
    return runAction("handleStatusUpdate", async () => {
      if (order.orderStatus === newStatus) return;
      if (!canManageKitchen) {
        showToast("You do not have permission to update order status", "error");
        return;
      }
      try {
        const payload = { order_id: order.order_id, orderStatus: newStatus };
        const response = await server_post_json(
          update_kitchen_order_status,
          payload,
        );
        if (response?.data?.success) {
          showToast(`Order status updated to ${newStatus}`, "success");
          fetchOrders();
          fetchDashboard();
        } else {
          showToast(
            response?.data?.message || "Failed to update status",
            "error",
          );
        }
      } catch (error) {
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
      }
    });
  };

  // ─── View Order Details ─────────────────────────────────────────────────

  const openDetailsModal = async (order: KitchenOrder) => {
    const request = startRequest("openDetailsModal");

    try {
      const payload = { order_id: order.order_id };
      const response = await server_post_json(
        get_kitchen_order_details,
        payload,
        { signal: request.signal },
      );
      if (!request.isCurrent()) return;

      if (response?.data?.success) {
        setSelectedOrder(response.data.data);
        clearActionError();
        setIsDetailsModalOpen(true);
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
    }
  };

  // ─── Category CRUD ──────────────────────────────────────────────────────

  // ─── In handleCategorySubmit, make sure branch_id is sent ──────────────

  const handleCategorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    return runAction("handleCategorySubmit", async () => {
      e.preventDefault();
      if (!categoryForm.categoryName.trim()) {
        showToast("Category name is required", "error");
        return;
      }
      try {
        const branchId = localStorage.getItem("branch-id");
        const hotelId = localStorage.getItem("hotel-id");

        const payload: Record<string, unknown> = {
          category_id:
            categoryModalMode === "edit"
              ? selectedCategoryData?.category_id || selectedCategoryData?._id
              : undefined,
          categoryName: categoryForm.categoryName,
          description: categoryForm.description,
          isActive: categoryForm.isActive,
        };

        // 🔥 Always send branch_id and hotel_id
        if (branchId) payload.branch_id = branchId;
        if (hotelId) payload.hotel_id = hotelId;

        const response = await server_post_json(
          create_update_menu_category,
          payload,
        );

        if (response?.data?.success) {
          showToast(
            categoryModalMode === "edit"
              ? "Category updated!"
              : "Category created!",
            "success",
          );
          setIsCategoryModalOpen(false);
          setCategoryForm({
            categoryName: "",
            description: "",
            isActive: true,
          });
          await fetchCategories();
          await fetchMenuItems();
        } else {
          showToast(
            response?.data?.message || "Failed to save category",
            "error",
          );
        }
      } catch (error) {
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
      }
    });
  };
  const handleDeleteCategory = async (category: MenuCategory) => {
    return runAction("handleDeleteCategory", async () => {
      if (!confirm(`Delete "${category.categoryName}"?`)) return;
      try {
        const payload = {
          category_id: category.category_id || category._id,
        };
        const response = await server_post_json(delete_menu_category, payload);
        if (response?.data?.success) {
          showToast("Category deleted!", "success");
          fetchCategories();
          fetchMenuItems();
        } else {
          showToast(response?.data?.message || "Failed to delete", "error");
        }
      } catch (error) {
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
      }
    });
  };
  const generateItemCode = (itemName: string): string => {
    // 🔥 FIX: Check if itemName is valid
    if (!itemName || typeof itemName !== "string" || !itemName.trim()) {
      // Generate random code if no name
      const randomNum = Math.floor(1000 + Math.random() * 9000);
      return `ITEM${randomNum}`;
    }

    // Take first 3 letters of each word and make uppercase
    const words = itemName.trim().split(" ");
    const code = words
      .map((word) => word.substring(0, 3))
      .join("")
      .toUpperCase()
      .slice(0, 8);

    // Add random number to avoid duplicates
    const randomNum = Math.floor(10 + Math.random() * 90);
    return `${code}${randomNum}`;
  };
  useEffect(() => {
    if (
      menuItemForm.itemName &&
      menuItemForm.itemName.trim() &&
      !menuItemForm.itemCode
    ) {
      setMenuItemForm((prev) => ({
        ...prev,
        itemCode: generateItemCode(prev.itemName),
      }));
    }
  }, [menuItemForm.itemName, menuItemForm.itemCode]);
  // ─── Menu Item CRUD ─────────────────────────────────────────────────────

  const handleMenuItemSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    return runAction("handleMenuItemSubmit", async () => {
      e.preventDefault();
      if (!menuItemForm.itemName.trim()) {
        showToast("Item name is required", "error");
        return;
      }
      if (!menuItemForm.price || parseFloat(menuItemForm.price) < 0) {
        showToast("Valid price is required", "error");
        return;
      }
      if (!menuItemForm.categoryId) {
        showToast("Category is required", "error");
        return;
      }
      try {
        const branchId = localStorage.getItem("branch-id");
        const hotelId = localStorage.getItem("hotel-id");

        // 🔥 Auto generate item code if empty
        let itemCode = menuItemForm.itemCode;
        if (!itemCode && menuItemForm.itemName) {
          itemCode = generateItemCode(menuItemForm.itemName);
        }

        const payload: Record<string, unknown> = {
          menu_item_id:
            menuItemModalMode === "edit"
              ? selectedMenuItemData?.menu_item_id || selectedMenuItemData?._id
              : undefined,
          category_id: menuItemForm.categoryId,
          itemName: menuItemForm.itemName,
          itemCode: itemCode,
          price: parseFloat(menuItemForm.price),
          stock: parseInt(menuItemForm.stock) || 0,
          description: menuItemForm.description,
          isAvailable: menuItemForm.isAvailable,
          isActive: menuItemForm.isActive,
        };

        if (branchId) payload.branch_id = branchId;
        if (hotelId) payload.hotel_id = hotelId;

        const response = await server_post_json(
          create_update_menu_item,
          payload,
        );

        if (response?.data?.success) {
          showToast(
            menuItemModalMode === "edit"
              ? "Menu item updated!"
              : "Menu item created!",
            "success",
          );
          setIsMenuItemModalOpen(false);
          setMenuItemForm({
            itemName: "",
            itemCode: "",
            price: "",
            stock: "",
            description: "",
            isAvailable: true,
            isActive: true,
            categoryId: "",
          });
          await fetchMenuItems();
        } else {
          showToast(
            response?.data?.message || "Failed to save menu item",
            "error",
          );
        }
      } catch (error) {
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
      }
    });
  };
  const handleDeleteMenuItem = async (item: MenuItem) => {
    return runAction("handleDeleteMenuItem", async () => {
      if (!confirm(`Delete "${item.itemName}"?`)) return;
      try {
        const payload = {
          menu_item_id: item.menu_item_id || item._id,
        };
        const response = await server_post_json(delete_menu_item, payload);
        if (response?.data?.success) {
          showToast("Menu item deleted!", "success");
          fetchMenuItems();
        } else {
          showToast(response?.data?.message || "Failed to delete", "error");
        }
      } catch (error) {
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
      }
    });
  };

  // ─── Create Order ───────────────────────────────────────────────────────

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    return runAction("handleCreateOrder", async () => {
      e.preventDefault();
      setFormError(null);
      if (selectedMenuItems.length === 0) {
        showToast("Please add at least one item", "error");
        return;
      }

      if (orderForm.orderType === "ROOM_ORDER") {
        if (!orderForm.roomId) {
          showToast("Please select a room for Room Order", "error");
          return;
        }
        const selectedRoom = rooms.find(
          (r) => r.room_id === orderForm.roomId || r._id === orderForm.roomId,
        );
        if (
          selectedRoom &&
          selectedRoom.bookingStatus &&
          selectedRoom.bookingStatus !== "CHECKED_IN"
        ) {
          setFormError(
            "Please check in the customer before creating an order.",
          );
          return;
        }
      }

      if (
        orderForm.orderType === "RESTAURANT_ORDER" &&
        !orderForm.tableNumber
      ) {
        showToast("Please enter a table number for Restaurant Order", "error");
        return;
      }

      try {
        const payload: Record<string, unknown> = {
          orderType: orderForm.orderType,
          booking_id: orderForm.bookingId || undefined,
          room_id: orderForm.roomId || undefined,
          customer_id: orderForm.customerId || undefined,
          tableNumber: orderForm.tableNumber || undefined,
          notes: orderForm.notes || undefined,
          items: selectedMenuItems.map((item) => ({
            menu_item_id: item.menuItemId,
            quantity: item.quantity,
          })),
        };

        const branchId = localStorage.getItem("branch-id");
        const hotelId = localStorage.getItem("hotel-id");
        if (branchId) payload.branch_id = branchId;
        if (hotelId) payload.hotel_id = hotelId;

        const response = await server_post_json(create_kitchen_order, payload);
        if (response?.data?.success) {
          showToast("Order created successfully!", "success");
          setIsCreateOrderModalOpen(false);
          setSelectedMenuItems([]);
          setTotalAmount(0);
          setOrderForm({
            orderType: "ROOM_ORDER",
            bookingId: "",
            roomId: "",
            customerId: "",
            tableNumber: "",
            notes: "",
            items: [],
          });
          fetchOrders();
          fetchDashboard();
        } else {
          showToast(
            response?.data?.message || "Failed to create order",
            "error",
          );
        }
      } catch (error: unknown) {
        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);

        logClientError("Dashboard operation failed", error);
        const errorMsg = getApiErrorMessage(error, "Error creating order");
        showToast(
          getApiErrorMessage(
            error,
            "Unable to complete this request. Please try again.",
          ),
          "error",
        );
      }
    });
  };

  const addItemToOrder = (menuItem: MenuItem) => {
    const existing = selectedMenuItems.find(
      (item) => item.menuItemId === menuItem.menu_item_id,
    );
    if (existing) {
      setSelectedMenuItems((prev) =>
        prev.map((item) =>
          item.menuItemId === menuItem.menu_item_id
            ? { ...item, quantity: item.quantity + 1 }
            : item,
        ),
      );
    } else {
      setSelectedMenuItems((prev) => [
        ...prev,
        {
          menuItemId: menuItem.menu_item_id,
          quantity: 1,
          price: menuItem.price,
        },
      ]);
    }
    setTotalAmount((prev) => prev + menuItem.price);
  };

  const removeItemFromOrder = (menuItemId: string) => {
    const item = selectedMenuItems.find((i) => i.menuItemId === menuItemId);
    if (item) {
      if (item.quantity > 1) {
        setSelectedMenuItems((prev) =>
          prev.map((i) =>
            i.menuItemId === menuItemId
              ? { ...i, quantity: i.quantity - 1 }
              : i,
          ),
        );
      } else {
        setSelectedMenuItems((prev) =>
          prev.filter((i) => i.menuItemId !== menuItemId),
        );
      }
      setTotalAmount((prev) => prev - item.price);
    }
  };

  // ─── UI Helpers ─────────────────────────────────────────────────────────────

  const getStatusBadge = (status: string) => {
    const found = ORDER_STATUSES.find((s) => s.value === status);
    return found || ORDER_STATUSES[0];
  };

  const getTypeLabel = (type: string) => {
    const found = ORDER_TYPES.find((t) => t.value === type);
    return found?.label || type;
  };

  const formatDate = (dateString: string) => {
    if (!dateString) return "-";
    return new Date(dateString).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const toggleExpand = (orderId: string) => {
    setExpandedOrderId(expandedOrderId === orderId ? null : orderId);
  };

  // ─── No Permission ────────────────────────────────────────────────────────

  if (!canViewKitchen) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <Lock className="h-16 w-16 text-muted-foreground/30" />
        <h2 className="mt-4 text-2xl font-semibold text-foreground">
          Access Denied
        </h2>
        <p className="text-sm text-muted-foreground">
          You don't have permission to view kitchen
        </p>
      </div>
    );
  }

  // ─── Loading ───────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="mx-auto">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-48 mb-6"></div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 bg-gray-200 rounded-xl"></div>
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-32 bg-gray-200 rounded-xl"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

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
                : "bg-blue-50 border border-blue-200"
          }`}
        >
          <div
            className={`p-1 rounded-full ${
              toast.type === "success"
                ? "bg-green-100"
                : toast.type === "error"
                  ? "bg-red-100"
                  : "bg-blue-100"
            }`}
          >
            {toast.type === "success" ? (
              <Check className="w-5 h-5 text-green-600" />
            ) : toast.type === "error" ? (
              <AlertCircle className="w-5 h-5 text-red-600" />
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
            <UtensilsCrossed className="w-6 h-6 text-primary" />
            Kitchen Management
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage menu, orders, and kitchen operations
          </p>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <button
            onClick={() => {
              fetchOrders(true);
              fetchDashboard(true);
              fetchCategories(true);
              fetchMenuItems(true);
            }}
            disabled={refreshing}
            className="px-3 py-2 text-gray-600 hover:text-foreground bg-card border border-border rounded-lg hover:bg-gray-50 transition-all disabled:opacity-50 flex items-center gap-2 text-sm"
          >
            <RefreshCw
              className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            onClick={() => setIsCreateOrderModalOpen(true)}
            className="px-4 py-2 rounded-lg transition-all flex items-center gap-2 shadow-sm text-sm font-medium whitespace-nowrap bg-primary hover:bg-primary/90 text-primary-foreground hover:shadow-md"
          >
            <Plus className="w-4 h-4" />
            <span>New Order</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-6 border-b border-border">
        <button
          onClick={() => setActiveTab("orders")}
          className={`px-4 py-2 text-sm font-medium transition-all border-b-2 ${
            activeTab === "orders"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <ListChecks className="w-4 h-4 inline mr-2" />
          Orders
        </button>
        <button
          onClick={() => setActiveTab("menu")}
          className={`px-4 py-2 text-sm font-medium transition-all border-b-2 ${
            activeTab === "menu"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Utensils className="w-4 h-4 inline mr-2" />
          Menu
        </button>
      </div>
      {/* ─── KITCHEN DASHBOARD SUMMARY ───────────────────────────────────── */}
      {dashboardData && (
        <div className="mb-6 space-y-4">
          {/* Billing Cycle */}
          <div className="bg-card border border-border rounded-xl p-4 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-primary/10">
                  <Calendar className="w-5 h-5 text-primary" />
                </div>

                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Current Billing Cycle
                  </p>

                  <p className="text-xs text-muted-foreground">
                    {dashboardData.billingCycle?.start
                      ? formatDate(dashboardData.billingCycle.start)
                      : "-"}
                    {" → "}
                    {dashboardData.billingCycle?.end
                      ? formatDate(dashboardData.billingCycle.end)
                      : "-"}
                  </p>
                </div>
              </div>

              <div className="text-xs font-medium px-3 py-1.5 rounded-full bg-primary/10 text-primary">
                Cutoff: {dashboardData.billingCycle?.cutoffTime || "10:00 AM"}
              </div>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Orders */}
            <div className="bg-card border border-border rounded-xl p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">Cycle Orders</p>

                  <p className="text-2xl font-bold text-foreground mt-1">
                    {dashboardData.todayOrders || 0}
                  </p>
                </div>

                <div className="p-2.5 rounded-xl bg-blue-500/10">
                  <ShoppingBag className="w-5 h-5 text-blue-600" />
                </div>
              </div>
            </div>

            {/* Revenue */}
            <div className="bg-card border border-border rounded-xl p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">Cycle Revenue</p>

                  <p className="text-2xl font-bold text-foreground mt-1">
                    ₹
                    {Number(dashboardData.todayRevenue || 0).toLocaleString(
                      "en-IN",
                    )}
                  </p>
                </div>

                <div className="p-2.5 rounded-xl bg-green-500/10">
                  <TrendingUp className="w-5 h-5 text-green-600" />
                </div>
              </div>
            </div>

            {/* Pending */}
            <div className="bg-card border border-border rounded-xl p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">Pending</p>

                  <p className="text-2xl font-bold text-yellow-600 mt-1">
                    {dashboardData.pendingOrders || 0}
                  </p>
                </div>

                <div className="p-2.5 rounded-xl bg-yellow-500/10">
                  <Clock className="w-5 h-5 text-yellow-600" />
                </div>
              </div>
            </div>

            {/* Delivered */}
            <div className="bg-card border border-border rounded-xl p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">Delivered</p>

                  <p className="text-2xl font-bold text-green-600 mt-1">
                    {dashboardData.deliveredOrders || 0}
                  </p>
                </div>

                <div className="p-2.5 rounded-xl bg-green-500/10">
                  <Check className="w-5 h-5 text-green-600" />
                </div>
              </div>
            </div>
          </div>

          {/* Status Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
              <p className="text-xs text-yellow-700">Pending</p>
              <p className="text-lg font-bold text-yellow-700">
                {dashboardData.pendingOrders || 0}
              </p>
            </div>

            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
              <p className="text-xs text-blue-700">Preparing</p>
              <p className="text-lg font-bold text-blue-700">
                {dashboardData.preparingOrders || 0}
              </p>
            </div>

            <div className="bg-green-50 border border-green-200 rounded-lg p-3">
              <p className="text-xs text-green-700">Ready</p>
              <p className="text-lg font-bold text-green-700">
                {dashboardData.readyOrders || 0}
              </p>
            </div>

            <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
              <p className="text-xs text-gray-600">Delivered</p>
              <p className="text-lg font-bold text-gray-700">
                {dashboardData.deliveredOrders || 0}
              </p>
            </div>

            <div className="bg-red-50 border border-red-200 rounded-lg p-3">
              <p className="text-xs text-red-600">Cancelled</p>
              <p className="text-lg font-bold text-red-600">
                {dashboardData.cancelledOrders || 0}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ─── ORDERS TAB ────────────────────────────────────────────────────── */}
      {activeTab === "orders" && (
        <>
          {/* Filters */}
          <div className="flex flex-col md:flex-row gap-3 mb-6">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search orders..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-10 py-2.5 border border-border rounded-lg bg-card focus:outline-none focus:ring-2 focus:ring-primary"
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
              className="min-w-[160px] px-3 py-2.5 border border-border rounded-lg bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="ALL">All Status</option>
              {ORDER_STATUSES.map((status) => (
                <option key={status.value} value={status.value}>
                  {status.label}
                </option>
              ))}
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="min-w-[160px] px-3 py-2.5 border border-border rounded-lg bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="ALL">All Types</option>
              {ORDER_TYPES.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </div>

          {/* Orders Grid */}
          {!filteredOrders || filteredOrders.length === 0 ? (
            <div className="text-center py-12 bg-card rounded-xl shadow-sm">
              <UtensilsCrossed className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-600">
                No orders found
              </h3>
              <p className="text-gray-400 text-sm mt-1">
                {searchTerm
                  ? "Try adjusting your search"
                  : "No kitchen orders yet"}
              </p>
              <button
                onClick={() => setIsCreateOrderModalOpen(true)}
                className="mt-4 px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg text-sm"
              >
                <Plus className="w-4 h-4 inline mr-2" />
                Create Order
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredOrders.map((order) => {
                const statusBadge = getStatusBadge(order.orderStatus);
                const isExpanded = expandedOrderId === order.order_id;
                return (
                  <div
                    key={order.order_id}
                    className={`bg-card rounded-xl shadow-sm border border-border hover:shadow-md transition-all duration-200 overflow-hidden ${
                      order.orderStatus === "PENDING"
                        ? "border-l-4 border-l-yellow-500"
                        : order.orderStatus === "PREPARING"
                          ? "border-l-4 border-l-blue-500"
                          : order.orderStatus === "READY"
                            ? "border-l-4 border-l-green-500"
                            : order.orderStatus === "DELIVERED"
                              ? "border-l-4 border-l-gray-500"
                              : "border-l-4 border-l-red-500"
                    }`}
                  >
                    <div className="p-4 bg-primary/5 border-b border-border">
                      <div className="flex justify-between items-start">
                        <div>
                          <p className="font-semibold text-foreground">
                            {order.orderNumber}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {getTypeLabel(order.orderType)}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-medium flex items-center gap-1 ${statusBadge.color}`}
                        >
                          <statusBadge.icon className="w-3 h-3" />
                          {statusBadge.label}
                        </span>
                      </div>
                    </div>
                    <div className="p-4 space-y-2">
                      {order.customer && (
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <User className="w-3.5 h-3.5" />
                          <span>{order.customer.name}</span>
                          {order.customer.mobile && (
                            <span className="text-xs">
                              • {order.customer.mobile}
                            </span>
                          )}
                        </div>
                      )}
                      {order.orderType === "ROOM_ORDER"
                        ? order.room && (
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                              <Bed className="w-3.5 h-3.5" />
                              <span>Room {order.room.roomNumber}</span>
                              {order.room.roomType && (
                                <span className="text-xs">
                                  ({order.room.roomType})
                                </span>
                              )}
                            </div>
                          )
                        : order.tableNumber && (
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                              <Users className="w-3.5 h-3.5" />
                              <span>Table {order.tableNumber}</span>
                            </div>
                          )}
                      <div className="flex flex-wrap gap-1 pt-1">
                        {order.items && order.items.length > 0 ? (
                          <>
                            {order.items.slice(0, 3).map((item, index) => (
                              <span
                                key={index}
                                className="text-xs bg-gray-100 px-2 py-0.5 rounded-full text-gray-600"
                              >
                                {item?.itemName || "Unknown"} ×
                                {item?.quantity || 0}
                              </span>
                            ))}
                            {order.items.length > 3 && (
                              <span className="text-xs bg-gray-100 px-2 py-0.5 rounded-full text-gray-600">
                                +{order.items.length - 3} more
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-xs text-gray-400">
                            No items
                          </span>
                        )}
                      </div>
                      <div className="flex justify-between items-center pt-2 border-t border-border">
                        <div>
                          <span className="text-sm font-semibold text-primary">
                            ₹{order.totalAmount || 0}
                          </span>
                          <span className="text-xs text-muted-foreground ml-1">
                            ({order.quantity || 0} items)
                          </span>
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {formatDate(order.createdAt)}
                        </span>
                      </div>
                      <button
                        onClick={() => toggleExpand(order.order_id)}
                        className="w-full mt-1 text-xs text-muted-foreground hover:text-foreground flex items-center justify-center gap-1 py-1"
                      >
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                        {isExpanded ? "Hide Details" : "Show Details"}
                      </button>
                      {isExpanded && (
                        <div className="mt-2 pt-2 border-t border-border space-y-2">
                          <div className="bg-gray-50 rounded-lg p-2">
                            <p className="text-xs font-medium text-muted-foreground mb-1">
                              Items
                            </p>
                            {order.items && order.items.length > 0 ? (
                              order.items.map((item, idx) => (
                                <div
                                  key={idx}
                                  className="flex justify-between text-sm py-0.5"
                                >
                                  <span>
                                    {item?.itemName || "Unknown"} ×
                                    {item?.quantity || 0}
                                  </span>
                                  <span className="text-muted-foreground">
                                    ₹{item?.subtotal || 0}
                                  </span>
                                </div>
                              ))
                            ) : (
                              <div className="text-sm text-gray-400">
                                No items
                              </div>
                            )}
                            {order.notes && (
                              <p className="text-xs text-muted-foreground mt-2 pt-1 border-t border-border">
                                📝 {order.notes}
                              </p>
                            )}
                          </div>
                          {canManageKitchen &&
                            order.orderStatus !== "CANCELLED" &&
                            order.orderStatus !== "DELIVERED" && (
                              <div className="flex flex-wrap gap-1 pt-1">
                                {order.orderStatus === "PENDING" && (
                                  <button
                                    onClick={() =>
                                      handleStatusUpdate(order, "PREPARING")
                                    }
                                    className="text-xs px-2 py-1 bg-blue-100 text-blue-600 rounded-lg hover:bg-blue-200"
                                    disabled={isActionPending(
                                      "handleStatusUpdate",
                                    )}
                                    aria-busy={isActionPending(
                                      "handleStatusUpdate",
                                    )}
                                  >
                                    Start Preparing
                                  </button>
                                )}
                                {order.orderStatus === "PREPARING" && (
                                  <button
                                    onClick={() =>
                                      handleStatusUpdate(order, "READY")
                                    }
                                    className="text-xs px-2 py-1 bg-green-100 text-green-600 rounded-lg hover:bg-green-200"
                                    disabled={isActionPending(
                                      "handleStatusUpdate",
                                    )}
                                    aria-busy={isActionPending(
                                      "handleStatusUpdate",
                                    )}
                                  >
                                    Mark Ready
                                  </button>
                                )}
                                {order.orderStatus === "READY" && (
                                  <button
                                    onClick={() =>
                                      handleStatusUpdate(order, "DELIVERED")
                                    }
                                    className="text-xs px-2 py-1 bg-gray-100 text-gray-600 rounded-lg hover:bg-gray-200"
                                    disabled={isActionPending(
                                      "handleStatusUpdate",
                                    )}
                                    aria-busy={isActionPending(
                                      "handleStatusUpdate",
                                    )}
                                  >
                                    Mark Delivered
                                  </button>
                                )}
                                <button
                                  onClick={() =>
                                    handleStatusUpdate(order, "CANCELLED")
                                  }
                                  className="text-xs px-2 py-1 bg-red-100 text-red-600 rounded-lg hover:bg-red-200"
                                  disabled={isActionPending(
                                    "handleStatusUpdate",
                                  )}
                                  aria-busy={isActionPending(
                                    "handleStatusUpdate",
                                  )}
                                >
                                  Cancel Order
                                </button>
                              </div>
                            )}
                        </div>
                      )}
                    </div>
                    <div className="flex gap-1 p-3 pt-0 border-t border-border">
                      <button
                        onClick={() => openDetailsModal(order)}
                        className="flex-1 px-2 py-1.5 text-sm text-gray-600 hover:text-foreground hover:bg-gray-50 rounded-lg transition-all flex items-center justify-center gap-1"
                      >
                        <Eye className="w-4 h-4" /> Details
                      </button>
                      {canManageKitchen && (
                        <button
                          onClick={() => {
                            if (order.orderStatus === "PENDING")
                              handleStatusUpdate(order, "PREPARING");
                            else if (order.orderStatus === "PREPARING")
                              handleStatusUpdate(order, "READY");
                            else if (order.orderStatus === "READY")
                              handleStatusUpdate(order, "DELIVERED");
                          }}
                          className={`flex-1 px-2 py-1.5 text-sm rounded-lg transition-all flex items-center justify-center gap-1 ${
                            order.orderStatus === "DELIVERED" ||
                            order.orderStatus === "CANCELLED"
                              ? "text-gray-400 cursor-not-allowed bg-gray-50"
                              : "text-primary hover:text-primary hover:bg-primary/10"
                          }`}
                          disabled={
                            order.orderStatus === "DELIVERED" ||
                            order.orderStatus === "CANCELLED" ||
                            isActionPending("handleStatusUpdate")
                          }
                        >
                          {order.orderStatus === "PENDING" && "Start"}
                          {order.orderStatus === "PREPARING" && "Ready"}
                          {order.orderStatus === "READY" && "Deliver"}
                          {(order.orderStatus === "DELIVERED" ||
                            order.orderStatus === "CANCELLED") &&
                            "Completed"}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ─── MENU TAB ─────────────────────────────────────────────────────── */}
      {activeTab === "menu" && (
        <div>
          {/* Menu Header */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
            <div className="flex items-center gap-3">
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="px-3 py-2 border border-border rounded-lg bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat.category_id} value={cat.category_id}>
                    {cat.categoryName}
                  </option>
                ))}
              </select>
              <button
                onClick={() => {
                  setCategoryModalMode("create");
                  setCategoryForm({
                    categoryName: "",
                    description: "",
                    isActive: true,
                  });
                  clearActionError();
                  setIsCategoryModalOpen(true);
                }}
                className="px-3 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg transition-all flex items-center gap-2 text-sm"
              >
                <Plus className="w-4 h-4" /> Category
              </button>
              <button
                onClick={() => {
                  setMenuItemModalMode("create");
                  setMenuItemForm({
                    itemName: "",
                    itemCode: "",
                    price: "",
                    stock: "",
                    description: "",
                    isAvailable: true,
                    isActive: true,
                    categoryId: selectedCategory,
                  });
                  clearActionError();
                  setIsMenuItemModalOpen(true);
                }}
                className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-all flex items-center gap-2 text-sm"
              >
                <Plus className="w-4 h-4" /> Menu Item
              </button>
            </div>
          </div>

          {/* Categories Grid */}
          <div className="mb-6">
            <h3 className="text-sm font-semibold text-muted-foreground mb-3">
              Categories
            </h3>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <div
                  key={cat.category_id}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-full border ${
                    selectedCategory === cat.category_id
                      ? "bg-primary/10 border-primary text-primary"
                      : "bg-card border-border hover:border-primary/50"
                  } transition-all cursor-pointer`}
                  onClick={() =>
                    setSelectedCategory(
                      selectedCategory === cat.category_id
                        ? ""
                        : cat.category_id,
                    )
                  }
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span className="text-sm">{cat.categoryName}</span>
                  {canManageKitchen && (
                    <>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setCategoryModalMode("edit");
                          setSelectedCategoryData(cat);
                          setCategoryForm({
                            categoryName: cat.categoryName,
                            description: cat.description || "",
                            isActive: cat.isActive,
                          });
                          clearActionError();
                          setIsCategoryModalOpen(true);
                        }}
                        className="p-0.5 hover:bg-gray-200 rounded"
                      >
                        <Edit className="w-3 h-3 text-muted-foreground" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteCategory(cat);
                        }}
                        className="p-0.5 hover:bg-red-100 rounded"
                        disabled={isActionPending("handleDeleteCategory")}
                        aria-busy={isActionPending("handleDeleteCategory")}
                      >
                        <Trash2 className="w-3 h-3 text-red-500" />
                      </button>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Menu Items Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {menuItems.length === 0 ? (
              <div className="col-span-full text-center py-12 bg-card rounded-xl shadow-sm">
                <Utensils className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-600">
                  No menu items
                </h3>
                <p className="text-gray-400 text-sm mt-1">
                  {selectedCategory
                    ? "No items in this category"
                    : "Add your first menu item"}
                </p>
                <button
                  onClick={() => {
                    setMenuItemModalMode("create");
                    setMenuItemForm({
                      itemName: "",
                      itemCode: "",
                      price: "",
                      stock: "",
                      description: "",
                      isAvailable: true,
                      isActive: true,
                      categoryId: selectedCategory,
                    });
                    clearActionError();
                    setIsMenuItemModalOpen(true);
                  }}
                  className="mt-4 px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg text-sm"
                >
                  <Plus className="w-4 h-4 inline mr-2" />
                  Add Menu Item
                </button>
              </div>
            ) : (
              menuItems.map((item) => (
                <div
                  key={item.menu_item_id}
                  className="bg-card rounded-xl shadow-sm border border-border hover:shadow-md transition-all duration-200 p-4"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="flex items-center gap-2">
                        <Utensils className="w-4 h-4 text-primary" />
                        <h4 className="font-semibold text-foreground">
                          {item.itemName}
                        </h4>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {item.category?.categoryName || "No Category"}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Code: {item.itemCode || "-"}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-lg font-bold text-primary">
                        ₹{item.price}
                      </span>
                      <p className="text-xs text-muted-foreground">
                        Stock: {item.stock}
                      </p>
                    </div>
                  </div>
                  {item.description && (
                    <p className="text-sm text-muted-foreground mt-2 line-clamp-2">
                      {item.description}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-border">
                    <Badge
                      variant={item.isAvailable ? "default" : "secondary"}
                      className="text-xs"
                    >
                      {item.isAvailable ? "Available" : "Not Available"}
                    </Badge>
                    <Badge
                      variant={item.isActive ? "default" : "secondary"}
                      className="text-xs"
                    >
                      {item.isActive ? "Active" : "Inactive"}
                    </Badge>
                    {canManageKitchen && (
                      <>
                        <button
                          onClick={() => {
                            setMenuItemModalMode("edit");
                            setSelectedMenuItemData(item);
                            setMenuItemForm({
                              itemName: item.itemName,
                              itemCode: item.itemCode || "",
                              price: String(item.price),
                              stock: String(item.stock),
                              description: item.description || "",
                              isAvailable: item.isAvailable,
                              isActive: item.isActive,
                              categoryId: item.category?.category_id || "",
                            });
                            clearActionError();
                            setIsMenuItemModalOpen(true);
                          }}
                          className="ml-auto p-1.5 hover:bg-gray-100 rounded-lg transition-all"
                        >
                          <Edit className="w-4 h-4 text-muted-foreground" />
                        </button>
                        <button
                          onClick={() => handleDeleteMenuItem(item)}
                          className="p-1.5 hover:bg-red-100 rounded-lg transition-all"
                          disabled={isActionPending("handleDeleteMenuItem")}
                          aria-busy={isActionPending("handleDeleteMenuItem")}
                        >
                          <Trash2 className="w-4 h-4 text-red-500" />
                        </button>
                      </>
                    )}
                  </div>
                  {canManageKitchen && (
                    <button
                      onClick={() => {
                        // Add to order
                        const orderItems = selectedMenuItems;
                        const existing = orderItems.find(
                          (i) => i.menuItemId === item.menu_item_id,
                        );
                        if (existing) {
                          setSelectedMenuItems((prev) =>
                            prev.map((i) =>
                              i.menuItemId === item.menu_item_id
                                ? { ...i, quantity: i.quantity + 1 }
                                : i,
                            ),
                          );
                        } else {
                          setSelectedMenuItems((prev) => [
                            ...prev,
                            {
                              menuItemId: item.menu_item_id,
                              quantity: 1,
                              price: item.price,
                            },
                          ]);
                        }
                        setTotalAmount((prev) => prev + item.price);
                        showToast(`Added ${item.itemName} to order`, "success");
                      }}
                      className="w-full mt-2 px-3 py-1.5 bg-green-50 hover:bg-green-100 text-green-600 rounded-lg text-sm transition-all flex items-center justify-center gap-1"
                    >
                      <Plus className="w-4 h-4" /> Add to Order
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ─── ORDER DETAILS MODAL ──────────────────────────────────────────── */}
      {isDetailsModalOpen && selectedOrder && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card rounded-xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col">
            <ApiErrorAlert error={actionError} />

            <div className="flex-shrink-0 bg-card border-b border-border px-6 py-4 flex justify-between items-center rounded-t-xl">
              <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
                <UtensilsCrossed className="w-5 h-5 text-primary" />
                Order Details
              </h2>
              <button
                onClick={() => setIsDetailsModalOpen(false)}
                className="p-1 hover:bg-gray-100 rounded-lg transition-all"
              >
                <X className="w-5 h-5 text-muted-foreground" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6 p-4 bg-gray-50 rounded-lg">
                <div>
                  <p className="text-xs text-muted-foreground">Order Number</p>
                  <p className="font-medium text-foreground">
                    {selectedOrder.orderNumber}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Type</p>
                  <p className="font-medium text-foreground">
                    {getTypeLabel(selectedOrder.orderType)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Status</p>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${getStatusBadge(selectedOrder.orderStatus).color}`}
                  >
                    {getStatusBadge(selectedOrder.orderStatus).label}
                  </span>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Total Amount</p>
                  <p className="font-medium text-foreground">
                    ₹{selectedOrder.totalAmount}
                  </p>
                </div>
                {selectedOrder.customer && (
                  <div>
                    <p className="text-xs text-muted-foreground">Customer</p>
                    <p className="font-medium text-foreground">
                      {selectedOrder.customer.name}
                    </p>
                  </div>
                )}
                {selectedOrder.room && (
                  <div>
                    <p className="text-xs text-muted-foreground">Room</p>
                    <p className="font-medium text-foreground">
                      {selectedOrder.room.roomNumber}
                    </p>
                  </div>
                )}
                {selectedOrder.tableNumber && (
                  <div>
                    <p className="text-xs text-muted-foreground">Table</p>
                    <p className="font-medium text-foreground">
                      {selectedOrder.tableNumber}
                    </p>
                  </div>
                )}
                <div>
                  <p className="text-xs text-muted-foreground">Created At</p>
                  <p className="font-medium text-foreground">
                    {formatDate(selectedOrder.createdAt)}
                  </p>
                </div>
              </div>
              <div className="space-y-2">
                <h4 className="font-semibold text-foreground">Order Items</h4>
                <div className="border border-border rounded-lg overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 text-left text-xs text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2">Item</th>
                        <th className="px-4 py-2 text-center">Qty</th>
                        <th className="px-4 py-2 text-right">Price</th>
                        <th className="px-4 py-2 text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {selectedOrder.items.map((item, idx) => (
                        <tr key={idx} className="hover:bg-gray-50">
                          <td className="px-4 py-2">{item.itemName}</td>
                          <td className="px-4 py-2 text-center">
                            ×{item.quantity}
                          </td>
                          <td className="px-4 py-2 text-right">
                            ₹{item.price}
                          </td>
                          <td className="px-4 py-2 text-right font-medium">
                            ₹{item.subtotal}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-gray-50 font-semibold">
                        <td colSpan={3} className="px-4 py-2 text-right">
                          Total
                        </td>
                        <td className="px-4 py-2 text-right text-primary">
                          ₹{selectedOrder.totalAmount}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
              {selectedOrder.notes && (
                <div className="mt-4 p-3 bg-yellow-50 rounded-lg border border-yellow-200">
                  <p className="text-sm text-yellow-800">
                    📝 {selectedOrder.notes}
                  </p>
                </div>
              )}
            </div>
            <div className="flex-shrink-0 bg-card border-t border-border px-6 py-4 rounded-b-xl">
              <div className="flex justify-end gap-3">
                {canManageKitchen &&
                  selectedOrder.orderStatus !== "CANCELLED" &&
                  selectedOrder.orderStatus !== "DELIVERED" && (
                    <div className="flex gap-2">
                      {selectedOrder.orderStatus === "PENDING" && (
                        <button
                          onClick={() => {
                            handleStatusUpdate(selectedOrder, "PREPARING");
                            setIsDetailsModalOpen(false);
                          }}
                          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-all"
                          disabled={isActionPending("handleStatusUpdate")}
                          aria-busy={isActionPending("handleStatusUpdate")}
                        >
                          Start Preparing
                        </button>
                      )}
                      {selectedOrder.orderStatus === "PREPARING" && (
                        <button
                          onClick={() => {
                            handleStatusUpdate(selectedOrder, "READY");
                            setIsDetailsModalOpen(false);
                          }}
                          className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg transition-all"
                          disabled={isActionPending("handleStatusUpdate")}
                          aria-busy={isActionPending("handleStatusUpdate")}
                        >
                          Mark Ready
                        </button>
                      )}
                      {selectedOrder.orderStatus === "READY" && (
                        <button
                          onClick={() => {
                            handleStatusUpdate(selectedOrder, "DELIVERED");
                            setIsDetailsModalOpen(false);
                          }}
                          className="px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded-lg transition-all"
                          disabled={isActionPending("handleStatusUpdate")}
                          aria-busy={isActionPending("handleStatusUpdate")}
                        >
                          Mark Delivered
                        </button>
                      )}
                      <button
                        onClick={() => {
                          handleStatusUpdate(selectedOrder, "CANCELLED");
                          setIsDetailsModalOpen(false);
                        }}
                        className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-all"
                        disabled={isActionPending("handleStatusUpdate")}
                        aria-busy={isActionPending("handleStatusUpdate")}
                      >
                        Cancel Order
                      </button>
                    </div>
                  )}
                <button
                  onClick={() => setIsDetailsModalOpen(false)}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-all"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── CATEGORY MODAL ────────────────────────────────────────────────── */}
      {isCategoryModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card rounded-xl shadow-2xl w-full max-w-md">
            <ApiErrorAlert error={actionError} />

            <div className="p-6">
              <h3 className="text-lg font-bold text-foreground mb-4">
                {categoryModalMode === "edit"
                  ? "Edit Category"
                  : "Add Category"}
              </h3>
              <form onSubmit={handleCategorySubmit} className="space-y-4">
                <ApiErrorAlert error={actionError} />

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Category Name *
                  </label>
                  <input
                    type="text"
                    value={categoryForm.categoryName}
                    onChange={(e) =>
                      setCategoryForm({
                        ...categoryForm,
                        categoryName: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    placeholder="Enter category name"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Description
                  </label>
                  <textarea
                    value={categoryForm.description}
                    onChange={(e) =>
                      setCategoryForm({
                        ...categoryForm,
                        description: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    rows={2}
                    placeholder="Enter description"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={categoryForm.isActive}
                    onChange={(e) =>
                      setCategoryForm({
                        ...categoryForm,
                        isActive: e.target.checked,
                      })
                    }
                    className="w-4 h-4 rounded border-border"
                  />
                  <label className="text-sm text-gray-700">Active</label>
                </div>
                <div className="flex gap-3 pt-2">
                  <button
                    type="submit"
                    className="flex-1 px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg transition-all font-medium"
                    disabled={isActionPending("handleCategorySubmit")}
                    aria-busy={isActionPending("handleCategorySubmit")}
                  >
                    {categoryModalMode === "edit" ? "Update" : "Create"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsCategoryModalOpen(false)}
                    className="flex-1 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-all"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ─── MENU ITEM MODAL ────────────────────────────────────────────────── */}
      {isMenuItemModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card rounded-xl shadow-2xl w-full max-w-md">
            <ApiErrorAlert error={actionError} />

            <div className="p-6">
              <h3 className="text-lg font-bold text-foreground mb-4">
                {menuItemModalMode === "edit"
                  ? "Edit Menu Item"
                  : "Add Menu Item"}
              </h3>
              <form onSubmit={handleMenuItemSubmit} className="space-y-4">
                <ApiErrorAlert error={actionError} />

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Category *
                  </label>
                  <select
                    value={menuItemForm.categoryId}
                    onChange={(e) =>
                      setMenuItemForm({
                        ...menuItemForm,
                        categoryId: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    required
                  >
                    <option value="">Select Category</option>
                    {categories.map((cat) => (
                      <option key={cat.category_id} value={cat.category_id}>
                        {cat.categoryName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Item Name *
                  </label>
                  <input
                    type="text"
                    value={menuItemForm.itemName}
                    onChange={(e) =>
                      setMenuItemForm({
                        ...menuItemForm,
                        itemName: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    placeholder="Enter item name"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Item Code
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={menuItemForm.itemCode}
                      onChange={(e) =>
                        setMenuItemForm({
                          ...menuItemForm,
                          itemCode: e.target.value,
                        })
                      }
                      className="flex-1 px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                      placeholder="Auto-generated"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (menuItemForm.itemName) {
                          setMenuItemForm((prev) => ({
                            ...prev,
                            itemCode: generateItemCode(prev.itemName),
                          }));
                        }
                      }}
                      className="px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm transition-all"
                    >
                      Generate
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Price (₹) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={menuItemForm.price}
                    onChange={(e) => {
                      let val = e.target.value.replace(/[^0-9.]/g, "");
                      if (val.split(".").length > 2)
                        val = val.replace(/\.+$/, "");
                      setMenuItemForm({
                        ...menuItemForm,
                        price: val,
                      });
                    }}
                    className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    placeholder="0.00"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Stock
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={menuItemForm.stock}
                    onChange={(e) =>
                      setMenuItemForm({
                        ...menuItemForm,
                        stock: e.target.value.replace(/\D/g, ""),
                      })
                    }
                    className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    placeholder="0"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Description
                  </label>
                  <textarea
                    value={menuItemForm.description}
                    onChange={(e) =>
                      setMenuItemForm({
                        ...menuItemForm,
                        description: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    rows={2}
                    placeholder="Enter description"
                  />
                </div>
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={menuItemForm.isAvailable}
                      onChange={(e) =>
                        setMenuItemForm({
                          ...menuItemForm,
                          isAvailable: e.target.checked,
                        })
                      }
                      className="w-4 h-4 rounded border-border"
                    />
                    <label className="text-sm text-gray-700">Available</label>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={menuItemForm.isActive}
                      onChange={(e) =>
                        setMenuItemForm({
                          ...menuItemForm,
                          isActive: e.target.checked,
                        })
                      }
                      className="w-4 h-4 rounded border-border"
                    />
                    <label className="text-sm text-gray-700">Active</label>
                  </div>
                </div>
                <div className="flex gap-3 pt-2">
                  <button
                    type="submit"
                    className="flex-1 px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg transition-all font-medium"
                    disabled={isActionPending("handleMenuItemSubmit")}
                    aria-busy={isActionPending("handleMenuItemSubmit")}
                  >
                    {menuItemModalMode === "edit" ? "Update" : "Create"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsMenuItemModalOpen(false)}
                    className="flex-1 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-all"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ─── CREATE ORDER MODAL ────────────────────────────────────────────── */}
      {isCreateOrderModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col border border-border/50">
            <ApiErrorAlert error={actionError} />

            {/* ─── HEADER ────────────────────────────────────────────────────── */}
            <div className="flex-shrink-0 bg-gradient-to-r from-primary/10 to-primary/5 border-b border-border px-6 py-4 flex justify-between items-center rounded-t-2xl">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-primary/20">
                  <Plus className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-foreground">
                    Create New Order
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Add items and create kitchen order
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setIsCreateOrderModalOpen(false);
                  setSelectedMenuItems([]);
                  setTotalAmount(0);
                  setFormError(null);
                }}
                className="p-2 hover:bg-gray-100 rounded-xl transition-all duration-200"
              >
                <X className="w-5 h-5 text-muted-foreground hover:text-foreground" />
              </button>
            </div>

            {/* ─── BODY ──────────────────────────────────────────────────────── */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
              <form onSubmit={handleCreateOrder} className="space-y-4">
                <ApiErrorAlert error={actionError} />

                {/* Order Type & Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                      Order Type *
                    </label>
                    <select
                      value={orderForm.orderType}
                      onChange={(e) =>
                        setOrderForm({
                          ...orderForm,
                          orderType: e.target.value as
                            | "ROOM_ORDER"
                            | "RESTAURANT_ORDER",
                        })
                      }
                      className="w-full px-4 py-2.5 border-2 border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary bg-card transition-all duration-200"
                    >
                      {ORDER_TYPES.map((type) => (
                        <option key={type.value} value={type.value}>
                          {type.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {orderForm.orderType === "ROOM_ORDER" ? (
                    <>
                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                          Booking ID
                        </label>
                        <input
                          type="text"
                          value={orderForm.bookingId}
                          onChange={(e) =>
                            setOrderForm({
                              ...orderForm,
                              bookingId: e.target.value,
                            })
                          }
                          className="w-full px-4 py-2.5 border-2 border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary bg-card transition-all duration-200"
                          placeholder="Auto-filled from room"
                          disabled={!!orderForm.roomId}
                        />
                        {selectedRoomBooking && (
                          <div className="mt-2 text-xs text-green-600 bg-green-50 p-2 rounded-xl flex items-center gap-2 border border-green-200">
                            <Check className="w-4 h-4" />
                            Booking: {selectedRoomBooking.bookingNumber}
                          </div>
                        )}
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                          Select Room *
                        </label>
                        <select
                          value={orderForm.roomId}
                          onChange={(e) => handleRoomChange(e.target.value)}
                          className="w-full px-4 py-2.5 border-2 border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary bg-card transition-all duration-200"
                        >
                          <option value="">Select Room</option>
                          {rooms
                            .filter((r) => r.status === "OCCUPIED")
                            .map((room) => (
                              <option
                                key={room.room_id || room._id}
                                value={room.room_id || room._id}
                              >
                                Room {room.roomNumber} - {room.roomType}
                                {room.bookingNumber
                                  ? ` (Booking: ${room.bookingNumber})`
                                  : " (No Active Booking)"}
                              </option>
                            ))}
                        </select>
                      </div>
                    </>
                  ) : (
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                        Table Number *
                      </label>
                      <input
                        type="text"
                        value={orderForm.tableNumber}
                        onChange={(e) =>
                          setOrderForm({
                            ...orderForm,
                            tableNumber: e.target.value,
                          })
                        }
                        className="w-full px-4 py-2.5 border-2 border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary bg-card transition-all duration-200"
                        placeholder="Enter table number"
                        required={orderForm.orderType === "RESTAURANT_ORDER"}
                      />
                    </div>
                  )}
                </div>

                {/* Notes */}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                    Notes
                  </label>
                  <textarea
                    value={orderForm.notes}
                    onChange={(e) =>
                      setOrderForm({ ...orderForm, notes: e.target.value })
                    }
                    className="w-full px-4 py-2.5 border-2 border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary bg-card transition-all duration-200 resize-none"
                    rows={2}
                    placeholder="Special instructions..."
                  />
                </div>

                {/* ─── SELECT MENU ITEMS ────────────────────────────────────── */}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                    Select Menu Items
                  </label>
                  <select
                    className="w-full px-4 py-2.5 border-2 border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary bg-card transition-all duration-200"
                    value=""
                    onChange={(e) => {
                      const selectedId = e.target.value;
                      if (!selectedId) return;
                      const item = menuItems.find(
                        (i) => (i.menu_item_id || i._id) === selectedId,
                      );
                      if (item) {
                        const itemId = item.menu_item_id || item._id;
                        if (!itemId) return;
                        const existing = selectedMenuItems.find(
                          (i) => i.menuItemId === itemId,
                        );
                        if (existing) {
                          setSelectedMenuItems((prev) =>
                            prev.map((i) =>
                              i.menuItemId === itemId
                                ? { ...i, quantity: i.quantity + 1 }
                                : i,
                            ),
                          );
                        } else {
                          setSelectedMenuItems((prev) => [
                            ...prev,
                            {
                              menuItemId: itemId,
                              quantity: 1,
                              price: item.price,
                            },
                          ]);
                        }
                        setTotalAmount((prev) => prev + item.price);
                      }
                      e.target.value = "";
                    }}
                  >
                    <option value="" disabled>
                      -- Choose a menu item --
                    </option>
                    {menuItems.length === 0 && (
                      <option value="empty" disabled>
                        No menu items found. Please create one first!
                      </option>
                    )}
                    {menuItems.map((item) => {
                      const itemId = item.menu_item_id || item._id;
                      if (!itemId) return;
                      return (
                        <option
                          key={itemId}
                          value={itemId}
                          disabled={!item.isAvailable}
                        >
                          {item.itemName} - ₹{item.price}{" "}
                          {!item.isAvailable && "(Unavailable)"}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* ─── SELECTED ITEMS WITH + / - ────────────────────────────── */}
                {selectedMenuItems.length > 0 ? (
                  <div className="bg-muted/20 rounded-xl border border-border p-4 space-y-3">
                    {/* Header */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">
                          Selected Items
                        </span>
                        <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-primary/20 text-primary">
                          {selectedMenuItems.length}
                        </span>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        Total:{" "}
                        <span className="font-bold text-primary text-sm">
                          ₹{totalAmount}
                        </span>
                      </span>
                    </div>

                    {/* Items List */}
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {selectedMenuItems.map((item) => {
                        const menuItem = menuItems.find(
                          (i) => i.menu_item_id === item.menuItemId,
                        );
                        const subtotal = item.price * item.quantity;

                        return (
                          <div
                            key={item.menuItemId}
                            className="flex items-center justify-between gap-3 p-3 bg-card rounded-xl border border-border shadow-sm hover:shadow-md transition-all duration-200 group"
                          >
                            {/* Item Info */}
                            <div className="flex-1 min-w-0">
                              <p className="font-semibold text-foreground text-sm truncate">
                                {menuItem?.itemName || "Unknown Item"}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                ₹{item.price} × {item.quantity}
                              </p>
                            </div>

                            {/* Subtotal */}
                            <div className="text-sm font-semibold text-primary min-w-[50px] text-right">
                              ₹{subtotal}
                            </div>

                            {/* Controls */}
                            <div className="flex items-center gap-1">
                              {/* Decrease */}
                              <button
                                type="button"
                                onClick={() => {
                                  if (item.quantity > 1) {
                                    setSelectedMenuItems((prev) =>
                                      prev.map((i) =>
                                        i.menuItemId === item.menuItemId
                                          ? { ...i, quantity: i.quantity - 1 }
                                          : i,
                                      ),
                                    );
                                    setTotalAmount((prev) => prev - item.price);
                                  }
                                }}
                                className="w-8 h-8 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-600 hover:text-gray-800 transition-all flex items-center justify-center"
                                title="Decrease quantity"
                              >
                                <MinusCircle className="w-4 h-4" />
                              </button>

                              {/* Quantity */}
                              <span className="w-8 text-center font-bold text-foreground text-sm">
                                {item.quantity}
                              </span>

                              {/* Increase */}
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedMenuItems((prev) =>
                                    prev.map((i) =>
                                      i.menuItemId === item.menuItemId
                                        ? { ...i, quantity: i.quantity + 1 }
                                        : i,
                                    ),
                                  );
                                  setTotalAmount((prev) => prev + item.price);
                                }}
                                className="w-8 h-8 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary hover:text-primary transition-all flex items-center justify-center"
                                title="Increase quantity"
                              >
                                <PlusCircle className="w-4 h-4" />
                              </button>

                              {/* Remove */}
                              <button
                                type="button"
                                onClick={() => {
                                  const itemToRemove = selectedMenuItems.find(
                                    (i) => i.menuItemId === item.menuItemId,
                                  );
                                  if (itemToRemove) {
                                    setTotalAmount(
                                      (prev) =>
                                        prev -
                                        itemToRemove.price *
                                          itemToRemove.quantity,
                                    );
                                    setSelectedMenuItems((prev) =>
                                      prev.filter(
                                        (i) => i.menuItemId !== item.menuItemId,
                                      ),
                                    );
                                  }
                                }}
                                className="w-8 h-8 rounded-lg bg-red-50 hover:bg-red-100 text-red-500 hover:text-red-700 transition-all flex items-center justify-center opacity-60 hover:opacity-100"
                                title="Remove item"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Grand Total */}
                    <div className="flex items-center justify-between pt-3 mt-1 border-t-2 border-primary/20">
                      <span className="text-sm font-bold text-foreground">
                        Grand Total
                      </span>
                      <span className="text-xl font-extrabold text-primary">
                        ₹{totalAmount}
                      </span>
                    </div>
                  </div>
                ) : (
                  /* ─── EMPTY STATE ──────────────────────────────────────────── */
                  <div className="flex flex-col items-center justify-center py-8 border-2 border-dashed border-border rounded-xl bg-muted/10">
                    <Utensils className="w-12 h-12 text-muted-foreground/30 mb-2" />
                    <p className="text-sm font-medium text-muted-foreground">
                      No items selected yet
                    </p>
                    <p className="text-xs text-muted-foreground/60">
                      Select menu items from the dropdown above
                    </p>
                  </div>
                )}
              </form>
            </div>

            {/* ─── ERROR ──────────────────────────────────────────────────────── */}
            {formError && (
              <div className="mx-6 mb-2 p-3 bg-red-50 border-2 border-red-200 text-red-600 rounded-xl text-sm flex items-center gap-2 animate-in slide-in-from-top-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {/* ─── FOOTER ────────────────────────────────────────────────────── */}
            <div className="flex-shrink-0 bg-gradient-to-r from-gray-50 to-white border-t border-border px-6 py-4 flex flex-col sm:flex-row gap-3 rounded-b-2xl">
              <button
                onClick={handleCreateOrder}
                disabled={
                  selectedMenuItems.length === 0 ||
                  isActionPending("handleCreateOrder")
                }
                className="flex-1 px-6 py-2.5 bg-gradient-to-r from-primary to-primary/90 hover:from-primary/90 hover:to-primary/80 text-primary-foreground rounded-xl transition-all font-semibold flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-primary/20 hover:shadow-xl hover:shadow-primary/30"
              >
                <Save className="w-4 h-4" />
                Create Order
                {selectedMenuItems.length > 0 && (
                  <span className="px-2 py-0.5 bg-white/20 rounded-lg text-xs">
                    ₹{totalAmount}
                  </span>
                )}
              </button>
              <button
                onClick={() => {
                  setIsCreateOrderModalOpen(false);
                  setSelectedMenuItems([]);
                  setTotalAmount(0);
                  setFormError(null);
                }}
                className="flex-1 px-6 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl transition-all font-medium"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
