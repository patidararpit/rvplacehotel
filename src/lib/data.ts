// Preserve existing typed array items and ignore absent/non-array API collections.
export const asArray = <T>(value: T): T & unknown[] =>
  (Array.isArray(value) ? value.filter((item) => item != null) : []) as T &
    unknown[];

const collectionFields = new Set([
  "rooms",
  "customers",
  "bookings",
  "bills",
  "branches",
  "staff",
  "staffs",
  "addons",
  "orders",
  "items",
  "categories",
  "companies",
  "integrations",
  "notifications",
  "days",
  "recentBookings",
  "revenueTrend",
  "occupancyTrend",
  "availableRooms",
  "occupiedRooms",
  "branchWise",
  "modeWise",
  "dailyTrend",
  "categoryWise",
  "dateWise",
]);
const numericFields = new Set([
  "totalAmount",
  "paidAmount",
  "pendingAmount",
  "grandTotal",
  "price",
  "rentPerNight",
  "hourlyRate",
  "totalRooms",
  "totalBookings",
  "totalRevenue",
  "todayRevenue",
  "occupancyRate",
  "pendingPayments",
  "todayCheckIns",
  "todayCheckOuts",
  "activeBookings",
  "count",
  "currentCount",
  "capacity",
  "floor",
]);
const textFields = new Set([
  "name",
  "email",
  "mobile",
  "roomNumber",
  "roomType",
  "bookingNumber",
  "bookingStatus",
  "paymentStatus",
  "billNumber",
  "billStatus",
  "addonName",
  "categoryName",
  "itemName",
  "orderNumber",
  "branchName",
  "branchCode",
  "companyName",
  "hotelName",
  "gstNumber",
  "gstin",
  "title",
  "message",
  "description",
  "role",
  "designation",
  "state",
  "stateCode",
  "city",
  "country",
]);
/** Validate read DTOs without transforming the server envelope or field names. */
export function assertReadDataShape(data: unknown): void {
  if (data == null) return;
  if (typeof data !== "object") {
    console.warn(
      "[assertReadDataShape] Top-level data is not an object:",
      data,
    );
    return; // soft – don’t block the UI
  }

  const visit = (value: unknown, depth: number): void => {
    if (!value || typeof value !== "object" || depth > 8) return;

    if (Array.isArray(value)) {
      value.forEach((item) => visit(item, depth + 1));
      return;
    }

    for (const [field, item] of Object.entries(value)) {
      if (item == null) continue;

      // ---------- Collection fields ----------
      if (
        collectionFields.has(field) &&
        ![
          "availableRooms",
          "occupiedRooms",
          "revenueTrend",
          "occupancyTrend",
        ].includes(field) &&
        !Array.isArray(item)
      ) {
        console.warn(
          `[assertReadDataShape] Expected array for collection field "${field}", got:`,
          item,
        );
        // soft – continue instead of throw
      }

      // ---------- Numeric fields ----------
      if (numericFields.has(field)) {
        const isValidNumber =
          (typeof item === "number" && Number.isFinite(item)) ||
          (typeof item === "string" &&
            item.trim() !== "" &&
            Number.isFinite(Number(item)));

        if (!isValidNumber) {
          console.warn(
            `[assertReadDataShape] Invalid numeric field "${field}":`,
            item,
          );
        }
      }

      // ---------- Text fields ----------
      if (textFields.has(field)) {
        if (
          typeof item !== "string" &&
          typeof item !== "number" &&
          typeof item !== "boolean"
        ) {
          console.warn(
            `[assertReadDataShape] Invalid text field "${field}":`,
            item,
          );
        }
      }

      visit(item, depth + 1);
    }
  };

  visit(data, 0);
}
