import { useLatestCallback } from "@/hooks/useLatestCallback";
import { useEffect, useRef, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
  housekeeping_list,
  housekeeping_create_update,
  room_list,
  staff_list,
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
} from "./operations-data";

export function HousekeepingPage({ taskId }: { taskId?: string } = {}) {
  const [selectedTask, setSelectedTask] = useState<Record<
    string,
    unknown
  > | null>(null);
  const assignmentRef = useRef<HTMLDivElement>(null);
  const openedTask = useRef("");
  const allowed = hasAccess("view_housekeeping", "manage_housekeeping");
  const manage = hasAccess("manage_housekeeping");
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [assignmentPage, setAssignmentPage] = useState(1);
  const [room, setRoom] = useState("");
  const [staff, setStaff] = useState("");
  const [type, setType] = useState("CLEANING");
  const [priority, setPriority] = useState("NORMAL");
  const [notes, setNotes] = useState("");
  const api = useOperations(
    allowed,
    housekeeping_list,
    { page, ...(taskId && { task_id: taskId }), ...(status && { status }) },
    "tasks",
  );
  const pending = useOperations(manage, housekeeping_list, { status: "PENDING", page: assignmentPage, limit: 20 }, "tasks");
  const pendingCleaning = pending.items.filter(row => row.type === "CLEANING");
  if (selectedTask?.type === "CLEANING" && !pendingCleaning.some(row => row.task_id === selectedTask.task_id)) pendingCleaning.push(selectedTask);
  const choices = useChoices(manage, { rooms: room_list, staff: staff_list }, { staff: {
    housekeeping_only: true,
    housekeeping_include_unassignable: true,
    ...(selectedTask?.task_id || (type === "CLEANING" && room) ? { housekeeping_task_id: selectedTask?.task_id || room } : type === "MAINTENANCE" && room ? { housekeeping_room_id: room } : {}),
  } });
  const staffRows = rows(
    choices.data.staff?.staff ||
      choices.data.staff?.staffs ||
      choices.data.staff?.items,
  );
  const eligibleStaff = staffRows.filter(row => row.isActive !== false && (row.role === "HOTEL_ADMIN" || (Array.isArray(row.permissions) && row.permissions.some(permission => ["view_housekeeping", "manage_housekeeping"].includes(str(permission))))));
  const openTask = useLatestCallback((row: Record<string, unknown>) => {
    setSelectedTask(row);
    setType(str(row.type));
    setRoom(row.type === "CLEANING" ? str(row.task_id) : str((row.roomId as Record<string, unknown> | undefined)?._id || (row.roomId as Record<string, unknown> | undefined)?.room_id || row.roomId));
    setPriority(str(row.priority) || "NORMAL");
    setNotes(str(row.notes));
    setStaff(str((row.assignedTo as Record<string, unknown> | undefined)?._id || (row.assignedTo as Record<string, unknown> | undefined)?.user_id || row.assignedTo));
    assignmentRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  useEffect(() => {
    if (taskId && openedTask.current !== taskId) {
      const row = api.items.find((item) => item.task_id === taskId);
      if (row) {
        openTask(row);
        openedTask.current = taskId;
      }
    }
  }, [taskId, api.items, openTask]);
  return (
    <>
      <PageHeader
        title="Housekeeping"
        description="Review checkout cleaning, manually assign staff, and complete cleaning to release rooms."
        actions={manage && <Button onClick={() => { setSelectedTask(null); setRoom(""); setStaff(""); setNotes(""); setType("CLEANING"); assignmentRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>Assign housekeeping staff</Button>}
      />
      <Feedback
        allowed={allowed}
        loading={api.loading}
        error={api.error}
        reload={api.reload}
      />
      {allowed && (
        <>
          {(manage || selectedTask) && (
            <div ref={assignmentRef} className="scroll-mt-6">
            <Panel title="Assign housekeeping staff">
              {selectedTask && (() => {
                const stay = selectedTask.bookingId as Record<string, unknown> | undefined;
                return <div className="mb-4 rounded-lg border border-border p-4">
                  <dl className="grid gap-2 text-sm">
                    <div>
                      <dt>Room</dt>
                      <dd>
                        {refName(selectedTask.roomId, "roomNumber")} ·{" "}
                        {str(
                          (selectedTask.roomId as Record<string, unknown>)
                            ?.status,
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt>Guest</dt>
                      <dd>{refName(stay?.customerId)}</dd>
                    </div>
                    <div>
                      <dt>Booking / Stay</dt>
                      <dd>
                        {str(stay?.bookingNumber)} · {str(stay?.bookingStatus)}
                      </dd>
                    </div>
                    <div><dt>Check-in</dt><dd>{stay?.actualCheckIn || stay?.checkInDate ? new Date(str(stay.actualCheckIn || stay.checkInDate)).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : "—"}</dd></div>
                    <div>
                      <dt>Checkout</dt>
                      <dd>
                        {stay?.actualCheckOut
                          ? new Date(str(stay.actualCheckOut)).toLocaleString(
                              "en-IN",
                              { timeZone: "Asia/Kolkata" },
                            )
                          : "Not checked out"}
                      </dd>
                    </div>
                    <div>
                      <dt>Task status</dt>
                      <dd>{str(selectedTask.status).replaceAll("_", " ")}</dd>
                    </div>
                    <div>
                      <dt>Assigned staff</dt>
                      <dd>
                        {refName(selectedTask.assignedTo) || "Unassigned"}
                      </dd>
                    </div>
                    <div>
                      <dt>Notes</dt>
                      <dd>{str(selectedTask.notes) || "—"}</dd>
                    </div>
                  </dl>
                </div>;
              })()}

              {type === "CLEANING" && <><Feedback allowed loading={pending.loading} error={pending.error} reload={pending.reload} /><Pager page={assignmentPage} total={Number(pending.data.total || 0)} onChange={setAssignmentPage} /></>}
              <Feedback
                allowed
                loading={choices.loading}
                error={choices.error}
                reload={choices.reload}
              />
              {!choices.loading && !choices.error && !staffRows.length && <p role="status" className="mb-3 text-sm text-muted-foreground">No active staff found. Select a room/task to load its branch staff.</p>}
              {!choices.loading && !choices.error && staffRows.length > 0 && !eligibleStaff.length && <p role="status" className="mb-3 text-sm text-muted-foreground">Staff are listed below. A manager must grant View Housekeeping or Manage Housekeeping permission before they can be assigned.</p>}
              {manage && !["COMPLETED", "CANCELLED"].includes(str(selectedTask?.status)) && <form
                className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
                onSubmit={async (event) => {
                  event.preventDefault();
                  if (choices.loading || !eligibleStaff.some(row => str(row.staff_id || row.user_id) === staff)) return;
                  if (
                    await api.mutate(housekeeping_create_update, {
                      ...(selectedTask ? { task_id: selectedTask.task_id, status: "IN_PROGRESS" } : type === "CLEANING" ? { task_id: room, status: "IN_PROGRESS" } : { room_id: room }),
                      assignedTo: staff,
                      type,
                      priority,
                      notes,
                    })
                  ) {
                    setNotes("");
                    setSelectedTask(null);
                    setRoom("");
                    setStaff("");
                  }
                }}
              >
                <Choice
                  label="Room"
                  value={room}
                  onChange={(value) => {
                    setRoom(value);
                    setSelectedTask(null);
                    setStaff("");
                    if (type === "CLEANING") {
                      const task = pendingCleaning.find(row => row.task_id === value);
                      if (task) openTask(task);
                    }
                  }}
                  options={type === "CLEANING" ? pendingCleaning.map(row => ({ value: str(row.task_id), label: `Room ${refName(row.roomId, "roomNumber")} · ${refName(row.roomId, "status")} · ${refName((row.bookingId as Record<string, unknown> | undefined)?.customerId) || "Guest unavailable"}` })) : rows(choices.data.rooms?.rooms).map((row) => ({
                    value: str(row.room_id),
                    label: str(row.roomNumber),
                  }))}
                />
                <Choice
                  label="Assign housekeeping staff"
                  value={staff}
                  onChange={setStaff}
                  options={staffRows.map((row) => ({
                    value: str(row.staff_id || row.user_id),
                    label: `${str(row.name)}${eligibleStaff.some(item => item === row) ? "" : " · Housekeeping permission required"}`,
                    disabled: !eligibleStaff.some(item => item === row),
                  }))}
                />
                <Choice
                  label="Task type"
                  value={type}
                  onChange={value => { setType(value); setRoom(""); setSelectedTask(null); setStaff(""); }}
                  options={["CLEANING", "MAINTENANCE"].map((value) => ({
                    value,
                    label: value,
                  }))}
                />
                <Choice
                  label="Priority"
                  value={priority}
                  onChange={setPriority}
                  options={["NORMAL", "URGENT"].map((value) => ({
                    value,
                    label: value,
                  }))}
                />
                <TextField
                  required={false}
                  label="Task notes"
                  value={notes}
                  onChange={setNotes}
                />
                <div className="flex items-end">
                  <SaveButton saving={api.saving || choices.loading || !eligibleStaff.length} label="Assign task" />
                </div>
              </form>}
                  {selectedTask?.assignedTo &&
                  !["COMPLETED", "CANCELLED"].includes(
                    str(selectedTask.status),
                  ) ? (
                    <Button
                      disabled={api.saving}
                      onClick={async () => {
                        if (
                          await api.mutate(housekeeping_create_update, {
                            task_id: selectedTask.task_id,
                            status: "COMPLETED",
                          })
                        )
                          setSelectedTask(null);
                      }}
                    >
                      Complete cleaning
                    </Button>
                  ) : null}

            </Panel>
            </div>
          )}
          <Panel title="Room tasks">
            <div className="mb-4 max-w-xs">
              <Choice
                required={false}
                label="Status filter"
                value={status}
                onChange={(value) => {
                  setStatus(value);
                  setPage(1);
                }}
                options={[
                  "PENDING",
                  "IN_PROGRESS",
                  "COMPLETED",
                  "CANCELLED",
                ].map((value) => ({
                  value,
                  label: value.replaceAll("_", " "),
                }))}
              />
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  {[
                    "Room",
                    "Guest / Stay",
                    "Room status",
                    "Task",
                    "Assigned to",
                    "Priority",
                    "Status",
                    "Notes",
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
                      colSpan={9}
                      className="text-center text-muted-foreground"
                    >
                      No housekeeping tasks found.
                    </TableCell>
                  </TableRow>
                )}
                {api.items.map((row) => (
                  <TableRow key={str(row.task_id)}>
                    <TableCell>
                      <Button variant="link" onClick={() => openTask(row)}>
                        {refName(row.roomId, "roomNumber")}
                      </Button>
                    </TableCell>
                    <TableCell>
                      {(() => {
                        const stay = row.bookingId as
                          | Record<string, unknown>
                          | undefined;
                        return stay ? (
                          <>
                            <p>{refName(stay.customerId)}</p>
                            <p>
                              {str(stay.bookingNumber)} ·{" "}
                              {str(stay.bookingStatus)}
                            </p>
                            <p>
                              {str(stay.actualCheckIn || stay.checkInDate)} →{" "}
                              {str(stay.actualCheckOut || stay.checkOutDate)}
                            </p>
                          </>
                        ) : (
                          "No associated stay"
                        );
                      })()}
                    </TableCell>
                    <TableCell>
                      {str(
                        (row.roomId as Record<string, unknown> | undefined)
                          ?.status,
                      )}
                    </TableCell>
                    <TableCell>
                      {str(row.type)}
                      {row.type === "MAINTENANCE" &&
                        ["PENDING", "IN_PROGRESS"].includes(
                          str(row.status),
                        ) && (
                          <Badge variant="destructive" role="status">
                            Maintenance needed
                          </Badge>
                        )}
                    </TableCell>
                    <TableCell>
                      {refName(row.assignedTo) || "Unassigned"}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          row.priority === "URGENT"
                            ? "destructive"
                            : "secondary"
                        }
                      >
                        {str(row.priority)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {str(row.status).replaceAll("_", " ")}
                    </TableCell>
                    <TableCell>{str(row.notes)}</TableCell>
                    <TableCell>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openTask(row)}
                      >
                        Open / assign
                      </Button>
                      {Boolean(row.assignedTo) &&
                        !["COMPLETED", "CANCELLED"].includes(
                          str(row.status),
                        ) && (
                          <div className="flex flex-wrap gap-2">
                            {[
                              "IN_PROGRESS",
                              "COMPLETED",
                              ...(manage && !row.checkoutKey
                                ? ["CANCELLED"]
                                : []),
                            ]
                              .filter((value) => value !== row.status)
                              .map((value) => (
                                <Button
                                  key={value}
                                  variant="outline"
                                  size="sm"
                                  disabled={api.saving}
                                  onClick={() =>
                                    void api.mutate(
                                      housekeeping_create_update,
                                      {
                                        task_id: row.task_id,
                                        status: value,
                                      },
                                    )
                                  }
                                >
                                  {value.replaceAll("_", " ")}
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
