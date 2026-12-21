import { createFileRoute } from "@tanstack/react-router";
import BookingsPage from "@/components/bookings/BookingsPage";

export const Route = createFileRoute("/app/bookings/addBooking")({
  component: BookingEditor,
  validateSearch: (
    search: Record<string, unknown>,
  ): { bookingId?: string } => ({
    bookingId:
      typeof search.bookingId === "string"
        ? search.bookingId
        : typeof search.booking_id === "string"
          ? search.booking_id
          : undefined,
  }),
});
function BookingEditor() {
  const { bookingId } = Route.useSearch();
  return (
    <BookingsPage
      key={bookingId || "create"}
      editor
      editBookingId={bookingId}
    />
  );
}
