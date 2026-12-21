import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useReadCacheRefresh } from "@/hooks/useReadCacheRefresh";
import { notificationDestination, notificationSoundKey, soundForNewNotifications, unlockNotificationAudio, type HotelNotification } from "@/lib/notifications";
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
// src/components/Topbar.tsx

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  branch_create_update,
  branch_list,
  notification_list,
  notification_read,
  notification_read_all,
  notification_clear,
  notification_clear_all,
  server_post_json,
  switch_branch,
} from "@/services/Serviceconnection";
import { useUIStore } from "@/store/uiStore";
import { useNavigate } from "@tanstack/react-router";
import {
  Bell,
  Calendar,
  Check,
  Clock,
  Cloud,
  CloudRain,
  CloudSnow,
  CloudSun,
  GitBranch,
  LogOut,
  Menu,
  Moon,
  Plus,
  RefreshCw,
  Sun,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";

// ─── Types ──────────────────────────────────────────────────────────────────

interface Branch {
  _id: string;
  branch_id?: string;
  branchName: string;
  branchCode: string;
  isActive: boolean;
  hotelId?: string;
}

interface User {
  user_id: string;
  name: string;
  email: string;
  role: string;
  hotel_id?: string;
  branch_id?: string;
  hotelName?: string;
  branchName?: string;
  branchCode?: string;
}

interface WeatherData {
  temp: number;
  condition: string;
  icon: string;
  city: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────

function getLocalUser(): User | null {
  try {
    const raw = localStorage.getItem("hotel-user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function handleLogout() {
  localStorage.clear();
  sessionStorage.clear();
  window.location.href = "/login";
}

// ─── Weather Helpers ──────────────────────────────────────────────────────

const getWeatherEmoji = (condition: string): string => {
  const lower = condition.toLowerCase();
  if (lower.includes("rain") || lower.includes("drizzle")) return "🌧️";
  if (lower.includes("snow") || lower.includes("blizzard")) return "❄️";
  if (lower.includes("thunder") || lower.includes("storm")) return "⛈️";
  if (lower.includes("cloud")) return "☁️";
  if (lower.includes("clear") || lower.includes("sun")) return "☀️";
  if (lower.includes("mist") || lower.includes("fog") || lower.includes("haze"))
    return "🌫️";
  return "🌤️";
};

const getWeatherIcon = (condition: string) => {
  const lower = condition.toLowerCase();
  if (lower.includes("rain") || lower.includes("drizzle")) return CloudRain;
  if (lower.includes("snow") || lower.includes("blizzard")) return CloudSnow;
  if (lower.includes("thunder") || lower.includes("storm")) return CloudRain;
  if (lower.includes("cloud")) return Cloud;
  if (lower.includes("clear") || lower.includes("sun")) return Sun;
  if (lower.includes("mist") || lower.includes("fog") || lower.includes("haze"))
    return Cloud;
  return CloudSun;
};

// ─── Topbar ───────────────────────────────────────────────────────────────────

export function Topbar() {
  const [notifications, setNotifications] = useState<HotelNotification[]>([]);
  const [notificationPage, setNotificationPage] = useState(1);
  const [notificationTotal, setNotificationTotal] = useState(0);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [notificationError, setNotificationError] = useState<string | null>(null);
  const [notificationBusy, setNotificationBusy] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(() => {
    const key = notificationSoundKey();
    if (localStorage.getItem(key) === null) localStorage.setItem(key, "true");
    return localStorage.getItem(key) === "true";
  });
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const notificationRequest = useLatestRequest();
  const loadNotifications = useLatestCallback(async () => {
    const request = notificationRequest('notification-inbox');
    try {
      const response = await server_post_json(notification_list, { branch_id: localStorage.getItem('branch-id'), limit: 50 }, { signal: request.signal, cache: 'reload' });
      if (!request.isCurrent()) return;
      if (!response.data?.success) throw new Error(response.data?.message || "Unable to load notifications");
      setNotifications(asArray<HotelNotification[]>(response.data.data?.notifications));
      setNotificationPage(1);
      setNotificationTotal(Number(response.data.data?.total || 0));
      setNotificationError(null);
      setUnreadNotifications(Number(response.data.data?.unreadCount || 0));
      await soundForNewNotifications(asArray<HotelNotification[]>(response.data.data?.notifications));
    } catch (error) { if (request.isCurrent() && normalizeApiError(error).kind !== "cancelled") setNotificationError(getApiErrorMessage(error, "Unable to load notifications")); }
  });
  useReadCacheRefresh(loadNotifications);
  useEffect(() => {
    void loadNotifications();
    const timer = window.setInterval(() => { void loadNotifications(); }, 30000);
    const reload = () => { setSoundEnabled(localStorage.getItem(notificationSoundKey()) === "true"); void loadNotifications(); };
    const unlock = () => { void unlockNotificationAudio(); };
    window.addEventListener('notifications-updated', reload);
    window.addEventListener('localStorageUpdate', reload);
    window.addEventListener('focus', reload);
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('notifications-updated', reload);
      window.removeEventListener('localStorageUpdate', reload);
      window.removeEventListener('focus', reload);
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [loadNotifications]);

  const loadMoreNotifications = async () => {
    if (notificationBusy) return;
    setNotificationBusy(true);
    const branch = localStorage.getItem("branch-id");
    const soundKey = notificationSoundKey();
    const request = notificationRequest("notification-inbox");
    try {
      const response = await server_post_json(notification_list, { branch_id: branch, page: notificationPage + 1, limit: 50 }, { cache: "reload", signal: request.signal });
      if (!request.isCurrent() || branch !== localStorage.getItem("branch-id") || soundKey !== notificationSoundKey()) return;
      if (!response.data?.success) throw new Error(response.data?.message || "Unable to load notifications");
      const more = asArray<HotelNotification[]>(response.data.data?.notifications);
      setNotifications(current => [...current, ...more.filter(item => !current.some(existing => existing.notification_id === item.notification_id))]);
      setNotificationPage(current => current + 1);
      await soundForNewNotifications(more, true);
    } catch (error) { setNotificationError(getApiErrorMessage(error, "Unable to load notifications")); }
    finally { setNotificationBusy(false); }
  };

  const updateNotification = async (endpoint: string, item?: HotelNotification, open = false) => {
    if (notificationBusy) return;
    setNotificationBusy(true);
    setNotificationError(null);
    try {
      const response = await server_post_json(endpoint, { branch_id: localStorage.getItem("branch-id"), ...(item ? { notification_id: item.notification_id } : {}) });
      if (!response.data?.success) throw new Error(response.data?.message || "Unable to update notification");
      await loadNotifications();
      if (open && item) {
        const destination = notificationDestination(item);
        if (destination) { setNotificationOpen(false); await navigate(destination); }
      }
    } catch (error) { setNotificationError(getApiErrorMessage(error, "Unable to update notification")); }
    finally { setNotificationBusy(false); }
  };

  const scheduleTimeout = useSafeTimeout();

  const {
    actionError,
    clearActionError,
    reportActionError,
    runAction,
    isActionPending,
  } = useAsyncAction();
  const startRequest = useLatestRequest();
  const fetchBranches = useLatestCallback(async () => {
    const request = startRequest("fetchBranches");

    if (!user) return;

    setLoading(true);
    try {
      const payload: Record<string, unknown> = {};
      if (user.hotel_id && user.role !== "SUPER_ADMIN") {
        payload.hotel_id = user.hotel_id;
      }

      const response = await server_post_json(branch_list, payload, {
        signal: request.signal,
      });
      if (!request.isCurrent()) return;

      if (response?.data?.success) {
        const branchData = asArray(response.data.data?.branches);

        const uniqueBranches = branchData.reduce(
          (acc: Branch[], current: Branch) => {
            const id = current._id || current.branch_id;
            if (!acc.find((item) => (item._id || item.branch_id) === id)) {
              acc.push(current);
            }
            return acc;
          },
          [],
        );

        setBranches(uniqueBranches);

        const currentBranchId = localStorage.getItem("branch-id");
        const existsInList = uniqueBranches.some(
          (b: Branch) => (b._id || b.branch_id) === currentBranchId,
        );

        if (!currentBranchId || !existsInList) {
          const activeBranch = uniqueBranches.find((b: Branch) => b.isActive);
          if (activeBranch) {
            const branchId = activeBranch._id || activeBranch.branch_id;
            setSelectedBranch(activeBranch);
            localStorage.setItem("branch-id", String(branchId));
            localStorage.setItem("branch-name", activeBranch.branchName);
            localStorage.setItem("branch-code", activeBranch.branchCode);
            forceUpdateDisplay();
            window.dispatchEvent(new Event("localStorageUpdate"));
          }
        }
      }
    } catch (error) {
      if (!request.isCurrent()) return;

      if (normalizeApiError(error).kind === "cancelled") return;
      reportActionError(error);

      logClientError("Dashboard operation failed", error);
    } finally {
      if (request.isCurrent()) {
        setLoading(false);
      }
    }
  });

  const navigate = useNavigate();
  const { setMobileSidebar, theme, toggleTheme } = useUIStore();

  // User State
  const [user] = useState(() => getLocalUser());
  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranch, setSelectedBranch] = useState<Branch | null>(null);
  const [loading, setLoading] = useState(false);
  const [switching, setSwitching] = useState(false);

  // Display State
  const [displayBranchName, setDisplayBranchName] = useState(
    () => localStorage.getItem("branch-name") || "",
  );
  const [displayHotelName, setDisplayHotelName] = useState(
    () => localStorage.getItem("hotel-name") || "",
  );
  const [displayRole, setDisplayRole] = useState(
    () => localStorage.getItem("hotel-role") || "",
  );
  const [displayBranchId, setDisplayBranchId] = useState(
    () => localStorage.getItem("branch-id") || "",
  );

  // ── Greeting & Time State ──────────────────────────────────────────────────
  const [greeting, setGreeting] = useState("");
  const [greetingEmoji, setGreetingEmoji] = useState("");
  const [currentTime, setCurrentTime] = useState("");
  const [currentDate, setCurrentDate] = useState("");

  // ── Weather State ──────────────────────────────────────────────────────────
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);

  // Add Branch Modal State
  const [showBranchModal, setShowBranchModal] = useState(false);
  const [newBranch, setNewBranch] = useState({
    branchName: "",
    branchCode: "",
    adminName: "",
    adminEmail: "",
    adminPassword: "",
    adminMobile: "",
  });
  const [branchError, setBranchError] = useState("");
  const [addingBranch, setAddingBranch] = useState(false);

  // ─── Greeting & Time Update ────────────────────────────────────────────────

  const updateGreeting = () => {
    const now = new Date();
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const seconds = now.getSeconds();

    // Greeting
    let greet = "";
    let emoji = "";
    if (hours >= 5 && hours < 12) {
      greet = "Good Morning";
      emoji = "🌅";
    } else if (hours >= 12 && hours < 17) {
      greet = "Good Afternoon";
      emoji = "☀️";
    } else if (hours >= 17 && hours < 21) {
      greet = "Good Evening";
      emoji = "🌆";
    } else {
      greet = "Good Night";
      emoji = "🌙";
    }
    setGreeting(greet);
    setGreetingEmoji(emoji);

    // Time with seconds
    const pad = (num: number) => String(num).padStart(2, "0");
    setCurrentTime(`${pad(hours)}:${pad(minutes)}:${pad(seconds)}`);

    // Date
    const dateOptions: Intl.DateTimeFormatOptions = {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    };
    setCurrentDate(now.toLocaleDateString("en-IN", dateOptions));
  };

  useEffect(() => {
    updateGreeting();
    const interval = setInterval(updateGreeting, 1000);
    return () => clearInterval(interval);
  }, []);

  // ─── Force update display ──────────────────────────────────────────────────

  const forceUpdateDisplay = () => {
    const branchId = localStorage.getItem("branch-id");
    const branchName = localStorage.getItem("branch-name");
    const branchCode = localStorage.getItem("branch-code");
    const hotelName = localStorage.getItem("hotel-name");
    const role = localStorage.getItem("hotel-role");

    setDisplayBranchId(branchId || "");
    setDisplayBranchName(branchName || "");
    setDisplayHotelName(hotelName || "");
    setDisplayRole(role || "");

    if (branchId && branchName) {
      setSelectedBranch({
        _id: branchId,
        branch_id: branchId,
        branchName: branchName,
        branchCode: branchCode || "",
        isActive: true,
      });
    }
  };

  useEffect(() => {
    forceUpdateDisplay();

    const handleStorageUpdate = () => forceUpdateDisplay();
    const handleStorage = (e: StorageEvent) => {
      if (
        e.key === "branch-name" ||
        e.key === "branch-id" ||
        e.key === "hotel-name"
      ) {
        forceUpdateDisplay();
      }
    };

    window.addEventListener("localStorageUpdate", handleStorageUpdate);
    window.addEventListener("storage", handleStorage);

    const interval = setInterval(() => {
      const currentBranch = localStorage.getItem("branch-id");
      if (currentBranch !== displayBranchId) {
        forceUpdateDisplay();
      }
    }, 2000);

    return () => {
      window.removeEventListener("localStorageUpdate", handleStorageUpdate);
      window.removeEventListener("storage", handleStorage);
      clearInterval(interval);
    };
  }, [displayBranchId]);

  // Get current branch from localStorage on mount
  useEffect(() => {
    const storedBranchId = localStorage.getItem("branch-id");
    const storedBranchName = localStorage.getItem("branch-name");
    const storedBranchCode = localStorage.getItem("branch-code");

    if (storedBranchId && storedBranchName) {
      setSelectedBranch({
        _id: storedBranchId,
        branch_id: storedBranchId,
        branchName: storedBranchName,
        branchCode: storedBranchCode || "",
        isActive: true,
      });
    }
  }, []);

  // Fetch branches on mount
  useEffect(() => {
    if (user) {
      fetchBranches();
    }
  }, [user, fetchBranches]);

  // Theme toggle
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const handleSwitchBranch = async (branch: Branch) => {
    return runAction("handleSwitchBranch", async () => {
      if (switching) return;

      setSwitching(true);
      try {
        const branchId = branch._id || branch.branch_id;
        const payload = { branch_id: branchId };

        const response = await server_post_json(switch_branch, payload);

        if (response?.data?.success) {
          const data = response.data.data;

          if (data?.token) {
            localStorage.setItem("hotel-auth", data.token);
          }
          if (data?.user) {
            localStorage.setItem("hotel-user", JSON.stringify(data.user));
            localStorage.setItem("hotel-logo", data.user.hotelLogo || "");
          }

          localStorage.setItem("branch-id", String(branchId));
          localStorage.setItem("branch-name", branch.branchName);
          localStorage.setItem("branch-code", branch.branchCode || "");

          if (data?.hotelName) {
            localStorage.setItem("hotel-name", data.hotelName);
          }

          forceUpdateDisplay();
          window.dispatchEvent(new Event("localStorageUpdate"));
          setSelectedBranch(branch);

          scheduleTimeout(() => {
            window.location.reload();
          }, 400);
        }
      } catch (error) {
        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);

        logClientError("Dashboard operation failed", error);
      } finally {
        setSwitching(false);
      }
    });
  };

  const handleAddBranch = async () => {
    return runAction("handleAddBranch", async () => {
      const {
        branchName,
        branchCode,
        adminName,
        adminEmail,
        adminPassword,
        adminMobile,
      } = newBranch;

      if (!branchName.trim()) {
        setBranchError("Branch Name is required");
        return;
      }
      if (!branchCode.trim()) {
        setBranchError("Branch Code is required");
        return;
      }
      if (!adminName.trim()) {
        setBranchError("Admin Name is required");
        return;
      }
      if (/\d/.test(adminName)) {
        setBranchError("Numbers are not allowed in Admin Name");
        return;
      }
      if (!adminEmail.trim()) {
        setBranchError("Admin Email is required");
        return;
      }
      const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
      if (!emailRegex.test(adminEmail.trim())) {
        setBranchError("Please enter a valid email address");
        return;
      }
      if (!adminPassword.trim()) {
        setBranchError("Admin Password is required");
        return;
      }
      if (!adminMobile.trim()) {
        setBranchError("Admin Mobile is required");
        return;
      }
      const mobileRegex = /^[0-9]{10}$/;
      if (!mobileRegex.test(adminMobile.trim())) {
        setBranchError("Mobile number must be exactly 10 digits");
        return;
      }

      setAddingBranch(true);
      try {
        const payload = {
          hotel_id: user?.hotel_id,
          branchName: branchName.trim(),
          branchCode: branchCode.trim().toUpperCase(),
          address: "",
          city: "",
          state: "",
          adminName: adminName.trim(),
          adminEmail: adminEmail.trim(),
          adminPassword: adminPassword.trim(),
          adminMobile: adminMobile.trim(),
        };

        const response = await server_post_json(branch_create_update, payload);

        if (response?.data?.success) {
          setShowBranchModal(false);
          setNewBranch({
            branchName: "",
            branchCode: "",
            adminName: "",
            adminEmail: "",
            adminPassword: "",
            adminMobile: "",
          });
          setBranchError("");
          await fetchBranches();
        } else {
          setBranchError(response?.data?.message || "Failed to add branch");
        }
      } catch (error) {
        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);

        setBranchError(
          getApiErrorMessage(
            error,
            "Unable to complete this request. Please try again.",
          ),
        );
      } finally {
        setAddingBranch(false);
      }
    });
  };

  if (!user) return null;

  const initials = (user.name as string)
    .split(" ")
    .map((n: string) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const hotelName = displayHotelName || user.name || "";
  const branchName = displayBranchName || "";
  const hotelRole = displayRole || user.role || "";

  const isSuperAdmin = user.role === "SUPER_ADMIN";
  const isHotelHead = user.role === "HOTEL_HEAD";
  const canSwitchBranch = isSuperAdmin || isHotelHead;
  const canAddBranch = isSuperAdmin;

  // Weather Icon Component
  const WeatherIcon = weather ? getWeatherIcon(weather.condition) : CloudSun;

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur-md sm:px-6">
      <ApiErrorAlert error={actionError} />

      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        onClick={() => setMobileSidebar(true)}
      >
        <Menu className="h-5 w-5" />
      </Button>

      {/* ─── GREETING + TIME + WEATHER ─────────────────────────────────────── */}
      <div className="hidden md:flex items-center gap-3 flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-xl" role="img" aria-label="greeting">
            {greetingEmoji}
          </span>
          <div className="flex flex-col">
            <span className="text-sm font-semibold text-foreground whitespace-nowrap">
              {greeting}
              <span className="text-xs font-normal text-muted-foreground ml-1">
                , {user.name?.split(" ")[0] || ""}
              </span>
            </span>
            <span className="text-[10px] text-muted-foreground flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {currentDate}
            </span>
          </div>
        </div>

        <div className="h-6 w-px bg-border/60" />

        {/* Time */}
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-mono font-medium text-foreground tabular-nums">
            {currentTime}
          </span>
        </div>

        <div className="h-6 w-px bg-border/60" />
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        <Popover open={notificationOpen} onOpenChange={open => { setNotificationOpen(open); if (open) void loadNotifications(); }}>
          <PopoverTrigger asChild>
            <Button variant="ghost" className="relative" aria-label={`Notifications (${unreadNotifications} unread)`}>
              <Bell className="h-5 w-5" />
              {unreadNotifications > 0 && <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">{unreadNotifications}</span>}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-[min(420px,calc(100vw-2rem))] p-0" aria-label="Notifications">
            <div className="border-b p-3 space-y-2">
              <div className="flex items-center justify-between gap-2"><h2 className="font-semibold">Notifications</h2><Button variant="ghost" size="sm" disabled={notificationBusy || !unreadNotifications} onClick={() => void updateNotification(notification_read_all)}>Mark all read</Button></div>
              <div className="flex items-center justify-between gap-2"><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={soundEnabled} onChange={event => { const enabled = event.target.checked; setSoundEnabled(enabled); localStorage.setItem(notificationSoundKey(), String(enabled)); if (enabled) void unlockNotificationAudio(); }} />Notification sound</label><Button variant="ghost" size="sm" disabled={notificationBusy || !notifications.length} onClick={() => void updateNotification(notification_clear_all)}>Clear all</Button></div>
            </div>
            {notificationError && <p role="alert" className="p-3 text-sm text-destructive">{notificationError}</p>}
            <div className="max-h-[420px] overflow-y-auto divide-y">
              {notifications.length ? notifications.map(item => (
                <div key={item.notification_id} className={`flex items-start gap-2 p-3 ${item.isRead ? "" : "bg-primary/5"}`}>
                  <Bell aria-hidden="true" className={`mt-1 h-4 w-4 shrink-0 ${item.isRead ? "text-muted-foreground" : "text-primary"}`} />
                  <div className="min-w-0 flex-1">
                    <button disabled={notificationBusy} className="text-left text-sm w-full break-words" onClick={() => void updateNotification(notification_read, item, true)}>{item.message}</button>
                    <p className="text-[11px] text-muted-foreground">{item.type} · {item.createdAt ? new Date(item.createdAt).toLocaleString("en-IN") : ""}</p>
                    <div className="flex items-center gap-2 mt-1">{!item.isRead && <><span className="text-xs font-medium text-primary">Unread</span><Button size="sm" variant="ghost" disabled={notificationBusy} onClick={() => void updateNotification(notification_read, item)}>Mark read</Button></>}</div>
                  </div>
                  <Button variant="ghost" size="icon" aria-label={`Clear notification: ${item.message}`} disabled={notificationBusy} onClick={() => void updateNotification(notification_clear, item)}><X className="h-4 w-4" /></Button>
                </div>
              )) : <p className="p-6 text-sm text-center text-muted-foreground">No notifications</p>}
              {notifications.length < notificationTotal && <Button className="w-full" variant="ghost" disabled={notificationBusy} onClick={() => void loadMoreNotifications()}>Load more notifications</Button>}
            </div>
          </PopoverContent>
        </Popover>
        {/* BRANCH DROPDOWN */}
        {canSwitchBranch && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                className="flex items-center gap-2 rounded-xl border bg-card px-3 py-1.5 hover:bg-muted"
                disabled={loading}
              >
                <GitBranch className="h-4 w-4 text-muted-foreground" />
                <span className="hidden text-sm font-medium sm:inline">
                  {selectedBranch?.branchName || branchName || "Select Branch"}
                </span>
                {loading && <RefreshCw className="h-3 w-3 animate-spin" />}
              </Button>
            </DropdownMenuTrigger>

            <DropdownMenuContent align="end" className="w-64 rounded-2xl">
              <DropdownMenuLabel>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">Branches</span>
                  {canAddBranch && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs bg-blue-50 hover:bg-blue-100 text-blue-600"
                      onClick={() => setShowBranchModal(true)}
                    >
                      <Plus className="mr-1 h-3 w-3" />
                      Add
                    </Button>
                  )}
                </div>
                <p className="text-xs font-normal text-muted-foreground">
                  {branches.filter((b) => b.isActive).length} active branches
                </p>
              </DropdownMenuLabel>

              <DropdownMenuSeparator />

              {branches.length === 0 ? (
                <div className="px-2 py-4 text-center text-sm text-muted-foreground">
                  {loading ? "Loading..." : "No branches found"}
                </div>
              ) : (
                branches.map((branch) => {
                  const branchId = branch._id || branch.branch_id;
                  const isSelected =
                    selectedBranch?._id === branchId ||
                    selectedBranch?.branch_id === branchId ||
                    displayBranchId === branchId;

                  return (
                    <DropdownMenuItem
                      key={branchId}
                      className={`flex items-center justify-between py-2.5 ${
                        isSelected ? "bg-muted" : ""
                      } ${!branch.isActive ? "opacity-50" : ""}`}
                      onClick={() => handleSwitchBranch(branch)}
                      disabled={!branch.isActive || switching}
                    >
                      <div className="flex flex-col">
                        <span className="text-sm font-medium">
                          {branch.branchName}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {branch.branchCode}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {!branch.isActive && (
                          <span className="text-xs text-red-500">Inactive</span>
                        )}
                        {isSelected && (
                          <Check className="h-4 w-4 text-green-500" />
                        )}
                      </div>
                    </DropdownMenuItem>
                  );
                })
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        <Button
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          className="rounded-xl"
        >
          {theme === "light" ? (
            <Moon className="h-5 w-5" />
          ) : (
            <Sun className="h-5 w-5" />
          )}
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex items-center gap-2 rounded-2xl border bg-card pl-1 pr-3 py-1 transition-all hover:bg-muted">
              <Avatar className="h-9 w-9">
                <AvatarFallback className="bg-gradient-primary text-xs font-semibold text-primary-foreground">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="hidden text-left sm:block">
                <p className="text-xs font-semibold leading-none">
                  {hotelName}
                </p>
                <p className="mt-0.5 text-[10px] text-muted-foreground flex items-center gap-1">
                  {hotelRole.replace(/_/g, " ")}
                  {branchName ? ` · ${branchName}` : ""}
                  {isSuperAdmin && " · Global"}
                </p>
              </div>
            </button>
          </DropdownMenuTrigger>

          <DropdownMenuContent align="end" className="w-56 rounded-2xl">
            <DropdownMenuLabel>
              <p className="text-sm font-medium">{user.name}</p>
              <p className="text-xs font-normal text-muted-foreground">
                {user.email}
              </p>
              {selectedBranch && (
                <p className="mt-1 text-xs text-muted-foreground flex items-center gap-1">
                  <GitBranch className="w-3 h-3" />
                  {selectedBranch.branchName} ({selectedBranch.branchCode})
                </p>
              )}
            </DropdownMenuLabel>

            <DropdownMenuSeparator />

            <DropdownMenuItem
              className="text-destructive focus:text-destructive"
              onClick={() => handleLogout()}
            >
              <LogOut className="mr-2 h-4 w-4" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* ADD BRANCH MODAL */}
      {showBranchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <ApiErrorAlert error={actionError} />

            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold">Add New Branch</h3>
              <button
                onClick={() => {
                  setShowBranchModal(false);
                  setNewBranch({
                    branchName: "",
                    branchCode: "",
                    adminName: "",
                    adminEmail: "",
                    adminPassword: "",
                    adminMobile: "",
                  });
                  setBranchError("");
                }}
                className="rounded-lg p-1 hover:bg-gray-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Branch Name *
                </label>
                <input
                  type="text"
                  value={newBranch.branchName}
                  onChange={(e) => {
                    setNewBranch({ ...newBranch, branchName: e.target.value });
                    setBranchError("");
                  }}
                  className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  placeholder="Enter branch name"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Branch Code *
                </label>
                <input
                  type="text"
                  value={newBranch.branchCode}
                  onChange={(e) => {
                    setNewBranch({
                      ...newBranch,
                      branchCode: e.target.value.toUpperCase(),
                    });
                    setBranchError("");
                  }}
                  className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  placeholder="e.g., BR001"
                />
              </div>

              <div className="border-t border-gray-200 pt-4">
                <p className="text-sm font-medium text-gray-700 mb-3">
                  Branch Admin Details
                </p>

                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Admin Name *
                  </label>
                  <input
                    type="text"
                    value={newBranch.adminName}
                    onChange={(e) => {
                      setNewBranch({ ...newBranch, adminName: e.target.value });
                      setBranchError("");
                    }}
                    className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    placeholder="Enter admin name"
                  />
                </div>

                <div className="mt-3">
                  <label className="block text-sm font-medium text-gray-700">
                    Admin Email *
                  </label>
                  <input
                    type="email"
                    value={newBranch.adminEmail}
                    onChange={(e) => {
                      setNewBranch({
                        ...newBranch,
                        adminEmail: e.target.value,
                      });
                      setBranchError("");
                    }}
                    className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    placeholder="admin@branch.com"
                  />
                </div>

                <div className="mt-3">
                  <label className="block text-sm font-medium text-gray-700">
                    Admin Password *
                  </label>
                  <input
                    type="password"
                    value={newBranch.adminPassword}
                    onChange={(e) => {
                      setNewBranch({
                        ...newBranch,
                        adminPassword: e.target.value,
                      });
                      setBranchError("");
                    }}
                    className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    placeholder="Set secure password"
                  />
                </div>

                <div className="mt-3">
                  <label className="block text-sm font-medium text-gray-700">
                    Admin Mobile *
                  </label>
                  <input
                    type="tel"
                    value={newBranch.adminMobile}
                    onChange={(e) => {
                      setNewBranch({
                        ...newBranch,
                        adminMobile: e.target.value,
                      });
                      setBranchError("");
                    }}
                    className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    placeholder="Enter 10 digit mobile"
                  />
                </div>
              </div>

              {branchError && (
                <p className="text-sm text-red-500">{branchError}</p>
              )}

              <div className="flex gap-3 pt-2">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    setShowBranchModal(false);
                    setNewBranch({
                      branchName: "",
                      branchCode: "",
                      adminName: "",
                      adminEmail: "",
                      adminPassword: "",
                      adminMobile: "",
                    });
                    setBranchError("");
                  }}
                >
                  Cancel
                </Button>
                <Button
                  className="flex-1 bg-blue-600 hover:bg-blue-700"
                  onClick={handleAddBranch}
                  disabled={addingBranch || isActionPending("handleAddBranch")}
                >
                  {addingBranch ? "Adding..." : "Add Branch"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
