import { toast } from "sonner";
import { normalizeApiError } from "@/lib/api-error";
import {
  exportDisplayedReport,
  printDisplayedReport,
} from "@/lib/guest-register";
import { useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Link } from "@tanstack/react-router";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { isEmployee, isManagement } from "@/lib/permissions";
import {
  attendance_list,
  attendance_save,
  salary_set,
  salary_payment,
  salary_list,
  staff_list,
  server_post_json,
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
  today,
} from "./operations-data";

export function StaffActivityPage({
  reportOnly = false,
  staffId = "",
}: { reportOnly?: boolean; staffId?: string } = {}) {
  const reportRef = useRef<HTMLDivElement>(null);
  const manage = isManagement();
  const employee = isEmployee();
  const allowed = manage || employee;
  const [tab, setTab] = useState<"attendance" | "leave" | "payout">(
    "attendance",
  );
  const [filterStaff, setFilterStaff] = useState(staffId);
  const [rangeStart, setRangeStart] = useState("");
  const [rangeEnd, setRangeEnd] = useState("");
  const [leavePage, setLeavePage] = useState(1);
  const [scheduleLeave, setScheduleLeave] = useState(false);
  const [leaveStart, setLeaveStart] = useState(today());
  const [leaveEnd, setLeaveEnd] = useState(today());
  const [payType, setPayType] = useState("PAID");
  const [approvalStatus, setApprovalStatus] = useState("APPROVED");
  const [exporting, setExporting] = useState(false);
  const [page, setPage] = useState(1);
  const [salaryPage, setSalaryPage] = useState(1);
  const [staff, setStaff] = useState(staffId);
  const [date, setDate] = useState(reportOnly || employee ? "" : today());
  const [paymentDate, setPaymentDate] = useState(today());
  const [status, setStatus] = useState("PRESENT");
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveReason, setLeaveReason] = useState("");
  const [leaveType, setLeaveType] = useState("LEAVE");
  const [deductSalary, setDeductSalary] = useState(false);
  const [month, setMonth] = useState(today().slice(0, 7));
  const [monthlySalary, setMonthlySalary] = useState("0");
  const [revisionOpen, setRevisionOpen] = useState(false);
  const [effectiveFrom, setEffectiveFrom] = useState(today());
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [paymentDraft, setPaymentDraft] = useState<{
    context: string;
    value: string;
  } | null>(null);
  const [deductionOverrides, setDeductionOverrides] = useState<{
    context: string;
    values: Record<string, boolean>;
  } | null>(null);
  const paymentKey = useRef(crypto.randomUUID());
  const api = useOperations(
    allowed,
    attendance_list,
    {
      page,
      date,
      salaryMonth: month,
      includeLeaves: true,
      ...(rangeStart && { startDate: rangeStart }),
      ...(rangeEnd && { endDate: rangeEnd }),
      ...(staffId || filterStaff ? { staff_id: staffId || filterStaff } : {}),
    },
    "attendance",
  );
  const salary = useOperations(
    allowed,
    salary_list,
    {
      page: salaryPage,
      salaryMonth: month,
      ...(staffId || filterStaff ? { staff_id: staffId || filterStaff } : {}),
    },
    "salaries",
  );
  const detail = useOperations(
    allowed && Boolean(staffId || staff),
    salary_list,
    { salaryMonth: month, staff_id: staffId || staff },
    "salaries",
  );
  const leaves = useOperations(
    allowed,
    attendance_list,
    {
      mode: "LEAVE",
      page: leavePage,
      salaryMonth: month,
      ...(rangeStart && { startDate: rangeStart }),
      ...(rangeEnd && { endDate: rangeEnd }),
      ...(staffId || filterStaff ? { staff_id: staffId || filterStaff } : {}),
    },
    "leaves",
  );
  const choices = useChoices(manage, { staff: staff_list });
  const staffOptions = rows(
    choices.data.staff?.items || choices.data.staff?.staff,
  ).map((row) => ({
    value: str(row.staff_id || row.user_id),
    label: str(row.name),
  }));
  const selectStaff = (value: string) => {
    setStaff(value);
    const selected =
      detail.items.find((row) => row.staff_id === value) ||
      salary.items.find((row) => row.staff_id === value) ||
      rows(choices.data.staff?.items || choices.data.staff?.staff).find(
        (row) => (row.staff_id || row.user_id) === value,
      );
    setMonthlySalary(
      str(selected?.currentMonthlySalary ?? selected?.monthlySalary ?? 0),
    );
    setReason("");
    setNotes("");
    setEffectiveFrom(today());
    setPaymentDraft(null);
    setDeductionOverrides(null);
    paymentKey.current = crypto.randomUUID();
  };
  const selectedSalary =
    detail.items.find(
      (row) => row.staff_id === (staffId || staff) && row.salaryMonth === month,
    ) ||
    salary.items.find(
      (row) => row.staff_id === (staffId || staff) && row.salaryMonth === month,
    ) ||
    (employee && salary.items[0]?.salaryMonth === month
      ? salary.items[0]
      : undefined);
  const payoutContext = `${localStorage.getItem("hotel-id")}:${localStorage.getItem("branch-id")}:${staffId || staff}:${month}`;
  const payoutCompleted = selectedSalary?.payoutStatus === "PAID";
  const payoutDays: Array<Record<string, unknown> & { deductSalary: boolean }> =
    rows(selectedSalary?.leaveDetails).map((day) => ({
      ...day,
      deductSalary:
        deductionOverrides?.context === payoutContext &&
        Object.prototype.hasOwnProperty.call(
          deductionOverrides.values,
          str(day.date),
        )
          ? deductionOverrides.values[str(day.date)]
          : day.deductSalary === true,
    }));
  const payoutDeductionDays = payoutDays.filter(
    (day) => day.deductSalary,
  ).length;
  const payoutDeduction =
    Math.round(
      Number(selectedSalary?.dailyRate || 0) * payoutDeductionDays * 100,
    ) / 100;
  const payoutNet =
    payoutCompleted && deductionOverrides?.context !== payoutContext
      ? Number(selectedSalary?.netPayable || 0)
      : Math.max(
          0,
          Math.round(
            (Number(selectedSalary?.grossSalary || 0) - payoutDeduction) * 100,
          ) / 100,
        );
  const payoutPending = Math.max(
    0,
    Math.round((payoutNet - Number(selectedSalary?.paidAmount || 0)) * 100) /
      100,
  );
  const payment =
    paymentDraft?.context === payoutContext
      ? paymentDraft.value
      : String(payoutPending);
  const exportExcel = async (kind: "attendance" | "leave" | "payout") => {
    if (exporting) return;
    setExporting(true);
    const scope = () =>
      [
        localStorage.getItem("hotel-auth"),
        localStorage.getItem("hotel-id"),
        localStorage.getItem("branch-id"),
      ].join("|");
    const initialScope = scope();
    try {
      const all: Record<string, unknown>[] = [];
      for (let page = 1, total = Infinity; all.length < total; page++) {
        const payload = {
          salaryMonth: month,
          staff_id: staffId || filterStaff || undefined,
          page,
          limit: 100,
          ...(kind === "leave"
            ? { mode: "LEAVE" }
            : kind === "attendance"
              ? { includeLeaves: true, date: date || undefined }
              : {}),
          ...(kind !== "payout" && rangeStart ? { startDate: rangeStart } : {}),
          ...(kind !== "payout" && rangeEnd ? { endDate: rangeEnd } : {}),
        };
        const response = await server_post_json(
          kind === "payout" ? salary_list : attendance_list,
          payload,
          { cache: "reload" },
        );
        if (scope() !== initialScope)
          throw new Error("Branch or account changed; export again");
        const data = response.data.data;
        const entries = rows(
          data[
            kind === "payout"
              ? "salaries"
              : kind === "leave"
                ? "leaves"
                : "attendance"
          ],
        );
        all.push(...entries);
        total = Number(data.total || 0);
        if (!entries.length) break;
      }
      const data = all.map((row) =>
        kind === "attendance"
          ? {
              Staff: refName(row.staffId),
              Date: str(row.date),
              Status: str(row.status),
              "Leave type": str(row.payType || row.leaveType),
              Reason: str(row.reason || row.notes),
            }
          : kind === "leave"
            ? {
                Staff: refName(row.staffId),
                "Start date": str(row.startDate),
                "End date": str(row.endDate),
                Reason: str(row.reason),
                "Leave type": str(row.leaveType),
                "Paid / unpaid": str(row.payType),
                "Deduct salary": row.deductSalary ? "Yes" : "No",
                Approval: str(row.approvalStatus),
              }
            : {
                Staff: str(row.name),
                Period: month,
                "Monthly salary": Number(row.monthlySalary),
                Present: Number(row.presentDays),
                Absent: Number(row.absentDays),
                "Paid leave": Number(row.paidLeaveDays || 0),
                "Unpaid leave": Number(row.unpaidLeaveDays || 0),
                "Approved leave": Number(
                  row.approvedLeaveDays || row.leaveDays || 0,
                ),
                "Deduction days": Number(row.deductionDays),
                "Leave deduction": Number(row.deductionAmount),
                Gross: Number(row.grossSalary),
                "Final payable": Number(row.netPayable),
                Paid: Number(row.paidAmount),
                Pending: Number(row.pendingAmount),
                Status: str(row.payoutStatus),
                "Payout date": str(row.lastPayoutDate),
              },
      );
      const XLSX = await import("xlsx");
      if (scope() !== initialScope)
        throw new Error("Branch or account changed; export again");
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(
        workbook,
        XLSX.utils.json_to_sheet(data, {
          header:
            kind === "attendance"
              ? ["Staff", "Date", "Status", "Leave type", "Reason"]
              : kind === "leave"
                ? [
                    "Staff",
                    "Start date",
                    "End date",
                    "Reason",
                    "Leave type",
                    "Paid / unpaid",
                    "Deduct salary",
                    "Approval",
                  ]
                : [
                    "Staff",
                    "Period",
                    "Monthly salary",
                    "Present",
                    "Absent",
                    "Paid leave",
                    "Unpaid leave",
                    "Approved leave",
                    "Deduction days",
                    "Leave deduction",
                    "Gross",
                    "Final payable",
                    "Paid",
                    "Pending",
                    "Status",
                    "Payout date",
                  ],
        }),
        kind,
      );
      if (kind === "payout") {
        const history = all.flatMap((row) =>
          rows(row.payments).map((payment) => ({
            Staff: str(row.name),
            Period: str(payment.salaryMonth),
            Date: str(payment.expenseDate),
            Amount: Number(payment.amount),
            Status: "PAID",
            ...Object.fromEntries(
              Object.entries(
                (payment.salaryDetails || {}) as Record<string, unknown>,
              ).filter(([key]) => key !== "leaveDetails"),
            ),
            "Leave details": JSON.stringify(
              (payment.salaryDetails as Record<string, unknown> | undefined)
                ?.leaveDetails || [],
            ),
          })),
        );
        XLSX.utils.book_append_sheet(
          workbook,
          XLSX.utils.json_to_sheet(history),
          "Payout snapshots",
        );
        const leaveHistory = all.flatMap((row) =>
          rows(row.payments).flatMap((payment) =>
            rows(
              (payment.salaryDetails as Record<string, unknown> | undefined)
                ?.leaveDetails,
            ).map((day) => ({
              Staff: str(row.name),
              Period: str(payment.salaryMonth),
              "Payout date": str(payment.expenseDate),
              Date: str(day.date),
              Type: str(day.leaveType),
              "Paid / unpaid": str(day.payType),
              Reason: str(day.reason),
              "Deduct salary": day.deductSalary ? "Yes" : "No",
            })),
          ),
        );
        XLSX.utils.book_append_sheet(
          workbook,
          XLSX.utils.json_to_sheet(leaveHistory),
          "Payout leave details",
        );
      }
      XLSX.writeFile(workbook, `Staff_${kind}_${month}.xlsx`);
    } catch (error) {
      toast.error(normalizeApiError(error).message);
    } finally {
      setExporting(false);
    }
  };
  const saveAttendance = async (asLeave = false) => {
    if (asLeave) {
      if (
        await leaves.mutate(attendance_save, {
          mode: "LEAVE",
          staff_id: staff,
          startDate: leaveStart,
          endDate: leaveEnd,
          leaveType,
          payType,
          reason: leaveReason,
          deductSalary,
          approvalStatus,
        })
      ) {
        setLeaveOpen(false);
        setScheduleLeave(false);
        setStatus("PRESENT");
        setTab("leave");
        setLeaveReason("");
        setMonth(leaveStart.slice(0, 7));
        setDate("");
        setRangeStart("");
        setRangeEnd("");
        setLeavePage(1);
        await api.reload();
        await salary.reload();
        await detail.reload();
      }
      return;
    }
    if (!date) {
      toast.error("Select an attendance date before saving");
      return;
    }
    const saved = await api.mutate(attendance_save, {
      staff_id: staff,
      date,
      status,
      ...(["LEAVE", "OFF", "ABSENT"].includes(status)
        ? { reason: leaveReason, leaveType, deductSalary }
        : {}),
    });
    if (saved) {
      setLeaveOpen(false);
      setLeaveReason("");
      setDeductSalary(false);
      await salary.reload();
      await detail.reload();
    }
  };
  return (
    <div ref={reportRef}>
      <PageHeader
        title={
          employee ? "My attendance & salary" : "Staff attendance & salary"
        }
        description={
          employee
            ? "View your attendance, salary, payments, and pending amount. Your admin manages these records."
            : "Manage staff attendance, salary, and payments."
        }
        actions={
          manage &&
          !reportOnly && (
            <Button variant="outline" asChild>
              <Link to="/app/staff">Staff records</Link>
            </Button>
          )
        }
      />
      {allowed && !reportOnly && (
        <div data-report-controls className="flex gap-2 mb-4">
          <Button
            variant="outline"
            disabled={api.loading || salary.loading}
            onClick={() =>
              reportRef.current &&
              exportDisplayedReport(
                reportRef.current,
                `Staff attendance and salary ${month}`,
              )
            }
          >
            Export CSV (displayed)
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              reportRef.current &&
              printDisplayedReport(
                reportRef.current,
                `Staff attendance and salary ${month}`,
              )
            }
          >
            Print
          </Button>
        </div>
      )}
      {allowed && (
        <div data-report-controls className="my-4 space-y-4">
          <div
            role="tablist"
            aria-label="Staff activity"
            className="flex gap-2"
          >
            <Button
              role="tab"
              aria-selected={tab === "attendance"}
              variant={tab === "attendance" ? "default" : "outline"}
              onClick={() => setTab("attendance")}
            >
              Attendance
            </Button>
            <Button
              role="tab"
              aria-selected={tab === "leave"}
              variant={tab === "leave" ? "default" : "outline"}
              onClick={() => setTab("leave")}
            >
              Leave
            </Button>
            <Button
              role="tab"
              aria-selected={tab === "payout"}
              variant={tab === "payout" ? "default" : "outline"}
              onClick={() => setTab("payout")}
            >
              Salary Payout
            </Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-4">
            {manage && !staffId && (
              <Choice
                required={false}
                label="Filter staff"
                value={filterStaff}
                onChange={(value) => {
                  setFilterStaff(value);
                  selectStaff(value);
                  setPage(1);
                  setSalaryPage(1);
                  setLeavePage(1);
                }}
                options={staffOptions}
              />
            )}
            <TextField
              label="Period month"
              type="month"
              value={month}
              onChange={(value) => {
                setMonth(value);
                setDate("");
                setRangeStart("");
                setRangeEnd("");
                setPage(1);
                setSalaryPage(1);
                setLeavePage(1);
                paymentKey.current = crypto.randomUUID();
              }}
            />
            {tab !== "payout" && (
              <>
                <TextField
                  required={false}
                  label="From date"
                  type="date"
                  value={rangeStart}
                  onChange={(value) => {
                    setRangeStart(value);
                    setDate("");
                    setPage(1);
                    setLeavePage(1);
                  }}
                />
                <TextField
                  required={false}
                  label="Until date"
                  type="date"
                  value={rangeEnd}
                  onChange={(value) => {
                    setRangeEnd(value);
                    setDate("");
                    setPage(1);
                    setLeavePage(1);
                  }}
                />
              </>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={exporting}
              onClick={() =>
                void exportExcel(
                  tab === "attendance"
                    ? "attendance"
                    : tab === "leave"
                      ? "leave"
                      : "payout",
                )
              }
            >
              Export{" "}
              {tab === "attendance"
                ? "attendance"
                : tab === "leave"
                  ? "leave"
                  : "payout"}{" "}
              Excel
            </Button>
          </div>
        </div>
      )}
      <Feedback
        allowed={allowed}
        loading={api.loading}
        error={api.error}
        reload={api.reload}
      />
      {allowed && (
        <>
          {employee && salary.items[0] && (
            <Panel title="My employee details">
              <dl className="grid gap-4 sm:grid-cols-2">
                {[
                  ["Employee ID", salary.items[0].staff_id],
                  ["Branch", salary.items[0].branchName],
                  ["Joining date", salary.items[0].joiningDate],
                  ["Status", salary.items[0].isActive ? "Active" : "Inactive"],
                  ["Name", salary.items[0].name],
                  ["Designation", salary.items[0].designation],
                  ["Email", salary.items[0].email],
                  ["Mobile", salary.items[0].mobile],
                ].map(([label, value]) => (
                  <div key={str(label)}>
                    <dt className="text-sm text-muted-foreground">
                      {str(label)}
                    </dt>
                    <dd>{str(value) || "—"}</dd>
                  </div>
                ))}
              </dl>
            </Panel>
          )}
          {tab === "payout" && (
            <div className="grid gap-3 sm:grid-cols-4">
              {[
                [
                  "Staff",
                  salary.data.summary &&
                    (salary.data.summary as Record<string, unknown>).totalStaff,
                ],
                [
                  "Total payable salary",
                  money(
                    (salary.data.summary as Record<string, unknown> | undefined)
                      ?.totalPayroll,
                  ),
                ],
                [
                  "Paid",
                  money(
                    (salary.data.summary as Record<string, unknown> | undefined)
                      ?.totalPaid,
                  ),
                ],
                [
                  "Pending",
                  money(
                    (salary.data.summary as Record<string, unknown> | undefined)
                      ?.totalPending,
                  ),
                ],
              ].map(([label, value]) => (
                <div
                  key={str(label)}
                  className="rounded-xl border border-border bg-card p-4"
                >
                  <p className="text-sm text-muted-foreground">{str(label)}</p>
                  <p className="text-xl font-semibold">{str(value)}</p>
                </div>
              ))}
            </div>
          )}
          <Dialog
            open={leaveOpen}
            onOpenChange={(open) => {
              setLeaveOpen(open);
              if (!open) {
                setScheduleLeave(false);
                setStatus("PRESENT");
              }
            }}
          >
            <DialogContent className="max-h-[90dvh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Leave / Off</DialogTitle>
                <DialogDescription>
                  Save leave for the selected dates and choose whether salary is
                  deducted.
                </DialogDescription>
              </DialogHeader>
              <form
                className="grid gap-4"
                onSubmit={async (event) => {
                  event.preventDefault();
                  await saveAttendance(scheduleLeave);
                }}
              >
                <Choice
                  label="Staff"
                  value={staff}
                  onChange={selectStaff}
                  options={staffOptions}
                />
                {scheduleLeave ? (
                  <>
                    <TextField
                      label="Leave start date"
                      type="date"
                      value={leaveStart}
                      onChange={setLeaveStart}
                    />
                    <TextField
                      label="Leave end date"
                      type="date"
                      value={leaveEnd}
                      onChange={setLeaveEnd}
                    />
                    <Choice
                      label="Paid / unpaid"
                      value={payType}
                      onChange={setPayType}
                      options={[
                        { value: "PAID", label: "Paid leave" },
                        { value: "UNPAID", label: "Unpaid leave" },
                      ]}
                    />
                    <Choice
                      label="Approval status"
                      value={approvalStatus}
                      onChange={setApprovalStatus}
                      options={["APPROVED", "PENDING", "REJECTED"].map(
                        (value) => ({ value, label: value }),
                      )}
                    />
                  </>
                ) : (
                  <TextField
                    label="Leave date"
                    type="date"
                    value={date}
                    onChange={setDate}
                  />
                )}
                <TextField
                  label="Reason"
                  value={leaveReason}
                  onChange={setLeaveReason}
                />
                <Choice
                  label="Leave/Off type"
                  value={leaveType}
                  onChange={(value) => {
                    setLeaveType(value);
                    setStatus(value);
                  }}
                  options={[
                    { value: "LEAVE", label: "Leave" },
                    { value: "OFF", label: "Off" },
                  ]}
                />
                <label className="flex gap-2 items-center text-sm">
                  <input
                    type="checkbox"
                    checked={deductSalary}
                    onChange={(event) => setDeductSalary(event.target.checked)}
                  />
                  Deduct salary for these leave days
                </label>
                <Feedback
                  allowed
                  loading={false}
                  error={api.error}
                  reload={api.reload}
                />
                <SaveButton saving={api.saving || leaves.saving} />
              </form>
            </DialogContent>
          </Dialog>
          {tab === "attendance" && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-6">
                {Object.entries(
                  (api.data.counts || {}) as Record<string, unknown>,
                ).map(([label, count]) => (
                  <div
                    key={label}
                    className="rounded-lg border border-border p-3"
                  >
                    <p className="text-sm capitalize">
                      {label.replace(/([A-Z])/g, " $1")}
                    </p>
                    <strong>{str(count)}</strong>
                  </div>
                ))}
              </div>

              <div className="max-w-xs">
                <TextField
                  required={false}
                  label="Attendance date"
                  type="date"
                  value={date}
                  onChange={(value) => {
                    setDate(value);
                    setPage(1);
                  }}
                />
              </div>
              {manage && !reportOnly && (
                <Panel title="Record attendance">
                  <Feedback
                    allowed
                    loading={false}
                    error={choices.error}
                    reload={choices.reload}
                  />
                  <form
                    className="grid gap-4 sm:grid-cols-3"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      if (["LEAVE", "OFF", "ABSENT"].includes(status)) {
                        setScheduleLeave(status !== "ABSENT");
                        setLeaveStart(date || today());
                        setLeaveEnd(date || today());
                        setLeaveOpen(true);
                      } else await saveAttendance();
                    }}
                  >
                    <Choice
                      label="Staff"
                      value={staff}
                      onChange={selectStaff}
                      options={staffOptions}
                    />
                    <Choice
                      label="Attendance status"
                      value={status}
                      onChange={(value) => {
                        setStatus(value);
                        if (["LEAVE", "OFF", "ABSENT"].includes(value)) {
                          setScheduleLeave(value !== "ABSENT");
                          setLeaveStart(date || today());
                          setLeaveEnd(date || today());
                          setPayType("PAID");
                          setApprovalStatus("APPROVED");
                          setLeaveType(value === "OFF" ? "OFF" : "LEAVE");
                          setLeaveReason("");
                          setDeductSalary(false);
                          setLeaveOpen(true);
                        }
                      }}
                      options={[
                        "PRESENT",
                        "ABSENT",
                        "LEAVE",
                        "OFF",
                        "HALF_DAY",
                      ].map((value) => ({
                        value,
                        label: value.replaceAll("_", " "),
                      }))}
                    />
                    <div className="flex items-end">
                      <SaveButton saving={api.saving} />
                    </div>
                  </form>
                </Panel>
              )}

              <p>
                Attendance period: {month}
                {date ? ` · Date: ${date}` : ""}
              </p>
              <Panel title="Attendance register">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {[
                        "Date",
                        "Staff",
                        "Status",
                        "Reason / Type",
                        "Salary cut",
                      ].map((label) => (
                        <TableHead key={label}>{label}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {!api.items.length && !api.loading && (
                      <TableRow>
                        <TableCell
                          colSpan={5}
                          className="text-center text-muted-foreground"
                        >
                          No attendance recorded for this date.
                        </TableCell>
                      </TableRow>
                    )}
                    {api.items.map((row) => (
                      <TableRow key={str(row.attendance_id)}>
                        <TableCell>{str(row.date)}</TableCell>
                        <TableCell>{refName(row.staffId)}</TableCell>
                        <TableCell>
                          {str(row.status).replaceAll("_", " ")}
                        </TableCell>
                        <TableCell>
                          {str(row.reason || row.notes)} · {str(row.leaveType)}
                        </TableCell>
                        <TableCell>{row.deductSalary ? "Yes" : "No"}</TableCell>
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
            </div>
          )}
          {tab === "leave" && (
            <div className="space-y-4">
              {manage && !reportOnly && (
                <Button
                  onClick={() => {
                    setScheduleLeave(true);
                    setLeaveStart(date || today());
                    setLeaveEnd(date || today());
                    setLeaveReason("");
                    setDeductSalary(false);
                    setPayType("PAID");
                    setApprovalStatus("APPROVED");
                    setLeaveOpen(true);
                  }}
                >
                  Schedule leave
                </Button>
              )}
              <Panel title="Leave schedule & history">
                <Feedback
                  allowed
                  loading={leaves.loading}
                  error={leaves.error}
                  reload={leaves.reload}
                />
                <Table>
                  <TableHeader>
                    <TableRow>
                      {[
                        "Staff",
                        "Start",
                        "End",
                        "Reason",
                        "Type",
                        "Deduct salary",
                        "Approval",
                        "Actions",
                      ].map((label) => (
                        <TableHead key={label}>{label}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {!leaves.items.length && !leaves.loading && (
                      <TableRow>
                        <TableCell colSpan={8}>
                          No leave scheduled for this period.
                        </TableCell>
                      </TableRow>
                    )}
                    {leaves.items.map((row) => (
                      <TableRow key={str(row.leave_id)}>
                        <TableCell>{refName(row.staffId)}</TableCell>
                        <TableCell>{str(row.startDate)}</TableCell>
                        <TableCell>{str(row.endDate)}</TableCell>
                        <TableCell>{str(row.reason)}</TableCell>
                        <TableCell>
                          {str(row.leaveType)} · {str(row.payType)}
                        </TableCell>
                        <TableCell>{row.deductSalary ? "Yes" : "No"}</TableCell>
                        <TableCell>{str(row.approvalStatus)}</TableCell>
                        <TableCell>
                          {manage &&
                            ["APPROVED", "REJECTED"]
                              .filter((value) => value !== row.approvalStatus)
                              .map((value) => (
                                <Button
                                  key={value}
                                  variant="outline"
                                  disabled={leaves.saving}
                                  onClick={async () => {
                                    if (
                                      await leaves.mutate(attendance_save, {
                                        mode: "LEAVE",
                                        leave_id: row.leave_id,
                                        approvalStatus: value,
                                      })
                                    ) {
                                      await api.reload();
                                      await salary.reload();
                                      setPaymentDraft(null);
                                      setDeductionOverrides(null);
                                      await detail.reload();
                                    }
                                  }}
                                >
                                  {value === "APPROVED" ? "Approve" : "Reject"}
                                </Button>
                              ))}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <Pager
                  page={leavePage}
                  total={Number(leaves.data.total || 0)}
                  onChange={setLeavePage}
                />
              </Panel>
            </div>
          )}
          {tab === "payout" && (
            <div className="space-y-4">
              {manage && !reportOnly && (
                <>
                  <Panel title="Pay salary">
                    <Feedback
                      allowed
                      loading={salary.loading}
                      error={salary.error}
                      reload={salary.reload}
                    />
                    <div className="mb-4 grid gap-4 sm:grid-cols-3">
                      <Choice
                        label="Staff"
                        value={staff}
                        onChange={selectStaff}
                        options={staffOptions}
                      />
                      <TextField
                        label="Salary month"
                        type="month"
                        value={month}
                        onChange={(value) => {
                          setMonth(value);
                          setSalaryPage(1);
                          paymentKey.current = crypto.randomUUID();
                        }}
                      />
                    </div>
                    {staff && (
                      <Feedback
                        allowed
                        loading={detail.loading}
                        error={detail.error}
                        reload={detail.reload}
                      />
                    )}
                    {selectedSalary && (
                      <div className="mb-5 space-y-4">
                        <p className="font-medium">
                          {str(selectedSalary.name)} ·{" "}
                          {str(selectedSalary.periodStart)} →{" "}
                          {str(selectedSalary.periodEnd)}
                        </p>
                        <div className="grid gap-3 sm:grid-cols-3">
                          {[
                            [
                              "Monthly salary",
                              money(selectedSalary.grossSalary),
                            ],
                            ["Present days", str(selectedSalary.presentDays)],
                            ["Absent days", str(selectedSalary.absentDays)],
                            [
                              "Paid leave days",
                              str(selectedSalary.paidLeaveDays || 0),
                            ],
                            [
                              "Unpaid leave days",
                              str(selectedSalary.unpaidLeaveDays || 0),
                            ],
                            ["Deduction days", str(payoutDeductionDays)],
                            ["Salary deduction", money(payoutDeduction)],
                            ["Final payable salary", money(payoutNet)],
                            ["Remaining to pay", money(payoutPending)],
                          ].map(([label, value]) => (
                            <div
                              key={label}
                              className="rounded-lg border border-border p-3"
                            >
                              <p className="text-sm text-muted-foreground">
                                {label}
                              </p>
                              <strong>{value}</strong>
                            </div>
                          ))}
                        </div>
                        <h3 className="font-medium">
                          Leave / Off / Absence deductions
                        </h3>
                        {!payoutDays.length ? (
                          <p className="text-sm text-muted-foreground">
                            No leave, off or absence deductions for this month.
                          </p>
                        ) : (
                          <Table>
                            <TableHeader>
                              <TableRow>
                                {[
                                  "Date",
                                  "Status / Type",
                                  "Reason",
                                  "Deduct salary",
                                ].map((label) => (
                                  <TableHead key={label}>{label}</TableHead>
                                ))}
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {payoutDays.map((day) => (
                                <TableRow key={str(day.date)}>
                                  <TableCell>{str(day.date)}</TableCell>
                                  <TableCell>
                                    {str(day.status)} · {str(day.payType)}
                                  </TableCell>
                                  <TableCell>{str(day.reason)}</TableCell>
                                  <TableCell>
                                    <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
                                      <Checkbox
                                        aria-label={`Deduct salary on ${str(day.date)}`}
                                        checked={day.deductSalary}
                                        disabled={salary.saving}
                                        onCheckedChange={(value) => {
                                          const checked = value === true;
                                          setDeductionOverrides((previous) => ({
                                            context: payoutContext,
                                            values: {
                                              ...(previous?.context ===
                                              payoutContext
                                                ? previous.values
                                                : {}),
                                              [str(day.date)]: checked,
                                            },
                                          }));
                                          setPaymentDraft(null);
                                        }}
                                      />
                                      <span>
                                        {day.deductSalary
                                          ? "Deduct"
                                          : "No deduction"}
                                      </span>
                                    </label>
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        )}
                        {Boolean(selectedSalary.payrollFrozen) && (
                          <div className="rounded-lg border border-border p-4">
                            <h3 className="font-medium">
                              Current approved leave ·{" "}
                              {str(selectedSalary.approvedLeaveCount)} days
                            </h3>
                            <p className="mb-2 text-sm text-muted-foreground">
                              These are the approved leave records for this
                              month. The completed payout keeps its original
                              saved calculation.
                            </p>
                            {rows(selectedSalary.approvedLeaveDetails).map(
                              (day) => (
                                <p key={str(day.date)} className="text-sm">
                                  {str(day.date)} · {str(day.status)} ·{" "}
                                  {str(day.payType)} · {str(day.reason)}
                                </p>
                              ),
                            )}
                            {!rows(selectedSalary.approvedLeaveDetails)
                              .length && (
                              <p className="text-sm">
                                No approved leave for this month.
                              </p>
                            )}
                          </div>
                        )}
                        <p className="text-sm text-muted-foreground">
                          {payoutCompleted
                            ? "This salary period is paid. You can check or uncheck deductions to preview the amount. These changes do not update the saved payment."
                            : "Checked days reduce this payout. Unchecked days do not. Your choices are saved with the salary payment."}
                        </p>
                      </div>
                    )}
                    <div className="grid gap-5 lg:grid-cols-2">
                      <div className="flex flex-wrap items-end gap-4">
                        <p>
                          Current salary:{" "}
                          {money(selectedSalary?.currentMonthlySalary)}
                        </p>
                        <Button
                          disabled={!staff}
                          onClick={() => {
                            selectStaff(staff);
                            setRevisionOpen(true);
                          }}
                        >
                          Update Salary
                        </Button>
                      </div>
                      <form
                        className="flex flex-wrap items-end gap-4"
                        onSubmit={async (event) => {
                          event.preventDefault();
                          if (
                            await salary.mutate(salary_payment, {
                              staff_id: staff,
                              salaryMonth: month,
                              amount: Number(payment),
                              expenseDate: paymentDate,
                              requestKey: paymentKey.current,
                              deductionSelections: payoutDays.map((day) => ({
                                date: str(day.date),
                                deductSalary: day.deductSalary,
                              })),
                            })
                          ) {
                            paymentKey.current = crypto.randomUUID();
                            setPaymentDraft(null);
                            setDeductionOverrides(null);
                            await detail.reload();
                          }
                        }}
                      >
                        <TextField
                          label="Payment date"
                          type="date"
                          value={paymentDate}
                          onChange={setPaymentDate}
                        />
                        <TextField
                          label="Payment amount"
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={payment}
                          onChange={(value) =>
                            setPaymentDraft({ context: payoutContext, value })
                          }
                        />
                        <Button
                          type="submit"
                          disabled={
                            salary.saving ||
                            detail.loading ||
                            !staff ||
                            !selectedSalary ||
                            payoutCompleted ||
                            payoutPending <= 0 ||
                            Number(payment) <= 0
                          }
                        >
                          Pay salary
                        </Button>
                      </form>
                    </div>
                    <p className="mt-4 text-sm text-muted-foreground">
                      Payments use the payment date and appear in Expenses.
                      Pending salary uses the rate effective on the first day of
                      the selected month.
                    </p>
                  </Panel>
                </>
              )}
              {manage && staffId && (
                <Button
                  onClick={() => {
                    selectStaff(staffId);
                    setRevisionOpen(true);
                  }}
                >
                  Update Salary
                </Button>
              )}
              <Dialog open={revisionOpen} onOpenChange={setRevisionOpen}>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Update Salary</DialogTitle>
                    <DialogDescription>
                      Keep the previous rate in salary history with an effective
                      date.
                    </DialogDescription>
                  </DialogHeader>
                  <p>
                    Current salary:{" "}
                    {money(selectedSalary?.currentMonthlySalary)}
                  </p>
                  <form
                    className="grid gap-4"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      if (
                        await salary.mutate(salary_set, {
                          staff_id: staffId || staff,
                          monthlySalary: Number(monthlySalary),
                          effectiveFrom,
                          reason,
                          notes,
                        })
                      ) {
                        setRevisionOpen(false);
                        setReason("");
                        setNotes("");
                        await detail.reload();
                        await choices.reload();
                      }
                    }}
                  >
                    <TextField
                      label="New Monthly Salary"
                      type="number"
                      min="0"
                      step="0.01"
                      value={monthlySalary}
                      onChange={setMonthlySalary}
                    />
                    <TextField
                      label="Effective From"
                      type="date"
                      value={effectiveFrom}
                      onChange={setEffectiveFrom}
                    />
                    <TextField
                      label="Reason"
                      value={reason}
                      onChange={setReason}
                    />
                    <TextField
                      label="Optional Notes"
                      required={false}
                      value={notes}
                      onChange={setNotes}
                    />
                    <SaveButton saving={salary.saving} />
                  </form>
                </DialogContent>
              </Dialog>
              <Panel
                title={
                  employee
                    ? "My monthly HR summary"
                    : "Monthly HR & payout ledger"
                }
              >
                <p className="mb-4 text-sm text-muted-foreground">
                  Historical payments and attendance use the selected month.
                  Salary and pending use the rate effective on the first day of
                  the selected month. Only leave/off records with salary
                  deduction enabled reduce pay. Each deduction uses gross salary
                  divided by calendar days in that month. Attendance percentage
                  uses recorded days only.
                </p>
                <Feedback
                  allowed
                  loading={salary.loading}
                  error={salary.error}
                  reload={salary.reload}
                />
                <Table>
                  <TableHeader>
                    <TableRow>
                      {[
                        "Staff",
                        "Gross / Deduction / Payable",
                        "Paid",
                        "Pending",
                        "Present / Absent / Paid leave / Unpaid leave / Approved leave / Off / Half days",
                        "Attendance % (recorded days)",
                        "Status / Last payout",
                        "Payments",
                      ].map((label) => (
                        <TableHead key={label}>{label}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {!salary.items.length && !salary.loading && (
                      <TableRow>
                        <TableCell colSpan={8}>No staff found.</TableCell>
                      </TableRow>
                    )}
                    {salary.items.map((row) => (
                      <TableRow key={str(row.staff_id)}>
                        <TableCell>
                          <Button
                            variant="link"
                            onClick={() => selectStaff(str(row.staff_id))}
                          >
                            {str(row.name)}
                          </Button>
                          <p className="text-xs text-muted-foreground">
                            {str(row.role)} · {str(row.designation)}
                            <br />
                            {str(row.branchName)}
                            <br />
                            Joined: {str(row.joiningDate) || "—"}
                          </p>
                        </TableCell>
                        <TableCell>
                          {money(row.grossSalary)} /{" "}
                          {money(row.deductionAmount)} / {money(row.netPayable)}
                          <p>{str(row.deductionDays)} salary deduction days</p>
                          <p>
                            {str(row.approvedLeaveCount || 0)} current approved
                            leave days
                          </p>
                          <p>
                            {str(row.periodStart)} → {str(row.periodEnd)}
                          </p>
                          {rows(row.leaveDetails).map((day) => (
                            <p key={str(day.date)}>
                              {str(day.date)} · {str(day.leaveType)} ·{" "}
                              {str(day.reason)} · Deduct:{" "}
                              {day.deductSalary ? "Yes" : "No"}
                            </p>
                          ))}
                        </TableCell>
                        <TableCell>{money(row.paidAmount)}</TableCell>
                        <TableCell>{money(row.pendingAmount)}</TableCell>
                        <TableCell>
                          {str(row.presentDays)} / {str(row.absentDays)} /{" "}
                          {str(row.paidLeaveDays || 0)} /{" "}
                          {str(row.unpaidLeaveDays || 0)} /{" "}
                          {str(row.approvedLeaveDays ?? row.leaveDays)} /{" "}
                          {str(row.offDays)} / {str(row.halfDays)}
                        </TableCell>
                        <TableCell>
                          {row.attendancePercentage == null
                            ? "—"
                            : `${row.attendancePercentage}%`}
                        </TableCell>
                        <TableCell>
                          {str(row.payoutStatus)}
                          <div>
                            {row.lastPayoutDate
                              ? new Date(
                                  str(row.lastPayoutDate),
                                ).toLocaleDateString("en-IN", {
                                  timeZone: "Asia/Kolkata",
                                })
                              : "—"}
                          </div>
                        </TableCell>
                        <TableCell>
                          {rows(row.payments).map((entry) => (
                            <div key={str(entry.expense_id)}>
                              {new Date(
                                str(entry.expenseDate),
                              ).toLocaleDateString("en-IN")}{" "}
                              · {money(entry.amount)}
                            </div>
                          ))}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                {selectedSalary && (
                  <div className="mt-6 space-y-5">
                    <section>
                      <h3 className="font-semibold">Salary & Payroll</h3>
                      <p>
                        Employee ID: {str(selectedSalary.staff_id)} ·{" "}
                        {str(selectedSalary.role)} ·{" "}
                        {str(selectedSalary.branchName)}
                      </p>
                      <p>
                        Current Monthly Salary:{" "}
                        {money(selectedSalary.currentMonthlySalary)}
                      </p>
                      <p>
                        Base Salary: {money(selectedSalary.baseSalary)} · Net
                        Payable: {money(selectedSalary.netPayable)} · Paid:{" "}
                        {money(selectedSalary.paidAmount)} · Pending:{" "}
                        {money(selectedSalary.pendingAmount)}
                      </p>
                      <p>
                        Working Days (recorded):{" "}
                        {str(selectedSalary.workingDays)} · Status:{" "}
                        {str(selectedSalary.payoutStatus)}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Deduction: {money(selectedSalary.deductionAmount)} for{" "}
                        {str(selectedSalary.deductionDays)} days. Period:{" "}
                        {str(selectedSalary.periodStart)} →{" "}
                        {str(selectedSalary.periodEnd)}. Leave/off days:{" "}
                        {str(
                          Number(selectedSalary.leaveDays || 0) +
                            Number(selectedSalary.offDays || 0),
                        )}
                        .
                      </p>
                    </section>
                    <section>
                      <h3 className="font-semibold">Salary History</h3>
                      {!rows(selectedSalary.salaryHistory).length && (
                        <p>
                          No historical rates recorded. Current stored rate:{" "}
                          {money(selectedSalary.currentMonthlySalary)}
                        </p>
                      )}
                      {rows(selectedSalary.salaryHistory).map(
                        (entry, index) => (
                          <div
                            key={`${str(entry.changedAt)}-${index}`}
                            className="border-b py-2"
                          >
                            <p>
                              {str(entry.effectiveFrom)} ·{" "}
                              {["INITIAL_SALARY", "LEGACY_SALARY"].includes(
                                str(entry.reason),
                              )
                                ? money(entry.newSalary)
                                : `${money(entry.previousSalary)} → ${money(entry.newSalary)}`}{" "}
                              · {str(entry.reason).replaceAll("_", " ")}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              Updated by:{" "}
                              {refName(entry.changedBy) || "Unknown"} ·{" "}
                              {str(entry.notes)}
                            </p>
                          </div>
                        ),
                      )}
                    </section>
                    <section>
                      <h3 className="font-semibold">Payout History</h3>
                      {!rows(selectedSalary.payoutHistory).length && (
                        <p>No salary payments recorded.</p>
                      )}
                      {rows(selectedSalary.payoutHistory).map((entry) => (
                        <div
                          className="border-b py-2"
                          key={str(entry.expense_id)}
                        >
                          {new Date(str(entry.expenseDate)).toLocaleDateString(
                            "en-IN",
                            { timeZone: "Asia/Kolkata" },
                          )}{" "}
                          · {money(entry.amount)} · Month:{" "}
                          {str(entry.salaryMonth)} · Paid · {str(entry.title)}
                          {entry.salaryDetails ? (
                            <PayoutCalculation
                              details={
                                entry.salaryDetails as Record<string, unknown>
                              }
                            />
                          ) : (
                            <p>
                              Calculation snapshot unavailable for this legacy
                              payment. Attendance remains in the register.
                            </p>
                          )}
                        </div>
                      ))}
                    </section>
                    <section>
                      <h3 className="font-semibold">Bonus History</h3>
                      <p>
                        No bonus records are tracked in the current HR module.
                      </p>
                    </section>
                  </div>
                )}
                <Pager
                  page={salaryPage}
                  total={Number(salary.data.total || 0)}
                  onChange={setSalaryPage}
                />
              </Panel>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function PayoutCalculation({ details }: { details: Record<string, unknown> }) {
  return (
    <div className="text-sm space-y-1">
      <p>
        Attendance period: {str(details.periodStart)} → {str(details.periodEnd)}
      </p>
      <p>
        Paid leave: {str(details.paidLeaveDays || 0)} · Unpaid leave:{" "}
        {str(details.unpaidLeaveDays || 0)} · Present:{" "}
        {str(details.presentDays)} · Available: {str(details.availableDays)} ·
        Leave: {str(details.leaveDays)} · Off: {str(details.offDays)} · Absent:{" "}
        {str(details.absentDays)} · Half days: {str(details.halfDays)}
      </p>
      <p>
        Gross: {money(details.grossSalary)} · Daily rate:{" "}
        {money(details.dailyRate)} · Deduction days:{" "}
        {str(details.deductionDays)} · Deduction:{" "}
        {money(details.deductionAmount)} · Final payable:{" "}
        {money(details.netPayable)}
      </p>
      {rows(details.leaveDetails).map((day) => (
        <p key={str(day.date)}>
          {str(day.date)} · {str(day.leaveType)} · {str(day.payType)} ·{" "}
          {str(day.reason)} · Deduct salary: {day.deductSalary ? "Yes" : "No"}
        </p>
      ))}
    </div>
  );
}
