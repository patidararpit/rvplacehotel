import { useReadCacheRefresh } from "@/hooks/useReadCacheRefresh";
import { getPageCache, setPageCache } from "@/lib/read-cache";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useLatestCallback } from "@/hooks/useLatestCallback";
import { useLatestRequest } from "@/hooks/useLatestRequest";
import { logClientError, normalizeApiError } from "@/lib/api-error";
import { asArray } from "@/lib/data";
// src/domains/hotel-admin/dashboard/app.index.tsx
import { PageHeader } from "@/components/PageHeader";
import { StatCard } from "@/components/StatCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  dashboard_summary,
  server_post_json,
} from "@/services/Serviceconnection";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Building2,
  Calendar,
  CalendarDays,
  Clock,
  IndianRupee,
  Lock,
  RefreshCcw,
  UserCheck,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
export const Route = createFileRoute("/app/")({
  component: HotelDashboard,
});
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
  // HOTEL_HEAD and HOTEL_ADMIN have ALL permissions
  if (role === "HOTEL_HEAD" || role === "HOTEL_ADMIN") {
    return true;
  }
  return permissions.includes(permission);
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
  if (role === "HOTEL_HEAD" || role === "HOTEL_ADMIN") {
    return <>{children}</>;
  }
  if (!hasPermission(permission)) {
    return (
      <div className="rounded-3xl border bg-card p-8 shadow-card">
        <div className="flex flex-col items-center justify-center gap-3 text-center">
          <Lock className="h-10 w-10 text-muted-foreground/40" />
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
// ─── Chart Card ─────────────────────────────────────────────────────────────
function ChartCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-3xl border bg-card p-5 shadow-card">
      <div className="mb-5">
        <h3 className="font-semibold">{title}</h3>
        <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>
      </div>
      {children}
    </div>
  );
}
// ─── Status Badge ──────────────────────────────────────────────────────────
function StatusBadge({ status }: { status: string }) {
  const isActive = status === "BOOKED" || status === "CHECKED_IN";
  return (
    <Badge
      className={
        isActive
          ? "bg-emerald-500/15 text-emerald-600"
          : "bg-amber-500/15 text-amber-600"
      }
    >
      {status}
    </Badge>
  );
}
// ─── Main Component ────────────────────────────────────────────────────────
interface RecentBooking {
  _id?: string;
  bookingId?: string;
  customer?: {
    name?: string;
  };
  customerName?: string;
  room?: {
    roomNumber?: string;
  };
  roomNumber?: string;
  totalAmount?: number;
  paidAmount?: number;
  bookingStatus?: string;
}
interface DashboardData {
  recentBookings?: RecentBooking[];
  revenueTrend?: number[];
  occupancyTrend?: number[];
  totalRooms?: number;
  availableRooms?: number;
  occupiedRooms?: number;
  occupancyRate?: number;
  totalBookings?: number;
  activeBookings?: number;
  totalRevenue?: number;
  pendingPayments?: number;
  billingCutoffTime?: string;
  todayCheckIns?: number;
  todayCheckOuts?: number;
}
function HotelDashboard() {
  const {
    actionError,
    clearActionError,
    reportActionError,
    runAction,
    isActionPending,
  } = useAsyncAction();
  const startRequest = useLatestRequest();
  const fetchDashboard = useLatestCallback(
    async (silent = false, force = false) => {
      const request = startRequest("fetchDashboard");
      clearActionError();
      if (!canViewDashboard) {
        setLoading(false);
        return;
      }
      try {
        // First load with no existing data = show shimmer.
        // Background refresh = keep existing UI visible.
        if (!silent && !dashboardData) {
          setLoading(true);
        }
        const payload: Record<string, unknown> = {
          dateRange: filter,
        };
        const branchId = localStorage.getItem("branch-id") || "";
        if (branchId) {
          payload.branch_id = branchId;
        }
        const response = await server_post_json(dashboard_summary, payload, {
          signal: request.signal,
          cache: force ? "reload" : "default",
        });
        if (!request.isCurrent()) return;
        if (response?.data?.success) {
          const data = response.data.data || response.data;
          // Update UI with fresh data
          setDashboardData(data);
          // Save latest successful response locally
          try {
            const cacheKey = getDashboardCacheKey(filter, branchId);
            setPageCache(
              cacheKey,
              JSON.stringify({
                data,
                cachedAt: Date.now(),
              }),
            );
          } catch (storageError) {
            if (!request.isCurrent()) return;
          }
        } else {
          /* No additional action is required. */
        }
      } catch (error: unknown) {
        if (!request.isCurrent()) return;
        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);
      } finally {
        if (request.isCurrent()) {
          setLoading(false);
        }
      }
    },
  );
  useReadCacheRefresh(() => {
    fetchDashboard(true);
  });
  const navigate = useNavigate();
  // FILTER
  const [filter, setFilter] = useState("30");
  // LOADING
  const [loading, setLoading] = useState(false);
  // DASHBOARD DATA
  const getDashboardCacheKey = (
    currentFilter: string,
    currentBranchId: string,
  ) => {
    return `hotel-dashboard:${currentBranchId || "all"}:${currentFilter}`;
  };
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(
    () => {
      try {
        const branchId = localStorage.getItem("branch-id") || "";
        const cacheKey = getDashboardCacheKey("30", branchId);
        const cached = getPageCache(cacheKey);
        if (!cached) {
          return null;
        }
        const parsed = JSON.parse(cached);
        return parsed?.data || null;
      } catch (error) {
        logClientError("Dashboard operation failed", error);
        return null;
      }
    },
  );
  // ─── Permissions ──────────────────────────────────────────────────────────
  const canViewDashboard = hasPermission("view_dashboard");
  // ─── Fetch Dashboard ─────────────────────────────────────────────────────
  useEffect(() => {
    const branchId = localStorage.getItem("branch-id") || "";
    const cacheKey = getDashboardCacheKey(filter, branchId);
    // Immediately restore cached dashboard
    try {
      const cached = getPageCache(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed?.data) {
          setDashboardData(parsed.data);
          setLoading(false);
        }
      }
    } catch (error) {
      logClientError("Dashboard operation failed", error);
    }
    // Always refresh in background.
    // Existing dashboard remains visible.
    fetchDashboard(true);
  }, [filter, fetchDashboard]);
  // ─── Data Processing ─────────────────────────────────────────────────────
  const recentBookings = useMemo(
    () => asArray(dashboardData?.recentBookings),
    [dashboardData?.recentBookings],
  );
  const topCustomers = useMemo(() => {
    return [...recentBookings]
      .sort((a, b) => (b.paidAmount || 0) - (a.paidAmount || 0))
      .slice(0, 3);
  }, [recentBookings]);
  const revenueChartData = useMemo(() => {
    const trend = asArray(dashboardData?.revenueTrend);
    return trend.map((value: number, index: number) => ({
      day: `Day ${7 - index}`,
      revenue: value,
    }));
  }, [dashboardData]);
  const occupancyChartData = useMemo(() => {
    const trend = asArray(dashboardData?.occupancyTrend);
    return trend.map((value: number, index: number) => ({
      day: `Day ${7 - index}`,
      occupancy: value,
    }));
  }, [dashboardData]);
  // ─── No Permission ────────────────────────────────────────────────────────
  if (!canViewDashboard) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <Lock className="h-16 w-16 text-muted-foreground/30" />
        <h2 className="mt-4 text-2xl font-semibold text-foreground">
          Access Denied
        </h2>
        <p className="text-sm text-muted-foreground">
          You don't have permission to view the dashboard
        </p>
      </div>
    );
  }
  // ─── Loading ─────────────────────────────────────────────────────────────
  if (loading && !dashboardData) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <div className="h-8 w-60 animate-pulse rounded-xl bg-muted" />
            <div className="h-4 w-80 animate-pulse rounded-xl bg-muted" />
          </div>
          <div className="h-10 w-40 animate-pulse rounded-xl bg-muted" />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-36 animate-pulse rounded-3xl bg-muted" />
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="h-96 animate-pulse rounded-3xl bg-muted lg:col-span-2" />
          <div className="h-96 animate-pulse rounded-3xl bg-muted" />
        </div>

        <div className="h-[500px] animate-pulse rounded-3xl bg-muted" />
      </div>
    );
  }
  // ─── Render ──────────────────────────────────────────────────────────────

  return (
    <>
      {/* HEADER */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <PageHeader
          title="Hotel Dashboard"
          description="Real-time overview of rooms, bookings, revenue & occupancy"
        />

        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            onClick={() => fetchDashboard(true, true)}
            disabled={loading}
          >
            <RefreshCcw
              className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>

          <div className="flex h-10 items-center gap-2 rounded-xl border bg-card px-3">
            <CalendarDays className="h-4 w-4 text-muted-foreground" />
            <Select value={filter} onValueChange={setFilter}>
              <SelectTrigger className="h-auto w-[150px] border-0 bg-transparent p-0 shadow-none focus:ring-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="7">Last 7 Days</SelectItem>
                <SelectItem value="30">Last 30 Days</SelectItem>
                <SelectItem value="90">Last 3 Months</SelectItem>
                <SelectItem value="180">Last 6 Months</SelectItem>
                <SelectItem value="365">Last 1 Year</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* ─── STATS CARDS ──────────────────────────────────────────────────── */}

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Total Rooms - Requires view_rooms */}
        <RestrictedSection permission="view_total_rooms">
          <StatCard
            label="Total Rooms"
            value={dashboardData?.totalRooms || 0}
            delta={`${dashboardData?.availableRooms || 0} Available`}
            icon={Building2}
            accent="primary"
            index={0}
          />
        </RestrictedSection>

        {/* Occupied Rooms - Requires view_rooms */}
        <RestrictedSection permission="view_occupied_rooms">
          <StatCard
            label="Occupied Rooms"
            value={dashboardData?.occupiedRooms || 0}
            delta={`${dashboardData?.occupancyRate || 0}% Occupancy`}
            icon={UserCheck}
            accent="violet"
            index={1}
          />
        </RestrictedSection>

        {/* Total Bookings - Requires view_bookings */}
        <RestrictedSection permission="view_total_bookings">
          <StatCard
            label="Total Bookings"
            value={dashboardData?.totalBookings || 0}
            delta={`${dashboardData?.activeBookings || 0} Active`}
            icon={CalendarDays}
            accent="blue"
            index={2}
          />
        </RestrictedSection>

        {/* Total Revenue - Requires view_billing */}
        <RestrictedSection permission="view_total_revenue">
          <StatCard
            label="Total Revenue"
            value={`₹${(dashboardData?.totalRevenue || 0).toLocaleString()}`}
            delta={`₹${(dashboardData?.pendingPayments || 0).toLocaleString()} Pending`}
            icon={IndianRupee}
            accent="rose"
            index={3}
          />
        </RestrictedSection>
      </div>

      {/* ─── CHARTS SECTION ───────────────────────────────────────────────── */}

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Revenue Trend - Requires view_revenue_trend */}
        <RestrictedSection permission="view_revenue_trend">
          <div className="lg:col-span-2">
            <ChartCard title="Revenue Trend" subtitle="Last 7 days performance">
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart
                  data={revenueChartData}
                  margin={{ left: -10, right: 8 }}
                >
                  <defs>
                    <linearGradient
                      id="revenueGradient"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="#3b82f6"
                        stopOpacity={0.45}
                      />
                      <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="hsl(var(--border))"
                    vertical
                  />
                  <XAxis
                    dataKey="day"
                    stroke="hsl(var(--muted-foreground))"
                    fontSize={12}
                    tickLine
                    axisLine
                  />
                  <YAxis
                    stroke="hsl(var(--muted-foreground))"
                    fontSize={12}
                    tickLine
                    axisLine
                  />
                  <Tooltip
                    contentStyle={{
                      background: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: 16,
                      color: "hsl(var(--foreground))",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#3b82f6"
                    strokeWidth={2.5}
                    fill="url(#revenueGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
        </RestrictedSection>

        {/* Top Customers - Requires view_top_customers */}
        <RestrictedSection permission="view_top_customers">
          <ChartCard
            title="Top Customers"
            subtitle="Highest spending this period"
          >
            <div className="space-y-4">
              {topCustomers.length > 0 ? (
                topCustomers.map((item, index: number) => (
                  <div
                    key={index}
                    className="flex items-center justify-between rounded-2xl border bg-card/50 p-4 hover:bg-muted/30 transition-all"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10 font-semibold text-primary">
                        #{index + 1}
                      </div>
                      <div>
                        <p className="font-medium">
                          {item.customerName || item.customer?.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          High value guest
                        </p>
                      </div>
                    </div>
                    <Badge className="bg-emerald-500/10 text-emerald-600">
                      ₹{(item.paidAmount || 0).toLocaleString()}
                    </Badge>
                  </div>
                ))
              ) : (
                <p className="text-center text-muted-foreground py-8">
                  No recent data
                </p>
              )}
            </div>
          </ChartCard>
        </RestrictedSection>
      </div>
      {/* ✅ Billing Cycle Info */}
      {dashboardData?.billingCutoffTime && (
        <div className="mt-4 flex items-center gap-3 rounded-2xl border bg-card px-4 py-3">
          <div className="rounded-xl bg-primary/10 p-2">
            <Clock className="h-4 w-4 text-primary" />
          </div>
          <div>
            <p className="text-xs text-muted-foreground">
              Current Billing Cutoff
            </p>
            <p className="text-sm font-semibold text-foreground">
              {dashboardData.billingCutoffTime}
            </p>
          </div>
        </div>
      )}
      {/* ─── RECENT BOOKINGS ────────────────────────────────────────────── */}

      <RestrictedSection permission="view_recent_bookings">
        <div className="mt-4 rounded-3xl border bg-card shadow-card">
          <div className="flex items-center justify-between border-b p-5">
            <div>
              <h3 className="font-semibold flex items-center gap-2">
                <Calendar className="w-4 h-4 text-primary" />
                Recent Bookings
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Latest 4 bookings
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const target = "/app/bookings";
                sessionStorage.setItem("lastActiveSidebarPath", target);
                navigate({ to: target });
              }}
              className={""}
            >
              View All Bookings
            </Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-5 py-3">Room</th>
                  <th className="px-5 py-3">Amount</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {recentBookings.length > 0 ? (
                  recentBookings.slice(0, 4).map((item) => (
                    <tr
                      key={item._id || item.bookingId}
                      className="border-t hover:bg-muted/30"
                    >
                      <td className="px-5 py-4 font-medium">
                        {item.customer?.name || item.customerName || "N/A"}
                      </td>
                      <td className="px-5 py-4 text-muted-foreground">
                        {item.room?.roomNumber || item.roomNumber || "N/A"}
                      </td>
                      <td className="px-5 py-4 font-medium">
                        ₹
                        {(
                          item.totalAmount ||
                          item.paidAmount ||
                          0
                        ).toLocaleString()}
                      </td>
                      <td className="px-5 py-4">
                        <StatusBadge status={item.bookingStatus || "BOOKED"} />
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-5 py-12 text-center text-muted-foreground"
                    >
                      No recent bookings found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </RestrictedSection>

      {/* ─── TODAY'S ACTIVITY ────────────────────────────────────────────── */}

      <RestrictedSection permission="view_today_activity">
        <div className="mt-4 rounded-3xl border bg-card p-5 shadow-card">
          <div className="mb-5">
            <h3 className="font-semibold flex items-center gap-2">
              <Clock className="w-4 h-4 text-primary" />
              Today's Activity
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Check-ins & Check-outs
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border p-5 hover:shadow-md transition-all">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-emerald-500/10 p-3">
                  <UserCheck className="h-6 w-6 text-emerald-600" />
                </div>
                <div>
                  <p className="text-3xl font-semibold">
                    {dashboardData?.todayCheckIns || 0}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Check-ins Today
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border p-5 hover:shadow-md transition-all">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-amber-500/10 p-3">
                  <Clock className="h-6 w-6 text-amber-600" />
                </div>
                <div>
                  <p className="text-3xl font-semibold">
                    {dashboardData?.todayCheckOuts || 0}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Check-outs Today
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </RestrictedSection>
    </>
  );
}
