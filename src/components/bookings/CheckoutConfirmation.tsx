import { RefreshCw } from "lucide-react";
import {
  booking_preview,
  server_post_json,
} from "@/services/Serviceconnection";
import { getApiErrorMessage, normalizeApiError } from "@/lib/api-error";
import { useEffect, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { checkoutInputs, checkoutInputToIso } from "@/lib/checkout-time";
import { isEarlyDeparture } from "@/lib/stay-billing";

type CheckoutBooking = {
  _id?: string;
  booking_id?: string;
  bookingType?: "DAILY" | "HOURLY";
  billingCutoffTime?: string;
  billing?: { billingCutoffTime?: string };
  checkOutDate: string;
  checkInDate: string;
  actualCheckIn?: string | null;
  bookingStatus: string;
};

export function CheckoutConfirmation({
  booking,
  roomId,
  onCancel,
  onContinue,
}: {
  booking: CheckoutBooking;
  roomId: string;
  onCancel: () => void;
  onContinue: (checkoutAt: string) => void | Promise<void>;
}) {
  const [inputs, setInputs] = useState(() => checkoutInputs());
  const [error, setError] = useState("");
  const [isNavigating, setIsNavigating] = useState(false);
  const navigatingRef = useRef(false);
  const [preview, setPreview] = useState<{
    checkoutAt: string;
    billingDays: number;
    billingHours: number;
    roomAmount: number;
    roomRatePerDay: number;
    roomRatePerHour: number;
    billingCutoffTime: string;
  } | null>(null);
  const selected = checkoutInputToIso(inputs.date, inputs.time);
  const early = isEarlyDeparture(
    booking,
    selected ? new Date(selected) : new Date(),
  );
  const bookingId = booking._id || booking.booking_id;
  const checkIn = booking.actualCheckIn || booking.checkInDate;
  useEffect(() => {
    if (!selected || new Date(selected) < new Date(checkIn)) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await server_post_json(
          booking_preview,
          {
            booking_id: bookingId,
            room_id: roomId,
            branch_id: localStorage.getItem("branch-id"),
            bookingType: booking.bookingType || "DAILY",
            checkInDate: checkIn,
            checkOutDate: selected,
            checkout_at: selected,
          },
          { signal: controller.signal, cache: "no-store" },
        );
        if (controller.signal.aborted) return;
        if (!response.data?.success)
          throw new Error(response.data?.message || "Unable to calculate stay");
        setPreview({ ...response.data.data, checkoutAt: selected });
        setError("");
      } catch (error) {
        if (
          !controller.signal.aborted &&
          normalizeApiError(error).kind !== "cancelled"
        )
          setError(getApiErrorMessage(error, "Unable to calculate stay"));
      }
    }, 150);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [selected, checkIn, bookingId, roomId, booking.bookingType]);
  const ready = preview?.checkoutAt === selected;
  const format = (value: string) =>
    new Date(value).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (navigatingRef.current) return;
    const form = new FormData(event.currentTarget);
    const checkoutIso = checkoutInputToIso(
      String(form.get("checkoutDate") || ""),
      String(form.get("checkoutTime") || ""),
    );
    if (!checkoutIso)
      return setError("Please select a valid checkout date and time.");
    const arrival = new Date(booking.actualCheckIn || booking.checkInDate);
    if (!Number.isFinite(arrival.getTime()) || new Date(checkoutIso) < arrival)
      return setError("Checkout cannot be before check-in.");
    navigatingRef.current = true;
    setIsNavigating(true);
    setError("");
    try {
      await onContinue(checkoutIso);
    } catch (error) {
      navigatingRef.current = false;
      setIsNavigating(false);
      setError(
        getApiErrorMessage(error, "Unable to open checkout. Please try again."),
      );
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !navigatingRef.current) onCancel();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {early ? "Confirm Early Checkout" : "Confirm Checkout"}
          </DialogTitle>
          <DialogDescription>
            Confirm the actual departure time in Asia/Kolkata (IST). The booking
            is checked out only after billing and payment.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2 rounded-lg border border-border p-3 text-sm">
            <p>
              <span className="font-medium">Actual / Effective Check-In: </span>
              {format(checkIn)}
            </p>
            <p>
              <span className="font-medium">Scheduled Check-Out: </span>
              {format(booking.checkOutDate)}
            </p>
            <p>
              <span className="font-medium">Hotel Billing Cutoff: </span>
              {booking.bookingType === "HOURLY"
                ? "Hourly booking"
                : `${preview?.billingCutoffTime || booking.billingCutoffTime || booking.billing?.billingCutoffTime || "Loading…"} daily`}
            </p>
            <p>
              <span className="font-medium">Confirmed Checkout: </span>
              {selected ? format(selected) : "Select a valid date and time"}
            </p>
            <div aria-live="polite" role="status">
              <p className="font-medium">Current Stay Calculation</p>
              {ready && preview ? (
                <>
                  <p>
                    {booking.bookingType === "HOURLY"
                      ? `${preview.billingHours} Billing Hour${preview.billingHours === 1 ? "" : "s"}`
                      : `${preview.billingDays} Billing Day${preview.billingDays === 1 ? "" : "s"}`}
                  </p>
                  <p>
                    Room: ₹
                    {booking.bookingType === "HOURLY"
                      ? preview.roomRatePerHour
                      : preview.roomRatePerDay}{" "}
                    ×{" "}
                    {booking.bookingType === "HOURLY"
                      ? preview.billingHours
                      : preview.billingDays}{" "}
                    = ₹{preview.roomAmount}
                  </p>
                </>
              ) : (
                <p>Calculating selected stay…</p>
              )}
            </div>
          </div>
          <h3 className="text-sm font-medium">Confirm Checkout Date / Time</h3>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm font-medium">
              Checkout Date
              <input
                required
                type="date"
                name="checkoutDate"
                disabled={isNavigating}
                aria-label="Checkout Date"
                value={inputs.date}
                onChange={(event) => {
                  setInputs((previous) => ({
                    ...previous,
                    date: event.target.value,
                  }));
                  setError("");
                }}
                className="mt-1 block w-full rounded-lg border border-border bg-background p-2"
              />
            </label>
            <label className="text-sm font-medium">
              Checkout Time
              <input
                required
                type="time"
                step="1"
                name="checkoutTime"
                disabled={isNavigating}
                aria-label="Checkout Time"
                value={inputs.time}
                onChange={(event) => {
                  setInputs((previous) => ({
                    ...previous,
                    time: event.target.value,
                  }));
                  setError("");
                }}
                className="mt-1 block w-full rounded-lg border border-border bg-background p-2"
              />
            </label>
          </div>
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={isNavigating}
              onClick={onCancel}
              className="rounded-lg border border-border px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isNavigating}
              aria-busy={isNavigating}
              className="rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground"
            >
              {isNavigating ? (
                <span role="status" className="inline-flex items-center gap-2">
                  <RefreshCw
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin"
                  />
                  Opening checkout...
                </span>
              ) : (
                "Continue to Checkout"
              )}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
