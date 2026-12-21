import { useState } from "react";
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
import { hasAccess } from "@/lib/permissions";
import {
  guestRegisterCSV,
  policeRegisterColumns,
  registerCells,
  printGuestRegister,
} from "@/lib/guest-register";
import { normalizeApiError } from "@/lib/api-error";
import { toast } from "sonner";
import {
  police_report,
  server_post_json,
} from "@/services/Serviceconnection";
import {
  Panel,
  Choice,
  TextField,
  Feedback,
  Pager,
} from "./shared";
import { useOperations, rows, str } from "./operations-data";

export function PoliceReportPage() {
  const allowed = hasAccess("view_police_report");
  const [page, setPage] = useState(1);
  const [startDate, setStart] = useState("");
  const [endDate, setEnd] = useState("");
  const [exporting, setExporting] = useState(false);
  const [stayStatus, setStayStatus] = useState("");
  const [search, setSearch] = useState("");
  const [roomNumber, setRoomNumber] = useState("");
  const [filters, setFilters] = useState({
    startDate: "",
    endDate: "",
    bookingStatus: "",
    search: "",
    roomNumber: "",
  });
  const api = useOperations(
    allowed,
    police_report,
    {
      page,
      ...filters,
    },
    "rows",
  );
  const exportCSV = async (print = false) => {
    if (exporting) return;
    setExporting(true);
    const scope = [
      localStorage.getItem("hotel-auth"),
      localStorage.getItem("hotel-id"),
      localStorage.getItem("branch-id"),
    ].join("|");
    try {
      const all: Record<string, unknown>[] = [];
      let total = 0;
      let current = 1;
      do {
        const response = await server_post_json(
          police_report,
          {
            ...filters,
                  page: current,
            limit: 100,
          },
          { cache: "reload" },
        );
        if (
          scope !==
          [
            localStorage.getItem("hotel-auth"),
            localStorage.getItem("hotel-id"),
            localStorage.getItem("branch-id"),
          ].join("|")
        )
          throw new Error("Hotel context changed; export again.");
        all.push(...rows(response.data.data.rows));
        total = Number(response.data.data.total || 0);
        current += 1;
      } while ((current - 1) * 100 < total);
      if (print) {
        printGuestRegister(
          all,
          str(all[0]?.hotelName) ||
            localStorage.getItem("hotel-name") ||
            "Hotel",
          Array.from(
            new Set(all.map((row) => str(row.branchName)).filter(Boolean)),
          ).join(", ") ||
            localStorage.getItem("branch-name") ||
            "All authorized branches",
          `${filters.startDate || "All dates"} to ${filters.endDate || "present"}`,
        );
        return;
      }
      const href = URL.createObjectURL(
        new Blob([guestRegisterCSV(all)], { type: "text/csv;charset=utf-8" }),
      );
      const link = document.createElement("a");
      link.href = href;
      link.download = `guest-register-${filters.startDate || "all"}-${filters.endDate || "all"}.csv`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(href), 1000);
      toast.success(`Exported ${all.length} guest rows`);
    } catch (cause) {
      toast.error(normalizeApiError(cause).message);
    } finally {
      setExporting(false);
    }
  };
  return (
    <>
      <PageHeader
        title="Police Report"
        description="Export guest identification, actual stays, and travel details by arrival date."
        actions={
          allowed && (
            <div className="flex gap-2">
              <Button
                variant="outline"
                disabled={exporting}
                onClick={() => void exportCSV(true)}
              >
                Print
              </Button>
              <Button disabled={exporting} onClick={() => void exportCSV()}>
                {exporting ? "Preparing…" : "Export CSV"}
              </Button>
            </div>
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
          <form
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6"
            onSubmit={(event) => {
              event.preventDefault();
              setFilters({
                startDate,
                endDate,
                bookingStatus: stayStatus,
                search,
                roomNumber,
              });
              setPage(1);
            }}
          >
            <TextField
              required={false}
              label="From Date"
              type="date"
              value={startDate}
              onChange={setStart}
            />
            <TextField
              required={false}
              label="To Date"
              type="date"
              value={endDate}
              onChange={setEnd}
            />
            <TextField
              required={false}
              label="Search Guest"
              value={search}
              onChange={setSearch}
            />
            <TextField
              required={false}
              label="Room"
              value={roomNumber}
              onChange={setRoomNumber}
            />
            <Choice
              required={false}
              label="Stay status"
              value={stayStatus}
              onChange={setStayStatus}
              options={["BOOKED", "CHECKED_IN", "CHECKED_OUT"].map((value) => ({
                value,
                label: value.replaceAll("_", " "),
              }))}
            />
            <div className="flex items-end gap-2">
              <Button type="submit">Apply</Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setStart("");
                  setEnd("");
                  setSearch("");
                  setRoomNumber("");
                  setStayStatus("");
                  setPage(1);
                  setFilters({
                    startDate: "",
                    endDate: "",
                    search: "",
                    roomNumber: "",
                    bookingStatus: "",
                  });
                }}
              >
                Reset
              </Button>
            </div>
          </form>
          <p className="text-sm text-muted-foreground">
            Arrival dates use Asia/Kolkata. Checked-out stays remain in the
            register. Reservations show a planned arrival; departures use actual
            checkout only. Branch access follows the branch selector.
          </p>
          <Panel title="Guest register">
            <Table className="min-w-[1100px] border-collapse border border-border [&_th]:border [&_th]:border-border [&_td]:border [&_td]:border-border [&_td]:p-2 [&_th]:p-2">
              <TableHeader className="sticky top-0 bg-muted">
                <TableRow>
                  {policeRegisterColumns.map((label) => (
                    <TableHead key={label}>{label}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {!api.items.length && !api.loading && (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center">
                      No guests found for the selected filters.
                    </TableCell>
                  </TableRow>
                )}
                {api.items.map((row, index) => (
                  <TableRow key={`${str(row.booking_id)}-${index}`}>
                    {registerCells(row).map((value, column) => (
                      <TableCell key={column}>{value}</TableCell>
                    ))}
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
