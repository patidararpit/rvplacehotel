/**
 * HOURLY billing.
 *
 * 15-minute grace period is retained:
 * - <= 15 min => 1 hour
 * - > 15 min => rounded up to next hour
 */
export function computeHourlyBillingHours(
  checkInRaw: string | Date | null,
  checkOutRaw: string | Date,
): number {
  const start = new Date(checkInRaw ?? "");
  const end = new Date(checkOutRaw);

  const duration = end.getTime() - start.getTime();

  if (
    !Number.isFinite(start.getTime()) ||
    !Number.isFinite(end.getTime()) ||
    duration <= 0
  ) {
    return 1;
  }

  const GRACE_PERIOD_MS = 15 * 60 * 1000;
  const HOUR_MS = 60 * 60 * 1000;

  return Math.max(
    1,
    Math.ceil(Math.max(duration - GRACE_PERIOD_MS, 0) / HOUR_MS),
  );
}

/**
 * Checks whether a guest departed before the scheduled checkout.
 */
export function isEarlyDeparture(
  booking: {
    bookingStatus?: string;
    checkOutDate?: string | null;
    actualCheckOut?: string | null;
  },
  now = new Date(),
): boolean {
  const status = booking.bookingStatus;

  if (status !== "CHECKED_IN" && status !== "CHECKED_OUT") {
    return false;
  }

  const departure =
    status === "CHECKED_OUT" ? new Date(booking.actualCheckOut || "") : now;

  const scheduled = new Date(booking.checkOutDate || "");

  if (
    !Number.isFinite(departure.getTime()) ||
    !Number.isFinite(scheduled.getTime())
  ) {
    return false;
  }

  return departure < scheduled;
}

/**
 * Returns server-provided billing days whenever available.
 *
 * Priority:
 * 1. booking.billingDays
 * 2. booking.billing.billingDays
 * 3. booking.bill.billingDays
 * Missing counts return zero until the server calculation arrives.
 */
export function getBookingBillingDays(booking: {
  billingDays?: number;
  billingCutoffTime?: string;
  bookingStatus?: string;
  checkInDate?: string;
  checkOutDate?: string;
  actualCheckIn?: string | null;
  actualCheckOut?: string | null;

  billing?: {
    billingDays?: number;
    billingCutoffTime?: string;
  } | null;

  bill?: {
    billingDays?: number;
    billingCutoffTime?: string;
  } | null;
}): number {
  // ------------------------------------------------------------
  // SERVER VALUE = SOURCE OF TRUTH
  // ------------------------------------------------------------
  const serverBillingDays = [
    booking.billingDays,
    booking.billing?.billingDays,
    booking.bill?.billingDays,
  ];

  for (const value of serverBillingDays) {
    if (typeof value === "number" && Number.isFinite(value) && value > 0) {
      return value;
    }
  }

  // No browser date arithmetic: wait for the authoritative API count.
  return 0;
}
