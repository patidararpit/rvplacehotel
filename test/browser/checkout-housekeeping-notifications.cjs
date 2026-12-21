const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const origin = process.env.DASHBOARD_URL || "http://127.0.0.1:3001";
const output =
  process.env.WORKFLOW_TEST_OUTPUT || "/tmp/rb-checkout-housekeeping";
fs.mkdirSync(output, { recursive: true });
(async () => {
  const { calculateScheduledBooking } = await import(
    pathToFileURL(
      path.resolve(
        __dirname,
        "../../../rb_backend/src/utils/bookingBilling.js",
      ),
    ).href
  );
  const { dailyOccupancy } = await import(
    pathToFileURL(
      path.resolve(
        __dirname,
        "../../../rb_backend/src/domains/hotel-admin/report/report.controller.js",
      ),
    ).href
  );
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
    timezoneId: "Asia/Kolkata",
    acceptDownloads: true,
  });
  const id = "0123456789abcdef01234567",
    branchId = "abcdef0123456789abcdef01",
    staffId = "0123456789abcdef01234568",
    taskId = "0123456789abcdef01234569";
  const customer = {
    _id: id,
    customer_id: id,
    name: "Booking Test Guest",
    mobile: "9999999999",
    customerType: "INDIVIDUAL",
    idProofType: "PASSPORT",
    idProofNumber: "",
  };
  const room = {
    _id: id,
    room_id: id,
    roomNumber: "101",
    roomType: "Deluxe",
    capacity: 2,
    rentPerNight: 1500,
    hourlyRate: 300,
    floor: "1",
    status: "AVAILABLE",
    createdAt: "2026-01-01",
  };
  const booking = {
    _id: id,
    booking_id: id,
    bookingNumber: "BOOKING-EDIT",
    customerId: customer,
    roomId: room,
    bookingType: "DAILY",
    bookingStatus: "BOOKED",
    bookingSource: "RECEPTION",
    checkInDate: "2026-10-14T04:55:00Z",
    checkOutDate: "2026-10-14T18:30:00Z",
    adults: 1,
    children: 0,
    totalAmount: 1500,
    paidAmount: 500,
    pendingAmount: 1000,
    additionalCustomers: [],
    narrations: [],
    remarks: "",
    billingCutoffTime: "11:00 AM",
    travelDetails: {
      arrivingFrom: "Delhi",
      destination: "Mumbai",
      purpose: "Business",
      transport: "Train",
    },
  };
  const task = {
    _id: taskId,
    task_id: taskId,
    hotelId: id,
    branchId,
    roomId: room,
    bookingId: booking,
    checkoutKey: id,
    assignedTo: null,
    type: "CLEANING",
    priority: "NORMAL",
    status: "PENDING",
  };
  const inbox = [
    {
      notification_id: id,
      type: "INFO",
      message: "New booking received: BOOKING-EDIT.",
      isRead: false,
      createdAt: "2026-10-22T08:00:00Z",
      metadata: { event: "NEW_BOOKING", bookingId: id },
    },
  ];
  let eligibleHousekeepingStaff = true;
  const requests = [],
    errors = [];
  await context.addInitScript(
    ({ id, branchId }) => {
      const token =
        "test." + btoa(JSON.stringify({ exp: 2147483647 })) + ".test";
      for (const [key, value] of Object.entries({
        "hotel-auth": token,
        "hotel-user": JSON.stringify({
          _id: id,
          user_id: id,
          name: "Tester",
          role: "HOTEL_HEAD",
          hotel_id: id,
          branch_id: branchId,
          permissions: [],
        }),
        "hotel-role": "HOTEL_HEAD",
        "hotel-id": id,
        "branch-id": branchId,
        "user-permissions": "[]",
        "hotel-name": "Test Hotel",
        "hotel-checkout-time": "11:00 AM",
        "hotel-checkin-time": "12:00 PM",
        "hotel-data": JSON.stringify({
          hotelName: "Test Hotel",
          checkOutTime: "11:00 AM",
        }),
      }))
        localStorage.setItem(key, value);
      window.__prints = [];
      window.__printHtml = [];
      const append = Element.prototype.append;
      Element.prototype.append = function (...nodes) {
        append.apply(this, nodes);
        for (const node of nodes)
          if (node instanceof HTMLIFrameElement && node.contentWindow)
            node.contentWindow.print = () => {
              window.__prints.push(node.contentDocument.body.innerText);
              window.__printHtml.push(
                node.contentDocument.documentElement.outerHTML,
              );
            };
      };
    },
    { id, branchId },
  );
  await context.route("**/api/admin_link/**", async (route) => {
    const name = new URL(route.request().url()).pathname.split("/").pop();
    let payload = {};
    try {
      payload = route.request().postDataJSON() || {};
    } catch {
      /* multipart guest update */
    }
    requests.push({ name, payload, raw: route.request().postData() });
    let data = {};
    if (name === "branch_list")
      data = {
        branches: [
          {
            _id: branchId,
            branch_id: branchId,
            branchName: "Main",
            isActive: true,
          },
        ],
      };
    if (name === "room_list") data = { rooms: [room] };
    if (name === "customer_list") data = { customers: [customer] };
    if (name === "staff_list") {
      if (payload.housekeeping_only && payload.housekeeping_task_id) assert.equal(payload.housekeeping_task_id, taskId);
      data = [{ staff_id: staffId, user_id: staffId, name: "Cleaning Staff", role: "STAFF", permissions: eligibleHousekeepingStaff ? ["view_housekeeping"] : [], isActive: true }];
    }
    if (name === "booking_list")
      data = payload.booking_id ? booking : { bookings: [booking] };
    if (name === "booking_preview") {
      const stay = calculateScheduledBooking(payload, room, {
        checkOutTime: "11:00 AM",
      });
      data = { ...stay, narrationAmount: 0, totalAmount: stay.roomAmount };
    }
    if (name === "customer_create_update") {
      customer.idProofNumber = "PASS-12345";
      data = customer;
    }
    if (name === "booking_create_update") data = booking;
    if (name === "notification_list")
      data = {
        notifications: inbox,
        total: inbox.length,
        unreadCount: inbox.filter((row) => !row.isRead).length,
      };
    if (name === "notification_read") {
      const found = inbox.find(
        (row) => row.notification_id === payload.notification_id,
      );
      if (found) found.isRead = true;
      data = found;
    }
    if (name === "police_report") data = { rows: [{ ...customer, booking_id: id, bookingNumber: booking.bookingNumber, roomNumber: room.roomNumber, bookingStatus: booking.bookingStatus, ...booking.travelDetails }], total: 1 };
    if (name === "housekeeping_list") data = { tasks: !payload.status || task.status === payload.status ? [task] : [], total: !payload.status || task.status === payload.status ? 1 : 0 };
    if (name === "housekeeping_create_update") {
      if (payload.assignedTo) {
        task.assignedTo = { _id: staffId, name: "Cleaning Staff" };
        task.status = "IN_PROGRESS";
      }
      if (payload.status === "COMPLETED") {
        task.status = "COMPLETED";
        task.completedAt = "2026-10-22T11:00:00+05:30";
        room.status = "AVAILABLE";
      }
      data = task;
    }
    if (name === "occupancy_report") {
      const start = new Date(
          `${payload.startDate || "2026-10-22"}T00:00:00+05:30`,
        ),
        end = new Date(
          new Date(
            `${payload.endDate || payload.startDate || "2026-10-22"}T00:00:00+05:30`,
          ).getTime() + 86400000,
        );
      data = {
        daily: dailyOccupancy(
          [room],
          [{ ...booking, roomId: id }],
          [{ ...task, roomId: id }],
          start,
          end,
          new Date("2026-10-22T12:00:00+05:30"),
        ),
        records: [],
        historical: true,
        total: 0,
        totalRooms: 1,
        occupiedRooms: 0,
        availableRooms: 1,
        maintenanceRooms: 0,
        occupancyPercent: 0,
        branchWise: [],
      };
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data }),
    });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto(origin + "/app/bookings/addBooking?bookingId=" + id);
    await page
      .getByRole("heading", { name: "Edit booking", exact: true })
      .waitFor();
    await page
      .getByRole("button", { name: "Update booking", exact: true })
      .click();
    await page
      .getByText("ID proof number is required for the police register", {
        exact: true,
      })
      .waitFor();
    assert.equal(
      requests.filter((row) => row.name === "booking_create_update").length,
      0,
    );
    await page
      .getByLabel("Guest ID proof number", { exact: true })
      .fill("PASS-12345");
    await page.getByLabel("Coming from", { exact: true }).fill("   ");
    await page.getByRole("button", { name: "Update booking", exact: true }).click();
    await page.getByText("Coming from is required for the police report", { exact: true }).waitFor();
    assert.equal(requests.filter(row => row.name === "booking_create_update").length, 0);
    await page.getByLabel("Coming from", { exact: true }).fill("Delhi");
    await page
      .getByRole("button", { name: "Update booking", exact: true })
      .click();
    await page.waitForURL("**/app/bookings");
    assert.match(
      requests.find((row) => row.name === "customer_create_update").raw,
      /PASS-12345/,
    );
    console.log(
      "PASS booking form police validation and existing customer multipart save",
    );
    await page.getByRole("button", { name: /^Notifications \(/ }).click();
    await page.getByRole("button", { name: inbox[0].message, exact: true }).click();
    await page.waitForURL("**/app/bookings?bookingId=" + id);
    await page
      .getByRole("button", { name: "Print booking", exact: true })
      .click();
    await page.waitForFunction(() => window.__prints.length > 0);
    const printed = await page.evaluate(() => window.__prints.at(-1));
    for (const text of [
      "Test Hotel",
      "BOOKING-EDIT",
      "Booking Test Guest",
      "PASS-12345",
      "Customer signature",
      "Hotel staff signature",
    ])
      assert.ok(printed.includes(text), text);
    assert.equal(printed.includes("WORKSPACE"), false);
    const printPreview = await context.newPage();
    await printPreview.setViewportSize({ width: 794, height: 1123 });
    await printPreview.setContent(
      await page.evaluate(() => window.__printHtml.at(-1)),
    );
    await printPreview.screenshot({
      path: path.join(output, "booking-print.png"),
      fullPage: true,
    });
    await printPreview.close();
    console.log(
      "PASS booking notification read/navigation and booking print with physical signatures",
    );
    booking.bookingStatus = "CHECKED_OUT";
    booking.actualCheckIn = "2026-10-21T12:00:00+05:30";
    booking.actualCheckOut = "2026-10-22T10:00:00+05:30";
    room.status = "MAINTENANCE";
    task.cleaningRequiredAt = booking.actualCheckOut;
    inbox.push({
      notification_id: branchId,
      type: "INFO",
      message: "Booking BOOKING-EDIT checked out. Cleaning required.",
      isRead: false,
      createdAt: "2026-10-22T09:00:00Z",
      metadata: { event: "CHECKOUT", taskId },
    });
    await page.goto(origin + "/app/bookings");
    await page.getByRole("button", { name: /^Notifications \(/ }).click();
    eligibleHousekeepingStaff = false;
    await page.getByRole("button", { name: inbox[1].message, exact: true }).click();
    await page.waitForURL("**/app/housekeeping?taskId=" + taskId);
    const assignmentPanel = page.locator("section").filter({ has: page.getByRole("heading", { name: "Assign housekeeping staff", exact: true }) });
    await assignmentPanel.getByText(/Staff are listed below/).waitFor();
    assert.match(await assignmentPanel.getByLabel("Assign housekeeping staff").innerText(), /Cleaning Staff.*Housekeeping permission required/);
    assert.equal(await assignmentPanel.getByLabel("Assign housekeeping staff").locator('option[value="' + staffId + '"]').evaluate(option => option.disabled), true);
    await page.getByRole("dialog", { name: "Notifications", exact: true }).waitFor({ state: "hidden" });
    assert.equal(await page.getByRole("dialog").count(), 0);
    assert.equal(await assignmentPanel.getByRole("button", { name: "Assign task", exact: true }).isDisabled(), true);
    eligibleHousekeepingStaff = true;
    await page.reload();
    await assignmentPanel.getByLabel("Assign housekeeping staff").locator('option[value="' + staffId + '"]').waitFor({ state: "attached" });
    assert.match(await assignmentPanel.innerText(), /Booking Test Guest/);
    assert.match(await assignmentPanel.innerText(), /BOOKING-EDIT/);
    assert.equal(await assignmentPanel.getByLabel("Room", { exact: true }).inputValue(), taskId);
    assert.equal(await assignmentPanel.getByLabel("Assign housekeeping staff").inputValue(), "");
    await page.getByRole("button", { name: "Assign housekeeping staff", exact: true }).click();
    assert.equal(await page.getByRole("dialog").count(), 0);
    const roomChoice = assignmentPanel.getByLabel("Room", { exact: true });
    assert.equal(await roomChoice.inputValue(), "");
    assert.match(await roomChoice.innerText(), /101.*MAINTENANCE.*Booking Test Guest/);
    await roomChoice.selectOption(taskId);
    assert.match(await assignmentPanel.innerText(), /Check-in/);
    await assignmentPanel.getByLabel("Assign housekeeping staff").selectOption(staffId);
    await assignmentPanel.getByRole("button", { name: "Assign task", exact: true }).click();
    await page.getByRole("cell", { name: "Cleaning Staff", exact: true }).waitFor();
    assert.equal(task.status, "IN_PROGRESS");
    const assignment = requests.find(row => row.name === "housekeeping_create_update" && row.payload.assignedTo);
    assert.equal(assignment.payload.assignedTo, staffId);
    assert.equal(assignment.payload.task_id, taskId);
    assert.equal(room.status, "MAINTENANCE");
    await page.getByRole("button", { name: "Open / assign", exact: true }).click();
    await assignmentPanel.getByLabel("Assign housekeeping staff").locator('option[value="' + staffId + '"]').waitFor({ state: "attached" });
    assert.equal(await assignmentPanel.getByLabel("Assign housekeeping staff").inputValue(), staffId);
    assert.equal(await page.getByRole("dialog").count(), 0);
    await assignmentPanel.getByRole("button", { name: "Complete cleaning", exact: true }).click();
    await page.getByRole("cell", { name: "COMPLETED", exact: true }).waitFor();
    assert.equal(room.status, "AVAILABLE");
    assert.equal(task.status, "COMPLETED");
    assert.ok(inbox.every((item) => item.isRead));
    console.log(
      "PASS checkout notification links exact auto-filled task; manual assignment and completion",
    );
    await page.goto(origin + "/app/police-report");
    await page.getByRole("cell", { name: "Booking Test Guest", exact: true }).waitFor();
    assert.equal(await page.getByText("Stay travel details", { exact: true }).count(), 0);
    const policeDownload = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export CSV", exact: true }).click();
    assert.match(fs.readFileSync(await (await policeDownload).path(), "utf8"), /PASS-12345/);
    await page.getByRole("button", { name: "Print", exact: true }).click();
    await page.waitForFunction(() => window.__prints.length > 0);
    assert.match(await page.evaluate(() => window.__prints.at(-1)), /Booking Test Guest/);
    console.log("PASS automatic police register view, print and export without manual registration");
    await page.goto(origin + "/app/reports");
    await page
      .getByRole("button", { name: "Occupancy Report", exact: false })
      .click();
    await page.getByLabel("Start Date", { exact: true }).fill("2026-10-20");
    await page.getByLabel("End Date", { exact: true }).fill("2026-10-22");
    await page.getByRole("button", { name: "Apply", exact: true }).click();
    await page.waitForFunction(() => {
      const table = [...document.querySelectorAll("table")].find((node) =>
        node.textContent.includes("Booked / Occupied rooms"),
      );
      return table?.querySelectorAll("tbody tr").length === 3;
    });
    const table = page
      .locator("table")
      .filter({ hasText: "Booked / Occupied rooms" });
    const cells = await table.locator("tbody tr").allTextContents();
    assert.equal(cells.length, 3);
    const numbers = await table
      .locator("tbody tr")
      .evaluateAll((rows) =>
        rows.map((row) =>
          [...row.querySelectorAll("td")]
            .slice(1)
            .map((cell) => Number(cell.textContent)),
        ),
      );
    assert.deepEqual(numbers, [
      [1, 0, 1, 0],
      [1, 1, 0, 0],
      [1, 0, 1, 0],
    ]);
    for (let index = 0; index < 3; index++) {
      const toggle = table.getByRole("button").nth(index);
      await toggle.click();
      const detail = page.getByRole("dialog");
      await detail.waitFor();
      const group = detail.locator("section").filter({ hasText: index !== 1 ? "Available (1)" : "Occupied / Booked (1)" });
      assert.match(await group.innerText(), /101/);
      await detail.getByRole("button", { name: "Close", exact: true }).last().click();
      await detail.waitFor({ state: "hidden" });
    }
    assert.equal(await page.getByText(/Daily counts cover|Earlier unrecorded maintenance|Revenue shown for a stay/).count(), 0);
    const downloadWait = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Export CSV (displayed)", exact: true })
      .click();
    const download = await downloadWait;
    const csv = fs.readFileSync(await download.path(), "utf8");
    assert.match(csv, /Booked \/ Occupied rooms/);
    await page.screenshot({
      path: path.join(output, "daily-occupancy.png"),
      fullPage: true,
    });
    assert.deepEqual(errors, []);
    console.log(
      "PASS daily historical report with actual booking helper, per-day counts, CSV and browser runtime checks",
    );
  } catch (error) {
    console.error("URL", page.url());
    console.error((await page.locator("body").innerText()).slice(-6000));
    await page.screenshot({
      path: path.join(output, "failure.png"),
      fullPage: true,
    });
    throw error;
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
