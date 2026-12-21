import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { hasAccess, isManagement } from "@/lib/permissions";
import {
  laundry_list,
  laundry_create_update,
  booking_list,
  get_addon_list,
} from "@/services/Serviceconnection";
import {
  Panel,
  Choice,
  TextField,
  SaveButton,
  Feedback,
  Pager,
} from "./shared";
import {
  useOperations,
  useChoices,
  rows,
  str,
  refName,
  money,
} from "./operations-data";

export function LaundryPage() {
  const allowed = hasAccess("view_laundry", "manage_laundry");
  const manage = hasAccess("manage_laundry");
  const [page, setPage] = useState(1);
  const [booking, setBooking] = useState("");
  const [addon, setAddon] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [notes, setNotes] = useState("");
  const api = useOperations(allowed, laundry_list, { page }, "laundry");
  const choices = useChoices(manage, {
    bookings: booking_list,
    addons: get_addon_list,
  });
  return (
    <>
      <PageHeader
        title="Laundry"
        description="Track guest laundry. Delivered services are included automatically when the room invoice is generated or updated."
        actions={
          hasAccess("view_addons") && (
            <Button variant="outline" asChild>
              <Link to="/app/addons">
                {isManagement()
                  ? "Manage Addons / service prices"
                  : "View service prices"}
              </Link>
            </Button>
          )
        }
      />
      <Feedback
        allowed={allowed}
        loading={api.loading}
        error={api.error}
        reload={api.reload}
      />
      {allowed && (
        <>
          {manage && (
            <Panel title="Collect guest laundry">
              <Feedback
                allowed
                loading={false}
                error={choices.error}
                reload={choices.reload}
              />
              <form
                className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
                onSubmit={async (event) => {
                  event.preventDefault();
                  if (
                    await api.mutate(laundry_create_update, {
                      booking_id: booking,
                      addon_id: addon,
                      quantity: Number(quantity),
                      notes,
                    })
                  )
                    setNotes("");
                }}
              >
                <Choice
                  label="Checked-in booking"
                  value={booking}
                  onChange={setBooking}
                  options={rows(choices.data.bookings?.bookings)
                    .filter((row) => row.bookingStatus === "CHECKED_IN")
                    .map((row) => ({
                      value: str(row.booking_id),
                      label: `${str(row.bookingNumber)} · ${str(row.customerName)}`,
                    }))}
                />
                <Choice
                  label="Laundry service"
                  value={addon}
                  onChange={setAddon}
                  options={rows(choices.data.addons?.addons)
                    .filter((row) => row.isActive !== false)
                    .map((row) => ({
                      value: str(row.addon_id),
                      label: `${str(row.addonName)} · ${money(row.price)}`,
                    }))}
                />
                <TextField
                  label="Quantity"
                  type="number"
                  min="1"
                  step="1"
                  value={quantity}
                  onChange={setQuantity}
                />
                <TextField
                  required={false}
                  label="Notes"
                  value={notes}
                  onChange={setNotes}
                />
                <div className="flex items-end">
                  <SaveButton saving={api.saving} label="Collect laundry" />
                </div>
              </form>
            </Panel>
          )}
          <Panel title="Laundry records">
            <Table>
              <TableHeader>
                <TableRow>
                  {[
                    "Booking",
                    "Service",
                    "Quantity",
                    "Charge",
                    "Status",
                    "Actions",
                  ].map((label) => (
                    <TableHead key={label}>{label}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {!api.items.length && !api.loading && (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="text-center text-muted-foreground"
                    >
                      No laundry records found.
                    </TableCell>
                  </TableRow>
                )}
                {api.items.map((row) => (
                  <TableRow key={str(row.laundry_id)}>
                    <TableCell>
                      {refName(row.bookingId, "bookingNumber")}
                    </TableCell>
                    <TableCell>{str(row.serviceName)}</TableCell>
                    <TableCell>{str(row.quantity)}</TableCell>
                    <TableCell>{money(row.total)}</TableCell>
                    <TableCell>{str(row.status)}</TableCell>
                    <TableCell>
                      {manage &&
                        !["DELIVERED", "CANCELLED"].includes(
                          str(row.status),
                        ) && (
                          <div className="flex flex-wrap gap-2">
                            {["WASHING", "READY", "DELIVERED", "CANCELLED"]
                              .filter((value) => value !== row.status)
                              .map((value) => (
                                <Button
                                  key={value}
                                  variant="outline"
                                  size="sm"
                                  disabled={api.saving}
                                  onClick={() =>
                                    void api.mutate(laundry_create_update, {
                                      laundry_id: row.laundry_id,
                                      status: value,
                                    })
                                  }
                                >
                                  {value}
                                </Button>
                              ))}
                          </div>
                        )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pager
              page={page}
              total={Number(api.data.total || 0)}
              onChange={setPage}
            />
          </Panel>
        </>
      )}
    </>
  );
}
