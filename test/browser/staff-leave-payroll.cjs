const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const { pathToFileURL } = require("node:url");
const XLSX = require("xlsx");
const origin = process.env.DASHBOARD_URL || "http://127.0.0.1:3001";
(async () => {
  const backend = (file) =>
    import(
      pathToFileURL(path.resolve(__dirname, "../../../rb_backend", file)).href
    );
  const handlers = await backend(
    "src/domains/hotel-admin/staff/staff-activity.controller.js",
  );
  const { hotelCalendarDate } = await backend("src/utils/operations.js");
  const models = {};
  for (const [name, file] of Object.entries({
    User: "User",
    Attendance: "StaffAttendance",
    Leave: "StaffLeave",
    Expense: "Expense",
  }))
    models[name] = (await backend(`src/models/${file}.model.js`)).default;
  const hotelId = "111111111111111111111111",
    branchId = "222222222222222222222222",
    staffId = "333333333333333333333333";
  const user = { _id: hotelId, hotelId, branchId, role: "HOTEL_HEAD" };
  const today = hotelCalendarDate();
  const currentMonth = today.slice(0, 7);
  const futureMonth = new Date(
    Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 1),
  )
    .toISOString()
    .slice(0, 7);
  const daysInMonth = new Date(
    Date.UTC(Number(futureMonth.slice(0, 4)), Number(futureMonth.slice(5)), 0),
  ).getUTCDate();
  const monthlySalary = daysInMonth * 1000;
  const data = {
    User: [
      {
        _id: staffId,
        hotelId,
        branchId,
        name: "Payroll Staff",
        role: "STAFF",
        monthlySalary,
        isActive: true,
      },
    ],
    Attendance: [
      {
        _id: "444444444444444444444444",
        hotelId,
        branchId,
        staffId,
        date: today,
        status: "PRESENT",
        deductSalary: false,
      },
    ],
    Leave: [],
    Expense: [],
  };
  let sequence = 100;
  const matches = (row, filter) =>
    Object.entries(filter).every(([key, expected]) => {
      const actual = row[key];
      if (
        expected &&
        typeof expected === "object" &&
        !(expected instanceof Date)
      )
        return Object.entries(expected).every(([op, value]) =>
          op === "$in"
            ? value.map(String).includes(String(actual))
            : op === "$gte"
              ? actual >= value
              : op === "$lte"
                ? actual <= value
                : op === "$gt"
                  ? actual > value
                  : op === "$lt"
                    ? actual < value
                    : String(actual) === String(expected),
        );
      return String(actual) === String(expected);
    });
  const query = (input) => {
    let list = Array.isArray(input)
      ? structuredClone(input)
      : input
        ? [structuredClone(input)]
        : [];
    const single = !Array.isArray(input);
    const api = {
      select() {
        return this;
      },
      populate(field) {
        if (field === "staffId")
          list = list.map((row) => ({
            ...row,
            staffId: {
              _id: row.staffId,
              name:
                data.User.find((person) => person._id === row.staffId)?.name ||
                "",
            },
          }));
        return this;
      },
      sort(fields) {
        list.sort((a, b) => {
          for (const [key, direction] of Object.entries(fields))
            if (a[key] !== b[key])
              return (a[key] > b[key] ? 1 : -1) * direction;
          return 0;
        });
        return this;
      },
      skip(count) {
        list = list.slice(count);
        return this;
      },
      limit(count) {
        list = list.slice(0, count);
        return this;
      },
      lean: async () => (single ? list[0] || null : list),
      then(resolve, reject) {
        return this.lean().then(resolve, reject);
      },
    };
    return api;
  };
  for (const [name, model] of Object.entries(models)) {
    model.find = (filter) =>
      query(data[name].filter((row) => matches(row, filter)));
    model.findOne = (filter) =>
      query(data[name].find((row) => matches(row, filter)) || null);
    model.exists = async (filter) =>
      data[name].some((row) => matches(row, filter));
    model.countDocuments = async (filter) =>
      data[name].filter((row) => matches(row, filter)).length;
    model.create = async (input) => {
      const row = {
        _id: String(sequence++).padStart(24, "0"),
        ...(name === "Expense" ? { isActive: true } : {}),
        ...structuredClone(input),
        updatedAt: new Date(),
        createdAt: new Date(),
      };
      data[name].push(row);
      return row;
    };
    model.findOneAndUpdate = (filter, update, options = {}) => {
      let row = data[name].find((row) => matches(row, filter));
      if (!row && options.upsert) {
        row = {
          _id: String(sequence++).padStart(24, "0"),
          ...filter,
          ...update.$setOnInsert,
        };
        data[name].push(row);
      }
      if (row) Object.assign(row, update.$set, { updatedAt: new Date() });
      return query(row || null);
    };
  }
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
  });
  const context = await browser.newContext({
    acceptDownloads: true,
    viewport: { width: 1440, height: 1100 },
    timezoneId: "Asia/Kolkata",
  });
  const errors = [],
    requests = [];
  await context.addInitScript(
    ({ hotelId, branchId }) => {
      const token =
        "test." + btoa(JSON.stringify({ exp: 2147483647 })) + ".test";
      for (const [key, value] of Object.entries({
        "hotel-auth": token,
        "hotel-id": hotelId,
        "branch-id": branchId,
        "hotel-role": "HOTEL_HEAD",
        "hotel-user": JSON.stringify({
          _id: hotelId,
          user_id: hotelId,
          role: "HOTEL_HEAD",
          name: "Payroll Admin",
          hotel_id: hotelId,
          branch_id: branchId,
        }),
        "hotel-name": "Test Hotel",
        "user-permissions": "[]",
      }))
        localStorage.setItem(key, value);
    },
    { hotelId, branchId },
  );
  const endpoints = {
    attendance_list: handlers.attendanceList,
    attendance_save: handlers.attendanceSave,
    salary_list: handlers.salaryList,
    salary_payment: handlers.salaryPayment,
  };
  await context.route("**/api/admin_link/**", async (route) => {
    const name = new URL(route.request().url()).pathname.split("/").pop();
    const body = route.request().postDataJSON() || {};
    requests.push({ name, body });
    let status = 200,
      response;
    if (endpoints[name])
      await endpoints[name](
        { user, body, log: { error() {} } },
        {
          status(code) {
            status = code;
            return this;
          },
          send(value) {
            response = value;
            return this;
          },
        },
      );
    else
      response = {
        success: true,
        data:
          name === "staff_list"
            ? data.User.map((row) => ({
                ...row,
                staff_id: row._id,
                user_id: row._id,
              }))
            : name === "branch_list"
              ? {
                  branches: [
                    { branch_id: branchId, branchName: "Main", isActive: true },
                  ],
                }
              : name === "notification_list"
                ? { notifications: [], unreadCount: 0 }
                : {},
      };
    await route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify(response),
    });
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  const output =
    process.env.STAFF_TEST_OUTPUT ||
    fs.mkdtempSync(path.join(os.tmpdir(), "rb-staff-payroll-"));
  fs.mkdirSync(output, { recursive: true });
  const exported = async (name) => {
    const wait = page.waitForEvent("download");
    await page.getByRole("button", { name, exact: true }).click();
    const download = await wait;
    assert.match(download.suggestedFilename(), /\.xlsx$/);
    const workbook = XLSX.readFile(await download.path());
    return {
      workbook,
      rows: XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]),
    };
  };
  const schedule = async (
    start,
    end,
    deduction,
    payType,
    approval = "APPROVED",
  ) => {
    await page.getByRole("tab", { name: "Leave", exact: true }).click();
    await page
      .getByRole("button", { name: "Schedule leave", exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Staff", { exact: true }).selectOption(staffId);
    await dialog.getByLabel("Leave start date", { exact: true }).fill(start);
    await dialog.getByLabel("Leave end date", { exact: true }).fill(end);
    await dialog.getByLabel("Reason", { exact: true }).fill("Personal work");
    await dialog
      .getByLabel("Paid / unpaid", { exact: true })
      .selectOption(payType);
    await dialog
      .getByLabel("Approval status", { exact: true })
      .selectOption(approval);
    await dialog
      .getByLabel("Deduct salary for these leave days", { exact: true })
      .setChecked(deduction);
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
  };
  try {
    await page.goto(origin + "/app/staff-activity");
    await page.getByRole("cell", { name: "PRESENT", exact: true }).waitFor();
    assert.equal(
      await page
        .getByRole("heading", {
          name: "Monthly HR & payout ledger",
          exact: true,
        })
        .count(),
      0,
    );
    const attendanceExport = await exported("Export attendance Excel");
    assert.equal(attendanceExport.rows[0].Staff, "Payroll Staff");
    assert.equal(attendanceExport.rows[0].Date, today);
    await schedule(`${futureMonth}-02`, `${futureMonth}-03`, true, "UNPAID");
    assert.equal(data.Attendance.length, 1);
    assert.equal(data.Attendance[0].status, "PRESENT");
    assert.deepEqual(data.Leave[0].dates, [
      `${futureMonth}-02`,
      `${futureMonth}-03`,
    ]);
    await page
      .getByRole("cell", { name: `${futureMonth}-02`, exact: true })
      .waitFor();
    await page.getByRole("tab", { name: "Attendance", exact: true }).click();
    await page.getByLabel("Period month", { exact: true }).fill(currentMonth);
    await page.getByLabel("Attendance date", { exact: true }).fill(today);
    const recordPanel = page.locator("section").filter({
      has: page.getByRole("heading", {
        name: "Record attendance",
        exact: true,
      }),
    });
    await recordPanel
      .getByLabel("Staff", { exact: true })
      .selectOption(staffId);
    await recordPanel
      .getByRole("button", { name: "Save", exact: true })
      .click();
    await page
      .getByText(
        "Attendance already recorded for this staff member on this date",
        { exact: true },
      )
      .waitFor();
    assert.equal(data.Attendance.length, 1);
    assert.equal(
      requests.filter((row) => row.name === "attendance_save").at(-1).body.mode,
      undefined,
    );

    await schedule(
      `${futureMonth}-04`,
      `${futureMonth}-04`,
      false,
      "UNPAID",
      "PENDING",
    );
    const schedulePanel = page.locator("section").filter({
      has: page.getByRole("heading", {
        name: "Leave schedule & history",
        exact: true,
      }),
    });
    const pendingRow = schedulePanel
      .getByRole("row")
      .filter({ hasText: `${futureMonth}-04` });
    await pendingRow
      .getByRole("button", { name: "Approve", exact: true })
      .click();
    await pendingRow
      .getByRole("cell", { name: "APPROVED", exact: true })
      .waitFor();
    await schedule(`${futureMonth}-05`, `${futureMonth}-05`, false, "PAID");
    const leavesExport = await exported("Export leave Excel");
    assert.equal(leavesExport.rows.length, 3);
    assert.equal(
      leavesExport.rows.filter((row) => row["Deduct salary"] === "Yes").length,
      1,
    );
    assert.ok(leavesExport.rows.every((row) => row.Staff === "Payroll Staff"));
    await page.screenshot({
      path: path.join(output, "leave-schedule.png"),
      fullPage: true,
    });
    await page.getByRole("tab", { name: "Attendance", exact: true }).click();
    const futureAttendance = await exported("Export attendance Excel");
    assert.equal(futureAttendance.rows.length, 0);
    await page.getByRole("tab", { name: "Salary Payout", exact: true }).click();
    const ledger = page.locator("section").filter({
      has: page.getByRole("heading", {
        name: "Monthly HR & payout ledger",
        exact: true,
      }),
    });
    await ledger
      .getByRole("button", { name: "Payroll Staff", exact: true })
      .waitFor();
    const payout = await exported("Export payout Excel");
    assert.equal(payout.rows[0]["Deduction days"], 2);
    assert.equal(payout.rows[0]["Unpaid leave"], 3);
    assert.equal(payout.rows[0]["Paid leave"], 1);
    assert.equal(payout.rows[0]["Final payable"], monthlySalary - 2000);
    const payPanel = page.locator("section").filter({
      has: page.getByRole("heading", { name: "Pay salary", exact: true }),
    });
    await payPanel.getByLabel("Staff", { exact: true }).selectOption(staffId);
    await payPanel
      .getByLabel(`Deduct salary on ${futureMonth}-02`, { exact: true })
      .waitFor();
    assert.equal(
      await payPanel.getByLabel("Payment amount", { exact: true }).inputValue(),
      String(monthlySalary - 2000),
    );
    await payPanel
      .getByLabel(`Deduct salary on ${futureMonth}-02`, { exact: true })
      .uncheck();
    assert.equal(
      await payPanel.getByLabel("Payment amount", { exact: true }).inputValue(),
      String(monthlySalary - 1000),
    );
    await payPanel
      .getByLabel(`Deduct salary on ${futureMonth}-02`, { exact: true })
      .check();
    assert.equal(
      await payPanel.getByLabel("Payment amount", { exact: true }).inputValue(),
      String(monthlySalary - 2000),
    );
    await payPanel
      .getByLabel(`Deduct salary on ${futureMonth}-04`, { exact: true })
      .check();
    assert.equal(
      await payPanel.getByLabel("Payment amount", { exact: true }).inputValue(),
      String(monthlySalary - 3000),
    );
    await payPanel
      .getByLabel(`Deduct salary on ${futureMonth}-04`, { exact: true })
      .uncheck();
    await payPanel
      .getByLabel(`Deduct salary on ${futureMonth}-02`, { exact: true })
      .uncheck();
    assert.equal(
      await payPanel.getByLabel("Payment amount", { exact: true }).inputValue(),
      String(monthlySalary - 1000),
    );
    await payPanel
      .getByRole("button", { name: "Pay salary", exact: true })
      .click();
    await ledger
      .getByRole("cell", { name: "PAID", exact: false })
      .first()
      .waitFor();
    assert.equal(data.Expense.length, 1);
    const saved = structuredClone(data.Expense[0].salaryDetails);
    assert.equal(saved.deductionDays, 1);
    assert.equal(data.Leave[0].deductSalary, true);
    assert.equal(saved.leaveDetails.length, 4);
    await schedule(`${futureMonth}-06`, `${futureMonth}-06`, true, "UNPAID");
    await page.getByRole("tab", { name: "Salary Payout", exact: true }).click();
    await page
      .getByText("Current approved leave · 5 days", { exact: true })
      .waitFor();
    assert.equal(data.Expense[0].salaryDetails.leaveDays, 4);
    data.User[0].monthlySalary += 10000;
    data.Leave[0].deductSalary = false;
    await page.reload();
    await page.getByLabel("Period month", { exact: true }).fill(futureMonth);
    await page.getByRole("tab", { name: "Salary Payout", exact: true }).click();
    const frozen = await exported("Export payout Excel");
    assert.equal(frozen.rows[0].Gross, monthlySalary);
    assert.equal(frozen.rows[0]["Final payable"], monthlySalary - 1000);
    assert.equal(frozen.rows[0].Status, "PAID");
    await page
      .locator("section")
      .filter({
        has: page.getByRole("heading", { name: "Pay salary", exact: true }),
      })
      .getByLabel("Staff", { exact: true })
      .selectOption(staffId);
    assert.equal(
      await page
        .getByRole("button", { name: "Pay salary", exact: true })
        .isDisabled(),
      true,
    );
    const paidDeduction = page.getByLabel(
      `Deduct salary on ${futureMonth}-03`,
      { exact: true },
    );
    assert.equal(await paidDeduction.isDisabled(), false);
    assert.equal(
      await paidDeduction.evaluate((el) => getComputedStyle(el).opacity),
      "1",
    );
    await paidDeduction.uncheck();
    assert.equal(await paidDeduction.isChecked(), false);
    assert.equal(
      await payPanel.getByLabel("Payment amount", { exact: true }).inputValue(),
      "1000",
    );
    await paidDeduction.check();
    assert.equal(await paidDeduction.isChecked(), true);
    assert.equal(
      await payPanel.getByLabel("Payment amount", { exact: true }).inputValue(),
      "0",
    );
    assert.equal(
      await page
        .getByRole("button", { name: "Pay salary", exact: true })
        .isDisabled(),
      true,
    );
    assert.deepEqual(data.Expense[0].salaryDetails, saved);
    await ledger
      .getByRole("button", { name: "Payroll Staff", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "Payout History", exact: true })
      .waitFor();
    await page.getByText(/Attendance period:/).waitFor();
    await page.screenshot({
      path: path.join(output, "payout-history.png"),
      fullPage: true,
    });
    assert.ok(frozen.workbook.SheetNames.includes("Payout snapshots"));
    assert.equal(
      XLSX.utils.sheet_to_json(frozen.workbook.Sheets["Payout snapshots"])[0]
        .deductionDays,
      1,
    );
    assert.deepEqual(data.Expense[0].salaryDetails, saved);
    assert.equal(data.Attendance.length, 1);
    await page.getByRole("tab", { name: "Attendance", exact: true }).click();
    await page.getByLabel("Period month", { exact: true }).fill(currentMonth);
    const original = await exported("Export attendance Excel");
    assert.equal(original.rows.length, 1);
    assert.equal(original.rows[0].Status, "PRESENT");
    await page
      .getByLabel("Filter staff", { exact: true })
      .selectOption(staffId);
    await exported("Export attendance Excel");
    assert.ok(
      requests.some(
        (row) =>
          row.name === "attendance_list" &&
          row.body.staff_id === staffId &&
          row.body.limit === 100,
      ),
    );
    await page.screenshot({
      path: path.join(output, "attendance.png"),
      fullPage: true,
    });
    assert.deepEqual(errors, []);
    console.log(
      "PASS future leave scheduling and approval through real controllers with isolated model storage",
    );
    console.log(
      "PASS attendance independence, paid/unpaid exemptions, monthly deductions and completed payout snapshots",
    );
    console.log(
      "PASS attendance, leave and payout XLSX exports parsed and checked against actual controller results",
    );
  } catch (error) {
    console.error(await page.locator("body").innerText());
    throw error;
  } finally {
    await browser.close();
    if (!process.env.STAFF_TEST_OUTPUT)
      fs.rmSync(output, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
