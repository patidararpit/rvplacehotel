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
import { createFileRoute } from "@tanstack/react-router";
import {
  Building2,
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  MapPin,
  QrCode,
  RefreshCw,
} from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useMemo, useState } from "react";

import {
  public_booking_link,
  server_post_json,
} from "../services/Serviceconnection";

export const Route = createFileRoute("/app/online-booking/")({
  component: RouteComponent,
});

type BookingLinkResponse = {
  success?: boolean;
  message?: string;
  data?: {
    branchId?: string;
    branchName?: string;
    branchCode?: string;
    hotelId?: string;
    token?: string;
    bookingUrl?: string;

    hotel?: {
      hotelName?: string;
      logo?: string;
      city?: string;
      state?: string;
      country?: string;
    };

    branch?: {
      branchName?: string;
      branchCode?: string;
      address?: string;
      city?: string;
      state?: string;
      stateCode?: string;
      country?: string;
    };
  };
};

function getBranchId() {
  if (typeof window === "undefined") {
    return "";
  }

  return localStorage.getItem("branch-id") || "";
}

function RouteComponent() {
  const scheduleTimeout = useSafeTimeout();

  const {
    actionError,
    clearActionError,
    reportActionError,
    runAction,
    isActionPending,
  } = useAsyncAction();
  const startRequest = useLatestRequest();
  const loadBookingLink = useLatestCallback(
    async (isRefresh: boolean = false, background = false) => {
      const request = startRequest("loadBookingLink");
      clearActionError();

      if (!branchId) {
        setError(
          "Branch information was not found. Please select a branch first.",
        );
        setLoading(false);
        return;
      }

      const cacheKey = `online-booking-link-${branchId}`;

      try {
        let hasCache = false;

        // ============================================================
        // 1. LOAD CACHE FIRST
        // ============================================================

        if (!isRefresh) {
          try {
            const cachedRaw = getPageCache(cacheKey);

            if (cachedRaw) {
              const cached = JSON.parse(cachedRaw);

              if (cached?.bookingUrl) {
                hasCache = true;

                // Show cached data instantly
                setBookingData(cached);

                // Generate QR from cached URL
                await generateQr(cached.bookingUrl);
                if (!request.isCurrent()) return;

                setLoading(false);
              }
            }
          } catch (cacheError) {
            if (!request.isCurrent()) return;

            logClientError("Dashboard operation failed", cacheError);
          }
        }

        // ============================================================
        // 2. LOADING STATE
        // ============================================================

        if (isRefresh) {
          setLoading(false);
        } else if (!background && !hasCache) {
          setLoading(true);
        }

        setError("");

        // ============================================================
        // 3. FETCH LATEST DATA
        // ============================================================

        const response = await server_post_json(
          public_booking_link,
          {
            branch_id: branchId,
          },
          { signal: request.signal, cache: isRefresh ? "reload" : "default" },
        );
        if (!request.isCurrent()) return;

        const result = response.data as BookingLinkResponse;

        if (!result?.success) {
          throw new Error(result?.message || "Unable to load booking link.");
        }

        const data = result.data;

        if (!data?.bookingUrl) {
          throw new Error(
            "Public booking link was not returned by the server.",
          );
        }

        // ============================================================
        // 4. UPDATE UI
        // ============================================================

        setBookingData(data);

        // Generate latest QR
        await generateQr(data.bookingUrl);
        if (!request.isCurrent()) return;

        // ============================================================
        // 5. SAVE TO SESSION CACHE
        // ============================================================

        try {
          setPageCache(
            cacheKey,
            JSON.stringify({
              ...data,
              updatedAt: Date.now(),
            }),
          );
        } catch (cacheError) {
          if (!request.isCurrent()) return;

          logClientError("Dashboard operation failed", cacheError);
        }
      } catch (err) {
        if (!request.isCurrent()) return;

        if (normalizeApiError(err).kind === "cancelled") return;
        reportActionError(err);

        logClientError("Dashboard operation failed", err);

        if (!bookingData?.bookingUrl) {
          setError(
            getApiErrorMessage(
              err,
              "Unable to complete this request. Please try again.",
            ),
          );
        }
      } finally {
        if (request.isCurrent()) {
          setLoading(false);
        }
      }
    },
  );
  useReadCacheRefresh(() => {
    loadBookingLink(false, true);
  });

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState("");

  const [bookingData, setBookingData] = useState<
    BookingLinkResponse["data"] | null
  >(null);

  const branchId = useMemo(() => getBranchId(), []);

  const generateQr = async (bookingUrl: string) => {
    try {
      setGenerating(true);
      setError("");

      const qr = await QRCode.toDataURL(bookingUrl, {
        width: 720,
        margin: 2,
        errorCorrectionLevel: "H",
      });

      setQrDataUrl(qr);
    } catch (err) {
      logClientError("Dashboard operation failed", err);

      setError("Unable to generate QR code.");
    } finally {
      setGenerating(false);
    }
  };

  useEffect(() => {
    loadBookingLink();
  }, [branchId, loadBookingLink]);

  const handleCopy = async () => {
    if (!bookingData?.bookingUrl) {
      return;
    }

    try {
      await navigator.clipboard.writeText(bookingData.bookingUrl);

      setCopied(true);

      scheduleTimeout(() => {
        setCopied(false);
      }, 2000);
    } catch {
      setError("Unable to copy booking link.");
    }
  };

  const handleDownload = () => {
    if (!qrDataUrl) {
      return;
    }

    const link = document.createElement("a");

    link.href = qrDataUrl;

    link.download = `${bookingData?.branchCode || "hotel"}-online-booking-qr.png`;

    document.body.appendChild(link);

    link.click();

    document.body.removeChild(link);
  };

  const handleOpenBookingPage = () => {
    if (!bookingData?.bookingUrl) {
      return;
    }

    window.open(bookingData.bookingUrl, "_blank", "noopener,noreferrer");
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
          Loading online booking...
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <ApiErrorAlert error={actionError} />

      {/* Header */}

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10">
              <QrCode className="h-6 w-6 text-primary" />
            </div>

            <div>
              <h1 className="text-2xl font-semibold tracking-tight">
                Online Booking
              </h1>

              <p className="mt-1 text-sm text-muted-foreground">
                Let guests book rooms directly by scanning your QR code.
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => loadBookingLink(true)}
          disabled={loading || generating}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border px-4 text-sm font-medium transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw
            className={`h-4 w-4 ${generating ? "animate-spin" : ""}`}
          />
          Refresh
        </button>
      </div>

      {/* Information */}

      <div className="rounded-xl border bg-muted/30 p-4">
        <p className="text-xs font-medium leading-5 text-muted-foreground">
          How it works: This QR code is permanently connected to this hotel
          branch. Guests can scan it, select their dates and available room,
          enter their details, and create a booking. The booking is saved in the
          same system used by the hotel dashboard.
        </p>
      </div>

      {/* Error */}

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          {error}
        </div>
      )}

      {bookingData && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
          {/* Left */}

          <div className="space-y-6">
            <div className="rounded-2xl border bg-card p-5 shadow-sm">
              <div className="mb-5 flex items-start gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                  <Building2 className="h-5 w-5 text-primary" />
                </div>

                <div>
                  <h2 className="font-semibold">Booking Link</h2>

                  <p className="mt-1 text-xs text-muted-foreground">
                    Share this link with guests or use the QR code.
                  </p>
                </div>
              </div>

              {/* Hotel / Branch */}

              <div className="mb-5 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border p-3">
                  <p className="text-xs text-muted-foreground">Hotel</p>

                  <p className="mt-1 text-sm font-medium">
                    {bookingData.hotel?.hotelName || "Hotel"}
                  </p>
                </div>

                <div className="rounded-xl border p-3">
                  <p className="text-xs text-muted-foreground">Branch</p>

                  <p className="mt-1 text-sm font-medium">
                    {bookingData.branch?.branchName ||
                      bookingData.branchName ||
                      "Main Branch"}
                  </p>
                </div>
              </div>

              {/* Address */}

              {(bookingData.branch?.address ||
                bookingData.branch?.city ||
                bookingData.branch?.state) && (
                <div className="mb-5 flex gap-2 rounded-xl border p-3">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />

                  <p className="text-sm text-muted-foreground">
                    {[
                      bookingData.branch?.address,
                      bookingData.branch?.city,
                      bookingData.branch?.state,
                      bookingData.branch?.country,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                </div>
              )}

              {/* Public URL */}

              <div>
                <label className="mb-2 block text-xs font-medium text-muted-foreground">
                  Public Booking URL
                </label>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <div className="min-w-0 flex-1 rounded-lg border bg-muted/30 px-3 py-2.5">
                    <p className="break-all text-sm">
                      {bookingData.bookingUrl}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border px-4 text-sm font-medium transition hover:bg-muted"
                  >
                    {copied ? (
                      <>
                        <Check className="h-4 w-4" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Actions */}

              <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={handleOpenBookingPage}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90"
                >
                  <ExternalLink className="h-4 w-4" />
                  Open Booking Page
                </button>

                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={!qrDataUrl}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border px-4 text-sm font-medium transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Download className="h-4 w-4" />
                  Download QR
                </button>
              </div>
            </div>

            {/* Permanent QR */}

            <div className="rounded-xl border p-4">
              <div className="flex gap-3">
                <QrCode className="mt-0.5 h-5 w-5 shrink-0 text-primary" />

                <div>
                  <p className="text-sm font-medium">Permanent QR code</p>

                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    This QR is permanently connected to this branch. You can
                    print it and continue using the same QR. It does not
                    automatically expire.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* QR Preview */}

          <div className="rounded-2xl border bg-card p-5 shadow-sm">
            <div className="mb-5">
              <h2 className="font-semibold">QR Preview</h2>

              <p className="mt-1 text-xs text-muted-foreground">
                Guests can scan this QR code using their phone camera.
              </p>
            </div>

            <div className="flex min-h-[360px] items-center justify-center rounded-2xl border bg-white p-6">
              {generating ? (
                <div className="flex flex-col items-center gap-3 text-sm text-muted-foreground">
                  <Loader2 className="h-7 w-7 animate-spin" />
                  Generating QR...
                </div>
              ) : qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="Online booking QR code"
                  className="h-auto w-full max-w-[320px]"
                />
              ) : (
                <div className="text-center text-sm text-muted-foreground">
                  QR code unavailable
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleDownload}
              disabled={!qrDataUrl}
              className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              Download QR Code
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
