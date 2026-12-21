const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");
const origin = process.env.DASHBOARD_URL || "http://127.0.0.1:3001";
const output = process.env.BOOKING_TEST_OUTPUT || "/tmp/rb-booking-editor";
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
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
  });
  const id = "0123456789abcdef01234567",
    branchId = "abcdef0123456789abcdef01";
  const customer = {
    _id: id,
    customer_id: id,
    name: "Booking Test Guest",
    mobile: "9999999999",
    customerType: "INDIVIDUAL",
  };
  const room = {
    _id: id,
    room_id: id,
    roomNumber: "101",
    roomType: "Deluxe",
    rentPerNight: 1500,
    hourlyRate: 300,
    capacity: 2,
    status: "AVAILABLE",
    floor: "1",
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
    adults: 2,
    children: 0,
    totalAmount: 1500,
    paidAmount: 500,
    remarks: "Keep saved remarks",
    billingDays: 1,
    billingCutoffTime: "11:00 AM",
    additionalCustomers: [
      {
        _id: branchId,
        name: "Second Guest",
        mobile: "8888888888",
        gender: "MALE",
        idProofType: "AADHAR",
        idProofNumber: "123412341234",
      },
    ],
    narrations: [
      {
        _id: branchId,
        title: "Pickup",
        type: "CHARGEABLE",
        amount: 100,
        quantity: 1,
        description: "Airport",
      },
    ],
  };
  const requests = [],
    errors = [];
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1050 },
    timezoneId: "America/New_York",
  });
  await context.addInitScript(
    ({ id, branchId }) => {
      const token =
        "booking-test." + btoa(JSON.stringify({ exp: 2147483647 })) + ".test";
      const values = {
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
        "hotel-name": "RbPalace",
        "hotel-checkout-time": "11:00 AM",
        "hotel-checkin-time": "12:00 PM",
        "hotel-data": JSON.stringify({
          hotelName: "RbPalace",
          checkOutTime: "11:00 AM",
        }),
      };
      for (const [key, value] of Object.entries(values))
        localStorage.setItem(key, value);
    },
    { id, branchId },
  );
  await context.route("**/api/admin_link/**", async (route) => {
    const name = new URL(route.request().url()).pathname.split("/").pop();
    let payload = {};
    try {
      payload = route.request().postDataJSON() || {};
    } catch {}
    requests.push({ name, payload });
    let data = {};
    if (name === "booking_list")
      data = payload.booking_id ? booking : { bookings: [booking] };
    if (name === "customer_list")
      data = { customers: [customer], currentCount: 1 };
    if (name === "room_list") data = { rooms: [room] };
    if (name === "branch_list")
      data = {
        branches: [
          {
            _id: branchId,
            branch_id: branchId,
            branchName: "Test Branch",
            isActive: true,
          },
        ],
      };
    if (name === "booking_preview") {
      const stay = calculateScheduledBooking(payload, room, {
        checkOutTime: "11:00 AM",
        checkInTime: "12:00 PM",
      });
      const narrationAmount = (payload.narrations || []).reduce(
        (sum, n) => sum + (n.type === "CHARGEABLE" ? n.amount * n.quantity : 0),
        0,
      );
      data = {
        ...stay,
        hotelCheckInTime: "12:00 PM",
        narrationAmount,
        totalAmount: stay.roomAmount + narrationAmount,
      };
    }
    if (name === "booking_create_update") data = booking;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data }),
    });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.goto(origin + "/app/bookings/addBooking?bookingId=" + id);
    await page
      .getByRole("heading", { name: "Edit Booking", exact: true })
      .waitFor();
    await page.getByText("1 Billing Day", { exact: true }).waitFor();
    assert.equal(
      await page.locator("input[type=date]").first().inputValue(),
      "2026-10-14",
    );
    assert.equal(
      await page.locator("input[type=time]").first().inputValue(),
      "10:25",
    );
    assert.equal(
      await page.locator("textarea[name=remarks]").inputValue(),
      "Keep saved remarks",
    );
    assert.equal(
      await page.locator("input[name=paidAmount]").inputValue(),
      "500",
    );
    assert.equal(await page.locator('input[value="Second Guest"]').count(), 1);
    await page.locator("input[type=time]").nth(1).fill("11:00");
    await page.getByText("2 Billing Days", { exact: true }).waitFor();
    await page.getByText("₹3,000", { exact: true }).first().waitFor();
    await page.locator("input[type=time]").nth(1).fill("00:00");
    await page.getByText("1 Billing Day", { exact: true }).waitFor();
    await page.locator("input[name=children]").fill("1");
    await page
      .getByRole("button", { name: "Update Booking", exact: true })
      .click();
    await page
      .getByText("Guest count exceeds room capacity (2)", { exact: true })
      .waitFor();
    assert.equal(
      requests.filter((r) => r.name === "booking_create_update").length,
      0,
    );
    await page.locator("input[name=children]").fill("0");
    await page
      .getByText("Guest count exceeds room capacity (2)", { exact: true })
      .waitFor({ state: "hidden" });
    await page
      .getByRole("button", { name: "Update Booking", exact: true })
      .click();
    await page.waitForURL("**/app/bookings");
    const edit = requests.find(
      (r) => r.name === "booking_create_update",
    ).payload;
    assert.equal(edit.booking_id, id);
    assert.equal(edit.checkInDate, "2026-10-14T04:55:00.000Z");
    assert.equal(edit.narrations[0]._id, branchId);
    assert.equal(edit.additionalCustomers[0]._id, branchId);
    assert.equal(edit.remarks, "Keep saved remarks");
    await page
      .getByRole("button", { name: "Add Booking", exact: true })
      .click();
    await page.waitForURL("**/app/bookings/addBooking");
    await page
      .getByRole("heading", { name: "New Booking", exact: true })
      .waitFor();
    await page
      .getByRole("button", { name: "Create Booking", exact: true })
      .click();
    await page.getByText("Customer is required", { exact: true }).waitFor();
    assert.equal(
      requests.filter((r) => r.name === "booking_create_update").length,
      1,
    );
    await page
      .getByRole("button", { name: "Select Customer", exact: true })
      .click();
    await page.getByText("Booking Test Guest", { exact: true }).click();
    await page.locator("select[name=roomId]").selectOption(id);
    await page.locator("input[type=date]").first().fill("2026-10-14");
    await page.locator("input[type=time]").first().fill("10:25");
    await page.locator("input[type=date]").nth(1).fill("2026-10-15");
    await page.locator("input[type=time]").nth(1).fill("00:00");
    await page.getByText("1 Billing Day", { exact: true }).waitFor();
    await page
      .getByRole("button", { name: "Create Booking", exact: true })
      .click();
    await page.waitForURL("**/app/bookings");
    const created = requests.filter(
      (r) => r.name === "booking_create_update",
    )[1].payload;
    assert.equal(created.booking_id, undefined);
    assert.equal(created.checkInDate, "2026-10-14T04:55:00.000Z");
    assert.equal(created.checkOutDate, "2026-10-14T18:30:00.000Z");
    assert.equal(created.totalAmount, undefined);

    await page.goto(origin + "/app/bookings/addBooking?bookingId=" + id);
    await page.getByText("1 Billing Day", { exact: true }).waitFor();
    await page.locator("select[name=bookingType]").selectOption("HOURLY");
    await page.getByText("13.583333333333334 Hours", { exact: true }).waitFor();
    await page.locator("select[name=bookingType]").selectOption("DAILY");
    await page.getByText("1 Billing Day", { exact: true }).waitFor();
    room.capacity = 1;
    await page.reload();
    await page.getByText("1 Billing Day", { exact: true }).waitFor();
    await page
      .getByRole("button", { name: "Update Booking", exact: true })
      .click();
    await page
      .getByText("Guest count exceeds room capacity (1)", { exact: true })
      .waitFor();
    assert.equal(
      requests.filter((r) => r.name === "booking_create_update").length,
      2,
    );
    room.capacity = 2;
    await page.reload();
    await page.getByText("1 Billing Day", { exact: true }).waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({
      path: path.join(output, "booking-mobile.png"),
      fullPage: true,
    });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      true,
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS: edit hydration, IST serialization outside IST browser, cutoff preview, room total, narration/guest IDs, update ID, capacity blocking/correction, add navigation, create validation, mobile overflow, runtime errors",
    );
  } catch (error) {
    console.error("PAGE_ERRORS", errors);
    console.error((await page.locator("body").innerText()).slice(0, 5000));
    await page.screenshot({
      path: path.join(output, "booking-failure.png"),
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
