import { createFileRoute } from "@tanstack/react-router";
import BookingsPage from "@/components/bookings/BookingsPage";

export const Route = createFileRoute("/app/bookings/")({
  component: BookingList,
  validateSearch: (
    search: Record<string, unknown>,
  ): { bookingId?: string } => ({
    bookingId:
      typeof search.bookingId === "string" ? search.bookingId : undefined,
  }),
});
function BookingList() {
  const { bookingId } = Route.useSearch();
  return <BookingsPage viewBookingId={bookingId} />;
}
